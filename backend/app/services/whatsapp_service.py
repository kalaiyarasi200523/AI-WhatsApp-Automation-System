import uuid
from datetime import datetime, timezone
from typing import Any, Dict
import httpx
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import settings
from app.models.schemas import (
    ContextMemory,
    LanguageCode,
    WhatsAppEnquiryCreate,
    WhatsAppFollowUpUpdate,
    WhatsAppReplyRequest,
)
from app.services.extraction_service import analyze_utterance
from app.services.language_service import detect_language
from app.services.llm_client import AIResponseError, generate_agent_reply
from app.services.qualification_service import evaluate_lead_qualification, rules_from_doc


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


async def _send_via_whatsapp_cloud_api(phone: str, text: str) -> Dict[str, Any]:
    """Send message using Meta WhatsApp Cloud API when real credentials are configured."""
    if not settings.whatsapp_live_configured:
        return {"sent": False, "mode": "simulation", "status": "simulated_sent"}

    url = f"https://graph.facebook.com/v20.0/{settings.whatsapp_phone_number_id}/messages"
    headers = {"Authorization": f"Bearer {settings.whatsapp_access_token}", "Content-Type": "application/json"}
    payload = {
        "messaging_product": "whatsapp",
        "to": phone.replace("+", "").replace(" ", ""),
        "type": "text",
        "text": {"body": text},
    }
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise RuntimeError(f"WhatsApp Cloud API error {resp.status_code}: {resp.text}")
        return {"sent": True, "mode": "live_cloud_api", "status": "delivered", "api_response": resp.json()}


async def create_whatsapp_enquiry(db: AsyncIOMotorDatabase, req: WhatsAppEnquiryCreate) -> Dict[str, Any]:
    now = _now()
    existing_cust = await db.customers.find_one({"phone": req.customer_phone})
    if existing_cust:
        customer_id = existing_cust["customer_id"]
        memory = ContextMemory(
            known_name=existing_cust.get("name") or req.customer_name,
            known_requirement=existing_cust.get("requirement"),
            known_budget_amount=existing_cust.get("budget_amount"),
            known_budget_text=existing_cust.get("budget_text"),
            known_interest_level=existing_cust.get("interest_level", "unknown"),
            known_callback_time=existing_cust.get("preferred_callback_time"),
            returning_customer=True,
            prior_summary=existing_cust.get("last_interaction_summary"),
        )
    else:
        customer_id = _new_id("CUST")
        memory = ContextMemory(known_name=req.customer_name)
        await db.customers.insert_one({
            "customer_id": customer_id,
            "name": req.customer_name,
            "phone": req.customer_phone,
            "email": None,
            "company": None,
            "requirement": None,
            "previous_requirements": [],
            "budget_amount": None,
            "budget_text": None,
            "currency": "INR",
            "interest_level": "unknown",
            "preferred_callback_time": None,
            "preferred_language": req.language or "en",
            "qualification_status": "pending",
            "qualification_score": 0,
            "qualification_reason": "WhatsApp enquiry received",
            "follow_up_recommendation": "Qualify via automated WhatsApp flow.",
            "contradictions_log": [],
            "total_interactions": 1,
            "last_interaction_summary": None,
            "created_at": now,
            "updated_at": now,
            "is_demo_seed": False,
        })

    lang: LanguageCode = req.language or "en"
    detected_lang, switched = detect_language(req.message, lang)
    lang = detected_lang
    extraction = analyze_utterance(req.message, memory, language_switched=switched)

    if extraction.requirement:
        memory.known_requirement = extraction.requirement
    if extraction.budget_amount is not None:
        memory.known_budget_amount = extraction.budget_amount
        memory.known_budget_text = extraction.budget_text
    if extraction.interest_level:
        memory.known_interest_level = extraction.interest_level
    if extraction.callback_time:
        memory.known_callback_time = extraction.callback_time

    rule_doc = await db.qualification_rules.find_one({"rule_id": "default_rules"})
    rules = rules_from_doc(rule_doc) if rule_doc else rules_from_doc({})
    qual_status, qual_score, qual_reason, follow_up_rec = evaluate_lead_qualification(memory, rules, extraction.intent)

    try:
        reply_text, _ = await generate_agent_reply(
            utterance=req.message,
            language=lang,
            memory=memory,
            extraction=extraction,
            qual_status=qual_status,
            history=[],
            language_switched=switched,
        )
    except AIResponseError as exc:
        reply_text = f"We received your enquiry, {req.customer_name}. (Automated AI reply temporarily unavailable: {exc})"

    delivery = await _send_via_whatsapp_cloud_api(req.customer_phone, reply_text)

    conv_id = _new_id("CONV")
    enquiry_id = _new_id("WA")
    inbound_msg = {"id": _new_id("WM"), "direction": "inbound", "text": req.message, "status": "read", "intent": extraction.intent, "language": lang, "timestamp": now}
    outbound_msg = {"id": _new_id("WM"), "direction": "outbound", "text": reply_text, "status": delivery["status"], "intent": "contextual_reply", "language": lang, "timestamp": now}

    stage = "follow_up_scheduled" if memory.known_callback_time else ("lead_qualified" if qual_status == "qualified" else "ai_replied")

    await db.conversations.insert_one({
        "conversation_id": conv_id,
        "channel": "whatsapp",
        "customer_id": customer_id,
        "customer_name": req.customer_name,
        "customer_phone": req.customer_phone,
        "call_id": None,
        "status": "active",
        "active_language": lang,
        "languages_used": [lang],
        "detected_intents": [extraction.intent],
        "messages": [
            {"turn_id": inbound_msg["id"], "speaker": "customer", "text": req.message, "language": lang, "intent": extraction.intent, "timestamp": now, "interrupted_ai": False, "is_unrelated_question": extraction.is_unrelated_question, "requirement_changed": False, "contradiction_detected": False, "metadata": {"channel": "whatsapp"}},
            {"turn_id": outbound_msg["id"], "speaker": "agent", "text": reply_text, "language": lang, "intent": "contextual_reply", "timestamp": now, "interrupted_ai": False, "is_unrelated_question": False, "requirement_changed": False, "contradiction_detected": False, "metadata": {"channel": "whatsapp", "mode": delivery["mode"]}},
        ],
        "context_memory": memory.model_dump(),
        "summary": f"WhatsApp enquiry from {req.customer_name}: {memory.known_requirement or req.message[:60]}",
        "created_at": now,
        "updated_at": now,
        "is_demo_seed": False,
    })

    enquiry_doc = {
        "enquiry_id": enquiry_id,
        "customer_id": customer_id,
        "customer_name": req.customer_name,
        "customer_phone": req.customer_phone,
        "conversation_id": conv_id,
        "mode": delivery["mode"],
        "workflow_stage": stage,
        "latest_message": req.message,
        "latest_intent": extraction.intent,
        "message_status": delivery["status"],
        "qualification_status": qual_status,
        "follow_up_at": memory.known_callback_time,
        "follow_up_notes": follow_up_rec,
        "messages": [inbound_msg, outbound_msg],
        "created_at": now,
        "updated_at": now,
        "is_demo_seed": False,
    }
    await db.whatsapp_enquiries.insert_one(enquiry_doc)

    await db.customers.update_one(
        {"customer_id": customer_id},
        {
            "$set": {
                "requirement": memory.known_requirement,
                "budget_amount": memory.known_budget_amount,
                "budget_text": memory.known_budget_text,
                "interest_level": memory.known_interest_level,
                "preferred_callback_time": memory.known_callback_time,
                "preferred_language": lang,
                "qualification_status": qual_status,
                "qualification_score": qual_score,
                "qualification_reason": qual_reason,
                "follow_up_recommendation": follow_up_rec,
                "updated_at": now,
            }
        },
    )

    return {k: v for k, v in enquiry_doc.items() if k != "_id"}


