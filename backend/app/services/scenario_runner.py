import time
from datetime import datetime, timezone
from typing import Any, Dict, List
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.schemas import EndVoiceCallRequest, SilenceEventRequest, StartVoiceCallRequest, VoiceTurnRequest
from app.services.conversation_engine import (
    end_voice_call,
    handle_silence_event,
    process_voice_turn,
    start_voice_call,
)


async def run_single_scenario(db: AsyncIOMotorDatabase, scenario_id: str) -> Dict[str, Any]:
    scenario = await db.test_scenarios.find_one({"scenario_id": scenario_id})
    if not scenario:
        raise ValueError(f"Scenario {scenario_id} not found")

    t0 = time.perf_counter()

    # For SCN-16 (returning customer memory), ensure a prior customer record exists
    seed_customer_id = None
    if scenario_id == "SCN-16":
        prior = await db.customers.find_one({"phone": "+91 90000 16016"})
        if not prior:
            await db.customers.insert_one({
                "customer_id": "CUST-SCN-16",
                "name": "Meera Deshmukh",
                "phone": "+91 90000 16016",
                "requirement": "WhatsApp CRM automation",
                "previous_requirements": [],
                "budget_amount": None,
                "budget_text": None,
                "currency": "INR",
                "interest_level": "medium",
                "preferred_callback_time": None,
                "preferred_language": "en",
                "qualification_status": "pending",
                "qualification_score": 35,
                "qualification_reason": "Prior call paused before budget disclosure",
                "follow_up_recommendation": "Confirm budget on callback",
                "contradictions_log": [],
                "total_interactions": 1,
                "last_interaction_summary": "Meera previously enquired about WhatsApp CRM automation.",
                "created_at": datetime.now(timezone.utc),
                "updated_at": datetime.now(timezone.utc),
                "is_demo_seed": True,
            })
        seed_customer_id = "CUST-SCN-16"

    start_res = await start_voice_call(
        db,
        StartVoiceCallRequest(
            customer_id=seed_customer_id,
            customer_name=None if seed_customer_id else f"Test ({scenario_id})",
            customer_phone="+91 90000 16016" if seed_customer_id else None,
            direction="outbound" if scenario["number"] in {11, 15} else "inbound",
            language="en",
        ),
    )
    call_id = start_res["call"]["call_id"]
    conv_id = start_res["conversation"]["conversation_id"]

    turn_results: List[Dict[str, Any]] = []
    call_ended_early = False
    last_failure_reason = None
    last_status = "in_progress"
    flags_observed = {
        "requirement_changed": False,
        "contradiction_detected": False,
        "unrelated_detected": False,
        "language_switched": None,
        "interruptions": 0,
    }

    for step in scenario.get("scripted_turns", []):
        stype = step.get("type")
        if stype == "utterance":
            res = await process_voice_turn(
                db,
                VoiceTurnRequest(
                    call_id=call_id,
                    utterance=step["text"],
                    interrupted_ai=bool(step.get("interrupted_ai", False)),
                    simulate_ai_failure=bool(step.get("simulate_ai_failure", False)),
                ),
            )
            turn_results.append(res)
            flags = res.get("flags", {})
            if flags.get("requirement_changed"):
                flags_observed["requirement_changed"] = True
            if flags.get("contradiction_detected"):
                flags_observed["contradiction_detected"] = True
            if flags.get("is_unrelated_question"):
                flags_observed["unrelated_detected"] = True
            if res.get("language_switched"):
                flags_observed["language_switched"] = res.get("active_language")
            if flags.get("interrupted_ai"):
                flags_observed["interruptions"] += 1

            if res.get("call_status") == "failed":
                call_ended_early = True
                last_status = "failed"
                last_failure_reason = res.get("failure_reason")
                break
        elif stype == "silence":
            res = await handle_silence_event(
                db,
                SilenceEventRequest(call_id=call_id, silence_seconds=int(step.get("silence_seconds", 10))),
            )
            turn_results.append(res)
            if res.get("call_status") == "failed":
                call_ended_early = True
                last_status = "failed"
                last_failure_reason = res.get("failure_reason")
                break
        elif stype == "stt_error":
            res = await process_voice_turn(
                db,
                VoiceTurnRequest(call_id=call_id, utterance="", speech_recognition_error=step.get("error", "no-speech")),
            )
            turn_results.append(res)
            if res.get("call_status") == "failed":
                call_ended_early = True
                last_status = "failed"
                last_failure_reason = res.get("failure_reason")
                break

    if not call_ended_early:
        end_res = await end_voice_call(db, EndVoiceCallRequest(call_id=call_id, duration_seconds=95))
        final_call = end_res["call"]
        qual = end_res["qualification"]
    else:
        final_call = await db.calls.find_one({"call_id": call_id}, {"_id": 0})
        qual = {"status": final_call.get("qualification_result", "pending"), "score": 0}

    conv_doc = await db.conversations.find_one({"conversation_id": conv_id}, {"_id": 0})
    memory = (conv_doc or {}).get("context_memory", {})

    # Mark test-generated call/conv as demo/test seed so metrics remain clean & labeled
    await db.calls.update_one({"call_id": call_id}, {"$set": {"is_demo_seed": True}})
    await db.conversations.update_one({"conversation_id": conv_id}, {"$set": {"is_demo_seed": True}})

    # Evaluate assertions
    assertions = scenario.get("assertions", {})
    failures: List[str] = []

    if "qualification_status" in assertions and qual.get("status") != assertions["qualification_status"]:
        failures.append(f"Expected qualification '{assertions['qualification_status']}', got '{qual.get('status')}'")
    if "qualification_status_in" in assertions and qual.get("status") not in assertions["qualification_status_in"]:
        failures.append(f"Expected qualification in {assertions['qualification_status_in']}, got '{qual.get('status')}'")
    if "call_status" in assertions and final_call.get("status") != assertions["call_status"]:
        failures.append(f"Expected call status '{assertions['call_status']}', got '{final_call.get('status')}'")
    if "failure_reason" in assertions and final_call.get("failure_reason") != assertions["failure_reason"]:
        failures.append(f"Expected failure_reason '{assertions['failure_reason']}', got '{final_call.get('failure_reason')}'")
    if "min_score" in assertions and (qual.get("score", 0) < assertions["min_score"]):
        failures.append(f"Expected score >= {assertions['min_score']}, got {qual.get('score')}")
    if assertions.get("has_name") and not memory.get("known_name"):
        failures.append("Expected customer name to be extracted")
    if assertions.get("has_requirement") and not memory.get("known_requirement"):
        failures.append("Expected customer requirement to be extracted")
    if assertions.get("has_callback") and not memory.get("known_callback_time"):
        failures.append("Expected callback time to be extracted")
    if assertions.get("requirement_changed") and not flags_observed["requirement_changed"]:
        failures.append("Expected mid-call requirement change detection")
    if assertions.get("contradiction_detected") and not flags_observed["contradiction_detected"]:
        failures.append("Expected contradiction detection")
    if assertions.get("unrelated_detected") and not flags_observed["unrelated_detected"]:
        failures.append("Expected unrelated question detection")
    if "language_switched" in assertions and flags_observed["language_switched"] != assertions["language_switched"]:
        failures.append(f"Expected language switch to '{assertions['language_switched']}', got '{flags_observed['language_switched']}'")
    if "min_interruptions" in assertions and flags_observed["interruptions"] < assertions["min_interruptions"]:
        failures.append(f"Expected >= {assertions['min_interruptions']} interruptions, got {flags_observed['interruptions']}")
    if assertions.get("returning_customer_recognized") and not start_res.get("returning_customer"):
        failures.append("Expected returning customer memory recognition")

    duration_ms = round((time.perf_counter() - t0) * 1000, 1)
    passed = len(failures) == 0
    actual_result = (
        f"Call={final_call.get('status')}, Qualification={qual.get('status')} (score {qual.get('score', 0)}), "
        f"Lang={final_call.get('active_language')}, Failure={final_call.get('failure_reason') or 'None'}"
    )
    failure_reason_text = "; ".join(failures) if failures else final_call.get("failure_reason")

    update_payload = {
        "last_status": "passed" if passed else "failed",
        "actual_result": actual_result,
        "failure_reason": failure_reason_text,
        "duration_ms": duration_ms,
        "transcript": (conv_doc or {}).get("messages", []),
        "extracted_data": memory,
        "last_run_at": datetime.now(timezone.utc),
    }
    await db.test_scenarios.update_one({"scenario_id": scenario_id}, {"$set": update_payload})
    updated = await db.test_scenarios.find_one({"scenario_id": scenario_id}, {"_id": 0})
    return updated


async def run_all_scenarios(db: AsyncIOMotorDatabase) -> List[Dict[str, Any]]:
    scenarios = await db.test_scenarios.find({}, {"_id": 0}).sort("number", 1).to_list(length=50)
    results = []
    for scn in scenarios:
        res = await run_single_scenario(db, scn["scenario_id"])
        results.append(res)
    return results
