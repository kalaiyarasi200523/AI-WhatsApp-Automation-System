import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import AUDIO_SAMPLES_DIR
from app.models.schemas import (
    CallDirection,
    CallStatus,
    ContextMemory,
    ConversationTurn,
    EndVoiceCallRequest,
    LanguageCode,
    SilenceEventRequest,
    StartVoiceCallRequest,
    VoiceTurnRequest,
)
from app.services.extraction_service import analyze_utterance
from app.services.language_service import (
    detect_language,
    get_greeting,
    get_silence_close,
    get_silence_retry,
    get_stt_recovery,
)
from app.services.llm_client import AIResponseError, generate_agent_reply
from app.services.qualification_service import evaluate_lead_qualification, rules_from_doc


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


def _serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not doc:
        return None
    return {k: v for k, v in doc.items() if k != "_id"}


async def _get_rules(db: AsyncIOMotorDatabase):
    doc = await db.qualification_rules.find_one({"rule_id": "default_rules"})
    if not doc:
        from app.models.schemas import QualificationRules
        return QualificationRules()
    return rules_from_doc(doc)


async def _get_settings(db: AsyncIOMotorDatabase) -> Dict[str, Any]:
    doc = await db.system_settings.find_one({"settings_id": "global"})
    return _serialize_doc(doc) or {
        "gemini_model": "gemini-2.5-flash",
        "simulate_ai_failure": False,
        "silence_timeout_seconds": 10,
        "max_silence_retries": 2,
    }


def _build_summary(memory: ContextMemory, status: str, qual_status: str, failure_reason: Optional[str]) -> str:
    who = memory.known_name or "Customer"
    req = memory.known_requirement or "automation enquiry"
    budget = memory.known_budget_text or "undisclosed budget"
    cb = f", callback: {memory.known_callback_time}" if memory.known_callback_time else ""
    if status == "failed" and failure_reason:
        return f"Call with {who} regarding {req} failed ({failure_reason})."
    return f"{who} discussed {req} ({budget}, interest: {memory.known_interest_level}{cb}). Status: {qual_status}."


async def _sync_customer_record(
    db: AsyncIOMotorDatabase,
    customer_id: str,
    memory: ContextMemory,
    active_language: LanguageCode,
    qual_status: str,
    qual_score: int,
    qual_reason: str,
    follow_up_rec: str,
    summary: str,
    req_change: Optional[Tuple[Optional[str], str]] = None,
    contradiction: Optional[Dict[str, Any]] = None,
    increment_interaction: bool = False,
) -> Dict[str, Any]:
    now = _now()
    update_fields: Dict[str, Any] = {
        "preferred_language": active_language,
        "qualification_status": qual_status,
        "qualification_score": qual_score,
        "qualification_reason": qual_reason,
        "follow_up_recommendation": follow_up_rec,
        "last_interaction_summary": summary,
        "updated_at": now,
    }
    if memory.known_name:
        update_fields["name"] = memory.known_name
    if memory.known_requirement:
        update_fields["requirement"] = memory.known_requirement
    if memory.known_budget_amount is not None:
        update_fields["budget_amount"] = memory.known_budget_amount
        update_fields["budget_text"] = memory.known_budget_text
    if memory.known_interest_level != "unknown":
        update_fields["interest_level"] = memory.known_interest_level
    if memory.known_callback_time:
        update_fields["preferred_callback_time"] = memory.known_callback_time

    ops: Dict[str, Any] = {"$set": update_fields}
    if increment_interaction:
        ops["$inc"] = {"total_interactions": 1}

    push_ops: Dict[str, Any] = {}
    if req_change:
        push_ops["previous_requirements"] = {
            "old_requirement": req_change[0],
            "new_requirement": req_change[1],
            "changed_at": now,
            "reason": "Mid-conversation requirement pivot",
        }
    if contradiction:
        push_ops["contradictions_log"] = contradiction
    if push_ops:
        ops["$push"] = push_ops

    await db.customers.update_one({"customer_id": customer_id}, ops)
    doc = await db.customers.find_one({"customer_id": customer_id})
    return _serialize_doc(doc) or {}