async def add_whatsapp_reply(db: AsyncIOMotorDatabase, enquiry_id: str, req: WhatsAppReplyRequest) -> Dict[str, Any]:
    now = _now()
    enq = await db.whatsapp_enquiries.find_one({"enquiry_id": enquiry_id})
    if not enq:
        raise ValueError(f"WhatsApp enquiry {enquiry_id} not found")

    conv = await db.conversations.find_one({"conversation_id": enq["conversation_id"]})
    memory = ContextMemory(**(conv or {}).get("context_memory", {}))
    lang: LanguageCode = req.language or (conv or {}).get("active_language", "en")

    if req.sender == "agent":
        delivery = await _send_via_whatsapp_cloud_api(enq["customer_phone"], req.message)
        out_msg = {"id": _new_id("WM"), "direction": "outbound", "text": req.message, "status": delivery["status"], "intent": "manual_follow_up", "language": lang, "timestamp": now}
        await db.whatsapp_enquiries.update_one(
            {"enquiry_id": enquiry_id},
            {"$push": {"messages": out_msg}, "$set": {"latest_message": req.message, "message_status": delivery["status"], "updated_at": now}},
        )
        updated = await db.whatsapp_enquiries.find_one({"enquiry_id": enquiry_id})
        return {k: v for k, v in updated.items() if k != "_id"}

    detected_lang, switched = detect_language(req.message, lang)
    lang = detected_lang
    extraction = analyze_utterance(req.message, memory, language_switched=switched)

    if extraction.requirement:
        if extraction.requirement_changed and memory.known_requirement:
            memory.previous_requirements.append(memory.known_requirement)
        memory.known_requirement = extraction.requirement
    if extraction.budget_amount is not None and not extraction.contradiction_detected:
        memory.known_budget_amount = extraction.budget_amount
        memory.known_budget_text = extraction.budget_text
    if extraction.contradiction_detected:
        memory.pending_clarification = f"Confirm {extraction.contradiction_field}: {extraction.contradiction_old} vs {extraction.contradiction_new}"
    elif extraction.contradiction_resolved:
        memory.pending_clarification = None
        if extraction.budget_amount is not None:
            memory.known_budget_amount = extraction.budget_amount
            memory.known_budget_text = extraction.budget_text
    if extraction.interest_level:
        memory.known_interest_level = extraction.interest_level
    if extraction.callback_time:
        memory.known_callback_time = extraction.callback_time

    rule_doc = await db.qualification_rules.find_one({"rule_id": "default_rules"})
    rules = rules_from_doc(rule_doc) if rule_doc else rules_from_doc({})
    qual_status, qual_score, qual_reason, follow_up_rec = evaluate_lead_qualification(memory, rules, extraction.intent)

    reply_text, _ = await generate_agent_reply(
        utterance=req.message,
        language=lang,
        memory=memory,
        extraction=extraction,
        qual_status=qual_status,
        history=(conv or {}).get("messages", []),
        language_switched=switched,
    )
    delivery = await _send_via_whatsapp_cloud_api(enq["customer_phone"], reply_text)

    in_msg = {"id": _new_id("WM"), "direction": "inbound", "text": req.message, "status": "read", "intent": extraction.intent, "language": lang, "timestamp": now}
    out_msg = {"id": _new_id("WM"), "direction": "outbound", "text": reply_text, "status": delivery["status"], "intent": "contextual_reply", "language": lang, "timestamp": now}

    stage = "follow_up_scheduled" if memory.known_callback_time else ("lead_qualified" if qual_status == "qualified" else "ai_replied")
    await db.whatsapp_enquiries.update_one(
        {"enquiry_id": enquiry_id},
        {
            "$push": {"messages": {"$each": [in_msg, out_msg]}},
            "$set": {
                "latest_message": req.message,
                "latest_intent": extraction.intent,
                "message_status": delivery["status"],
                "qualification_status": qual_status,
                "workflow_stage": stage,
                "follow_up_at": memory.known_callback_time or enq.get("follow_up_at"),
                "follow_up_notes": follow_up_rec,
                "updated_at": now,
            },
        },
    )
    if conv:
        await db.conversations.update_one(
            {"conversation_id": conv["conversation_id"]},
            {
                "$set": {"active_language": lang, "context_memory": memory.model_dump(), "updated_at": now},
                "$push": {
                    "messages": {
                        "$each": [
                            {"turn_id": in_msg["id"], "speaker": "customer", "text": req.message, "language": lang, "intent": extraction.intent, "timestamp": now, "interrupted_ai": False, "is_unrelated_question": extraction.is_unrelated_question, "requirement_changed": extraction.requirement_changed, "contradiction_detected": extraction.contradiction_detected, "metadata": {"channel": "whatsapp"}},
                            {"turn_id": out_msg["id"], "speaker": "agent", "text": reply_text, "language": lang, "intent": "contextual_reply", "timestamp": now, "interrupted_ai": False, "is_unrelated_question": False, "requirement_changed": False, "contradiction_detected": False, "metadata": {"channel": "whatsapp"}},
                        ]
                    }
                },
            },
        )
    await db.customers.update_one(
        {"customer_id": enq["customer_id"]},
        {
            "$set": {
                "requirement": memory.known_requirement,
                "budget_amount": memory.known_budget_amount,
                "budget_text": memory.known_budget_text,
                "interest_level": memory.known_interest_level,
                "preferred_callback_time": memory.known_callback_time,
                "qualification_status": qual_status,
                "qualification_score": qual_score,
                "qualification_reason": qual_reason,
                "follow_up_recommendation": follow_up_rec,
                "updated_at": now,
            }
        },
    )
    updated = await db.whatsapp_enquiries.find_one({"enquiry_id": enquiry_id})
    return {k: v for k, v in updated.items() if k != "_id"}


async def update_whatsapp_followup(db: AsyncIOMotorDatabase, enquiry_id: str, req: WhatsAppFollowUpUpdate) -> Dict[str, Any]:
    updates: Dict[str, Any] = {"updated_at": _now()}
    if req.follow_up_at is not None:
        updates["follow_up_at"] = req.follow_up_at
    if req.follow_up_notes is not None:
        updates["follow_up_notes"] = req.follow_up_notes
    if req.workflow_stage is not None:
        updates["workflow_stage"] = req.workflow_stage
    await db.whatsapp_enquiries.update_one({"enquiry_id": enquiry_id}, {"$set": updates})
    doc = await db.whatsapp_enquiries.find_one({"enquiry_id": enquiry_id})
    if not doc:
        raise ValueError(f"WhatsApp enquiry {enquiry_id} not found")
    return {k: v for k, v in doc.items() if k != "_id"}