async def start_voice_call(db: AsyncIOMotorDatabase, req: StartVoiceCallRequest) -> Dict[str, Any]:
    now = _now()
    customer_doc = None
    if req.customer_id:
        customer_doc = await db.customers.find_one({"customer_id": req.customer_id})
    elif req.customer_phone:
        customer_doc = await db.customers.find_one({"phone": req.customer_phone})

    returning = False
    if customer_doc:
        returning = (customer_doc.get("total_interactions", 0) or 0) > 0
        customer_id = customer_doc["customer_id"]
        customer_name = req.customer_name or customer_doc.get("name", "Caller")
        customer_phone = req.customer_phone or customer_doc.get("phone", "+91 00000 00000")
        memory = ContextMemory(
            known_name=customer_doc.get("name"),
            known_requirement=customer_doc.get("requirement"),
            previous_requirements=[p.get("old_requirement", "") for p in customer_doc.get("previous_requirements", []) if p.get("old_requirement")],
            known_budget_amount=customer_doc.get("budget_amount"),
            known_budget_text=customer_doc.get("budget_text"),
            known_interest_level=customer_doc.get("interest_level", "unknown"),
            known_callback_time=customer_doc.get("preferred_callback_time"),
            returning_customer=returning,
            prior_summary=customer_doc.get("last_interaction_summary"),
        )
    else:
        customer_id = _new_id("CUST")
        customer_name = req.customer_name or "Walk-in Caller"
        customer_phone = req.customer_phone or f"+91 98{uuid.uuid4().int % 100000000:08d}"
        new_customer = {
            "customer_id": customer_id,
            "name": customer_name,
            "phone": customer_phone,
            "email": None,
            "company": None,
            "requirement": None,
            "previous_requirements": [],
            "budget_amount": None,
            "budget_text": None,
            "currency": "INR",
            "interest_level": "unknown",
            "preferred_callback_time": None,
            "preferred_language": req.language,
            "qualification_status": "pending",
            "qualification_score": 0,
            "qualification_reason": "New conversation started",
            "follow_up_recommendation": "Gather requirement, budget, and callback time.",
            "contradictions_log": [],
            "total_interactions": 0,
            "last_interaction_summary": None,
            "created_at": now,
            "updated_at": now,
            "is_demo_seed": False,
        }
        await db.customers.insert_one(new_customer)
        memory = ContextMemory(
            known_name=req.customer_name,
            returning_customer=False,
        )

    call_id = _new_id("CALL")
    conversation_id = _new_id("CONV")

    greeting_text = get_greeting(
        req.language,
        name=memory.known_name if returning else req.customer_name,
        prior_req=memory.known_requirement if returning else None,
    )
    if req.direction == "outbound" and req.initial_context:
        greeting_text = f"Hello {customer_name}, calling from AI-Powered WhatsApp Automation regarding {req.initial_context}. How is your schedule right now?"

    first_turn = ConversationTurn(
        turn_id=_new_id("T"),
        speaker="agent",
        text=greeting_text,
        language=req.language,
        intent="returning_greeting" if returning else "greeting",
        timestamp=now,
    ).model_dump()

    conv_doc = {
        "conversation_id": conversation_id,
        "channel": "voice",
        "customer_id": customer_id,
        "customer_name": customer_name,
        "customer_phone": customer_phone,
        "call_id": call_id,
        "status": "active",
        "active_language": req.language,
        "languages_used": [req.language],
        "detected_intents": ["returning_greeting" if returning else "greeting"],
        "messages": [first_turn],
        "context_memory": memory.model_dump(),
        "summary": f"Active {req.direction} call started with {customer_name}.",
        "created_at": now,
        "updated_at": now,
        "is_demo_seed": False,
    }
    await db.conversations.insert_one(conv_doc)

    call_doc = {
        "call_id": call_id,
        "customer_id": customer_id,
        "customer_name": customer_name,
        "customer_phone": customer_phone,
        "direction": req.direction,
        "status": "in_progress",
        "started_at": now,
        "ended_at": None,
        "duration_seconds": 0,
        "languages_used": [req.language],
        "active_language": req.language,
        "qualification_result": customer_doc.get("qualification_status", "pending") if customer_doc else "pending",
        "failure_reason": None,
        "summary": f"In-progress {req.direction} call.",
        "audio_sample_url": None,
        "audio_sample_mime": None,
        "interruption_count": 0,
        "silence_retry_count": 0,
        "requirement_changes_count": 0,
        "contradictions_count": 0,
        "conversation_id": conversation_id,
        "stt_error_count": 0,
        "is_demo_seed": False,
    }
    await db.calls.insert_one(call_doc)
    await db.customers.update_one({"customer_id": customer_id}, {"$inc": {"total_interactions": 1}, "$set": {"updated_at": now}})

    return {
        "call": _serialize_doc(call_doc),
        "conversation": _serialize_doc(conv_doc),
        "agent_reply": greeting_text,
        "returning_customer": returning,
        "context_memory": memory.model_dump(),
    }


async def process_voice_turn(db: AsyncIOMotorDatabase, req: VoiceTurnRequest) -> Dict[str, Any]:
    now = _now()
    call_doc = await db.calls.find_one({"call_id": req.call_id})
    if not call_doc:
        raise ValueError(f"Call {req.call_id} not found")

    conv_doc = await db.conversations.find_one({"conversation_id": call_doc["conversation_id"]})
    if not conv_doc:
        raise ValueError(f"Conversation for call {req.call_id} not found")

    memory = ContextMemory(**conv_doc.get("context_memory", {}))
    active_lang: LanguageCode = req.language or conv_doc.get("active_language", "en")
    sys_settings = await _get_settings(db)
    rules = await _get_rules(db)

    # 1. Speech Recognition Failure handling
    if req.speech_recognition_error:
        stt_errors = (call_doc.get("stt_error_count", 0) or 0) + 1
        sys_turn = ConversationTurn(
            turn_id=_new_id("T"),
            speaker="system",
            text=f"[Speech Recognition Failure #{stt_errors}: {req.speech_recognition_error}]",
            language=active_lang,
            intent="speech_recognition_error",
            timestamp=now,
        ).model_dump()

        if stt_errors >= 2:
            close_msg = "Speech recognition failed repeatedly due to audio interference. Ending call cleanly — please check your microphone or continue via WhatsApp."
            agent_turn = ConversationTurn(
                turn_id=_new_id("T"),
                speaker="agent",
                text=close_msg,
                language=active_lang,
                intent="call_failed_stt",
                timestamp=now,
            ).model_dump()
            summary = _build_summary(memory, "failed", call_doc.get("qualification_result", "pending"), "speech_recognition_failure")
            started_at = call_doc["started_at"]
            if started_at.tzinfo is None:
                started_at = started_at.replace(tzinfo=timezone.utc)
            duration = max(1, int((now - started_at).total_seconds()))

            await db.conversations.update_one(
                {"conversation_id": conv_doc["conversation_id"]},
                {"$push": {"messages": {"$each": [sys_turn, agent_turn]}}, "$set": {"status": "failed", "summary": summary, "updated_at": now}},
            )
            await db.calls.update_one(
                {"call_id": req.call_id},
                {"$set": {"status": "failed", "failure_reason": "speech_recognition_failure", "stt_error_count": stt_errors, "ended_at": now, "duration_seconds": duration, "summary": summary}},
            )
            return {
                "call_status": "failed",
                "failure_reason": "speech_recognition_failure",
                "agent_reply": close_msg,
                "active_language": active_lang,
                "context_memory": memory.model_dump(),
                "qualification": {"status": call_doc.get("qualification_result", "pending"), "score": 0, "reason": "Speech recognition failure"},
                "error_detail": req.speech_recognition_error,
            }

        recovery_msg = get_stt_recovery(active_lang)
        agent_turn = ConversationTurn(
            turn_id=_new_id("T"),
            speaker="agent",
            text=recovery_msg,
            language=active_lang,
            intent="stt_recovery",
            timestamp=now,
        ).model_dump()
        await db.conversations.update_one(
            {"conversation_id": conv_doc["conversation_id"]},
            {"$push": {"messages": {"$each": [sys_turn, agent_turn]}}, "$set": {"updated_at": now}},
        )
        await db.calls.update_one({"call_id": req.call_id}, {"$set": {"stt_error_count": stt_errors}})
        return {
            "call_status": "in_progress",
            "agent_reply": recovery_msg,
            "active_language": active_lang,
            "context_memory": memory.model_dump(),
            "stt_retry": stt_errors,
            "error_detail": req.speech_recognition_error,
        }

    # 2. Language detection & mid-call switching
    detected_lang, switched = detect_language(req.utterance, active_lang)
    if switched:
        active_lang = detected_lang
    languages_used = list(dict.fromkeys([*conv_doc.get("languages_used", ["en"]), active_lang]))

    # 3. Extract entities, requirement changes, contradictions, unrelated questions
    extraction = analyze_utterance(req.utterance, memory, language_switched=switched)

    req_change_tuple: Optional[Tuple[Optional[str], str]] = None
    contradiction_record: Optional[Dict[str, Any]] = None

    if extraction.name:
        memory.known_name = extraction.name
    if extraction.requirement_changed and extraction.requirement:
        if memory.known_requirement:
            memory.previous_requirements.append(memory.known_requirement)
        req_change_tuple = (memory.known_requirement, extraction.requirement)
        memory.known_requirement = extraction.requirement
    elif extraction.requirement and not memory.known_requirement:
        memory.known_requirement = extraction.requirement

    if extraction.contradiction_detected:
        memory.pending_clarification = f"Confirm {extraction.contradiction_field}: {extraction.contradiction_old} vs {extraction.contradiction_new}"
        memory.contradiction_field = extraction.contradiction_field
        memory.contradiction_old_value = extraction.contradiction_old
        memory.contradiction_new_value = extraction.contradiction_new
        contradiction_record = {
            "field": extraction.contradiction_field or "budget",
            "old_value": extraction.contradiction_old or "",
            "new_value": extraction.contradiction_new or "",
            "resolved": False,
            "clarification_prompt": memory.pending_clarification,
            "detected_at": now,
        }
    else:
        if extraction.contradiction_resolved:
            memory.pending_clarification = None
            memory.contradiction_field = None
            memory.contradiction_old_value = None
            memory.contradiction_new_value = None
        if extraction.budget_amount is not None:
            memory.known_budget_amount = extraction.budget_amount
            memory.known_budget_text = extraction.budget_text

    if extraction.interest_level:
        memory.known_interest_level = extraction.interest_level
    if extraction.callback_time:
        memory.known_callback_time = extraction.callback_time

    # 4. Evaluate lead qualification dynamically
    qual_status, qual_score, qual_reason, follow_up_rec = evaluate_lead_qualification(
        memory, rules, latest_intent=extraction.intent
    )

    cust_turn = ConversationTurn(
        turn_id=_new_id("T"),
        speaker="customer",
        text=req.utterance,
        language=active_lang,
        intent=extraction.intent,
        interrupted_ai=req.interrupted_ai,
        is_unrelated_question=extraction.is_unrelated_question,
        requirement_changed=extraction.requirement_changed,
        contradiction_detected=extraction.contradiction_detected,
        timestamp=now,
    ).model_dump()

    # 5. Generate contextual AI response (handling AI failure cleanly)
    simulate_fail = req.simulate_ai_failure or bool(sys_settings.get("simulate_ai_failure", False))
    try:
        reply_text, llm_mode = await generate_agent_reply(
            utterance=req.utterance,
            language=active_lang,
            memory=memory,
            extraction=extraction,
            qual_status=qual_status,
            history=conv_doc.get("messages", []),
            model_name=sys_settings.get("gemini_model"),
            simulate_ai_failure=simulate_fail,
            interrupted_ai=req.interrupted_ai,
            language_switched=switched,
        )
    except AIResponseError as err:
        err_turn = ConversationTurn(
            turn_id=_new_id("T"),
            speaker="system",
            text=f"[AI Response Failure: {err}]",
            language=active_lang,
            intent="ai_response_failure",
            timestamp=now,
        ).model_dump()
        summary = _build_summary(memory, "failed", qual_status, "ai_response_failure")
        started_at = call_doc["started_at"]
        if started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        duration = max(1, int((now - started_at).total_seconds()))

        await db.conversations.update_one(
            {"conversation_id": conv_doc["conversation_id"]},
            {
                "$push": {"messages": {"$each": [cust_turn, err_turn]}},
                "$set": {"status": "failed", "context_memory": memory.model_dump(), "summary": summary, "updated_at": now},
            },
        )
        await db.calls.update_one(
            {"call_id": req.call_id},
            {"$set": {"status": "failed", "failure_reason": "ai_response_failure", "ended_at": now, "duration_seconds": duration, "summary": summary}},
        )
        return {
            "call_status": "failed",
            "failure_reason": "ai_response_failure",
            "error_detail": str(err),
            "agent_reply": None,
            "active_language": active_lang,
            "context_memory": memory.model_dump(),
            "qualification": {"status": qual_status, "score": qual_score, "reason": qual_reason, "follow_up": follow_up_rec},
        }

    agent_turn = ConversationTurn(
        turn_id=_new_id("T"),
        speaker="agent",
        text=reply_text,
        language=active_lang,
        intent="clarification" if (extraction.requirement_changed or extraction.contradiction_detected) else "contextual_reply",
        timestamp=now,
        metadata={"llm_mode": llm_mode},
    ).model_dump()

    detected_intents = list(dict.fromkeys([*conv_doc.get("detected_intents", []), extraction.intent]))
    summary = _build_summary(memory, "in_progress", qual_status, None)

    await db.conversations.update_one(
        {"conversation_id": conv_doc["conversation_id"]},
        {
            "$push": {"messages": {"$each": [cust_turn, agent_turn]}},
            "$set": {
                "active_language": active_lang,
                "languages_used": languages_used,
                "detected_intents": detected_intents,
                "context_memory": memory.model_dump(),
                "summary": summary,
                "updated_at": now,
            },
        },
    )

    call_inc: Dict[str, int] = {}
    if req.interrupted_ai:
        call_inc["interruption_count"] = 1
    if extraction.requirement_changed:
        call_inc["requirement_changes_count"] = 1
    if extraction.contradiction_detected:
        call_inc["contradictions_count"] = 1

    call_update: Dict[str, Any] = {
        "$set": {
            "customer_name": memory.known_name or call_doc.get("customer_name"),
            "active_language": active_lang,
            "languages_used": languages_used,
            "qualification_result": qual_status,
            "summary": summary,
        }
    }
    if call_inc:
        call_update["$inc"] = call_inc
    await db.calls.update_one({"call_id": req.call_id}, call_update)

    updated_customer = await _sync_customer_record(
        db=db,
        customer_id=call_doc["customer_id"],
        memory=memory,
        active_language=active_lang,
        qual_status=qual_status,
        qual_score=qual_score,
        qual_reason=qual_reason,
        follow_up_rec=follow_up_rec,
        summary=summary,
        req_change=req_change_tuple,
        contradiction=contradiction_record,
    )

    return {
        "call_status": "in_progress",
        "agent_reply": reply_text,
        "llm_mode": llm_mode,
        "active_language": active_lang,
        "language_switched": switched,
        "intent": extraction.intent,
        "flags": {
            "interrupted_ai": req.interrupted_ai,
            "requirement_changed": extraction.requirement_changed,
            "contradiction_detected": extraction.contradiction_detected,
            "contradiction_resolved": extraction.contradiction_resolved,
            "is_unrelated_question": extraction.is_unrelated_question,
        },
        "context_memory": memory.model_dump(),
        "qualification": {
            "status": qual_status,
            "score": qual_score,
            "reason": qual_reason,
            "follow_up_recommendation": follow_up_rec,
        },
        "customer": updated_customer,
    }


async def handle_silence_event(db: AsyncIOMotorDatabase, req: SilenceEventRequest) -> Dict[str, Any]:
    now = _now()
    call_doc = await db.calls.find_one({"call_id": req.call_id})
    if not call_doc:
        raise ValueError(f"Call {req.call_id} not found")

    conv_doc = await db.conversations.find_one({"conversation_id": call_doc["conversation_id"]})
    sys_settings = await _get_settings(db)
    max_retries = int(sys_settings.get("max_silence_retries", 2))
    active_lang: LanguageCode = call_doc.get("active_language", "en")

    retry_count = (call_doc.get("silence_retry_count", 0) or 0) + 1
    sys_turn = ConversationTurn(
        turn_id=_new_id("T"),
        speaker="system",
        text=f"[Silence detected for {req.silence_seconds}s - Attempt {retry_count}/{max_retries}]",
        language=active_lang,
        intent="silence_detected",
        timestamp=now,
    ).model_dump()

    if retry_count > max_retries:
        close_msg = get_silence_close(active_lang)
        agent_turn = ConversationTurn(
            turn_id=_new_id("T"),
            speaker="agent",
            text=close_msg,
            language=active_lang,
            intent="silence_timeout_close",
            timestamp=now,
        ).model_dump()

        memory = ContextMemory(**(conv_doc or {}).get("context_memory", {}))
        summary = _build_summary(memory, "failed", call_doc.get("qualification_result", "pending"), "customer_unresponsive_silence")
        started_at = call_doc["started_at"]
        if started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        duration = max(1, int((now - started_at).total_seconds()))

        await db.conversations.update_one(
            {"conversation_id": call_doc["conversation_id"]},
            {"$push": {"messages": {"$each": [sys_turn, agent_turn]}}, "$set": {"status": "failed", "summary": summary, "updated_at": now}},
        )
        await db.calls.update_one(
            {"call_id": req.call_id},
            {"$set": {"status": "failed", "failure_reason": "customer_unresponsive_silence", "silence_retry_count": retry_count, "ended_at": now, "duration_seconds": duration, "summary": summary}},
        )
        return {
            "call_status": "failed",
            "failure_reason": "customer_unresponsive_silence",
            "retry_count": retry_count,
            "agent_reply": close_msg,
            "active_language": active_lang,
        }

    retry_msg = get_silence_retry(active_lang)
    agent_turn = ConversationTurn(
        turn_id=_new_id("T"),
        speaker="agent",
        text=retry_msg,
        language=active_lang,
        intent="silence_retry",
        timestamp=now,
    ).model_dump()
    await db.conversations.update_one(
        {"conversation_id": call_doc["conversation_id"]},
        {"$push": {"messages": {"$each": [sys_turn, agent_turn]}}, "$set": {"updated_at": now}},
    )
    await db.calls.update_one({"call_id": req.call_id}, {"$set": {"silence_retry_count": retry_count}})
    return {
        "call_status": "in_progress",
        "retry_count": retry_count,
        "max_retries": max_retries,
        "agent_reply": retry_msg,
        "active_language": active_lang,
    }


async def end_voice_call(db: AsyncIOMotorDatabase, req: EndVoiceCallRequest) -> Dict[str, Any]:
    now = _now()
    call_doc = await db.calls.find_one({"call_id": req.call_id})
    if not call_doc:
        raise ValueError(f"Call {req.call_id} not found")

    conv_doc = await db.conversations.find_one({"conversation_id": call_doc["conversation_id"]})
    memory = ContextMemory(**(conv_doc or {}).get("context_memory", {}))
    rules = await _get_rules(db)
    latest_intent = (conv_doc or {}).get("detected_intents", [""])[-1]
    qual_status, qual_score, qual_reason, follow_up_rec = evaluate_lead_qualification(memory, rules, latest_intent=latest_intent)

    final_status: CallStatus = req.status or (call_doc["status"] if call_doc["status"] in {"failed", "no_response"} else "completed")
    failure_reason = req.failure_reason or call_doc.get("failure_reason")
    if final_status == "completed" and qual_status == "unqualified" and not failure_reason:
        if memory.known_budget_amount is not None and memory.known_budget_amount < rules.min_budget_qualified:
            failure_reason = "low_budget_disqualified"

    started_at = call_doc["started_at"]
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=timezone.utc)
    duration = req.duration_seconds if req.duration_seconds is not None else max(5, int((now - started_at).total_seconds()))
    summary = _build_summary(memory, final_status, qual_status, failure_reason)

    await db.calls.update_one(
        {"call_id": req.call_id},
        {
            "$set": {
                "status": final_status,
                "failure_reason": failure_reason,
                "ended_at": now,
                "duration_seconds": duration,
                "qualification_result": qual_status,
                "summary": summary,
            }
        },
    )
    await db.conversations.update_one(
        {"conversation_id": call_doc["conversation_id"]},
        {"$set": {"status": "failed" if final_status == "failed" else "completed", "summary": summary, "updated_at": now}},
    )
    await _sync_customer_record(
        db=db,
        customer_id=call_doc["customer_id"],
        memory=memory,
        active_language=call_doc.get("active_language", "en"),
        qual_status=qual_status,
        qual_score=qual_score,
        qual_reason=qual_reason,
        follow_up_rec=follow_up_rec,
        summary=summary,
    )
    updated_call = await db.calls.find_one({"call_id": req.call_id})
    return {
        "call": _serialize_doc(updated_call),
        "qualification": {
            "status": qual_status,
            "score": qual_score,
            "reason": qual_reason,
            "follow_up_recommendation": follow_up_rec,
        },
    }


async def save_call_audio_sample(db: AsyncIOMotorDatabase, call_id: str, data: bytes, mime_type: str) -> str:
    ext = "webm" if "webm" in mime_type else "wav"
    filename = f"{call_id}.{ext}"
    file_path = AUDIO_SAMPLES_DIR / filename
    file_path.write_bytes(data)
    audio_url = f"/api/calls/{call_id}/audio"
    await db.calls.update_one(
        {"call_id": call_id},
        {"$set": {"audio_sample_url": audio_url, "audio_sample_mime": mime_type}},
    )
    return audio_url
