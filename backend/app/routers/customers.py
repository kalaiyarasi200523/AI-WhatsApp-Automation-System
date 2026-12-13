import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from app.database.connection import db_manager
from app.models.schemas import ContextMemory, CustomerCreate, CustomerUpdate
from app.services.qualification_service import evaluate_lead_qualification, rules_from_doc

router = APIRouter(prefix="/api/customers", tags=["Customers"])


@router.get("")
async def list_customers(
    search: Optional[str] = Query(default=None),
    qualification_status: Optional[str] = Query(default=None),
    interest_level: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
):
    db = db_manager.get_db()
    query: dict = {}
    if qualification_status and qualification_status != "all":
        query["qualification_status"] = qualification_status
    if interest_level and interest_level != "all":
        query["interest_level"] = interest_level
    if language and language != "all":
        query["preferred_language"] = language
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}},
            {"requirement": {"$regex": search, "$options": "i"}},
            {"company": {"$regex": search, "$options": "i"}},
        ]
    items = await db.customers.find(query, {"_id": 0}).sort("updated_at", -1).to_list(length=300)
    return {"items": items, "total": len(items)}


@router.get("/{customer_id}")
async def get_customer_profile(customer_id: str):
    db = db_manager.get_db()
    customer = await db.customers.find_one({"customer_id": customer_id}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    calls = await db.calls.find({"customer_id": customer_id}, {"_id": 0}).sort("started_at", -1).to_list(length=50)
    conversations = await db.conversations.find({"customer_id": customer_id}, {"_id": 0}).sort("updated_at", -1).to_list(length=50)
    return {"customer": customer, "calls": calls, "conversations": conversations}


@router.post("")
async def create_customer(payload: CustomerCreate):
    db = db_manager.get_db()
    now = datetime.now(timezone.utc)
    customer_id = f"CUST-{uuid.uuid4().hex[:8].upper()}"

    memory = ContextMemory(
        known_name=payload.name,
        known_requirement=payload.requirement,
        known_budget_amount=payload.budget_amount,
        known_budget_text=payload.budget_text or (f"₹{int(payload.budget_amount):,}" if payload.budget_amount else None),
        known_interest_level=payload.interest_level,
        known_callback_time=payload.preferred_callback_time,
    )
    rule_doc = await db.qualification_rules.find_one({"rule_id": "default_rules"})
    rules = rules_from_doc(rule_doc) if rule_doc else rules_from_doc({})
    q_status, q_score, q_reason, q_rec = evaluate_lead_qualification(memory, rules)

    doc = {
        "customer_id": customer_id,
        "name": payload.name,
        "phone": payload.phone,
        "email": payload.email,
        "company": payload.company,
        "requirement": payload.requirement,
        "previous_requirements": [],
        "budget_amount": payload.budget_amount,
        "budget_text": memory.known_budget_text,
        "currency": "INR",
        "interest_level": payload.interest_level,
        "preferred_callback_time": payload.preferred_callback_time,
        "preferred_language": payload.preferred_language,
        "qualification_status": q_status,
        "qualification_score": q_score,
        "qualification_reason": q_reason,
        "follow_up_recommendation": q_rec,
        "contradictions_log": [],
        "total_interactions": 0,
        "last_interaction_summary": None,
        "created_at": now,
        "updated_at": now,
        "is_demo_seed": False,
    }
    await db.customers.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@router.patch("/{customer_id}")
async def update_customer(customer_id: str, payload: CustomerUpdate):
    db = db_manager.get_db()
    existing = await db.customers.find_one({"customer_id": customer_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Customer not found")

    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if "budget_amount" in updates and "budget_text" not in updates:
        updates["budget_text"] = f"₹{int(updates['budget_amount']):,}"
    updates["updated_at"] = datetime.now(timezone.utc)

    # Track requirement change if modified manually
    ops: dict = {"$set": updates}
    if "requirement" in updates and existing.get("requirement") and updates["requirement"] != existing.get("requirement"):
        ops["$push"] = {
            "previous_requirements": {
                "old_requirement": existing["requirement"],
                "new_requirement": updates["requirement"],
                "changed_at": updates["updated_at"],
                "reason": "Updated via Customer Management",
            }
        }
    await db.customers.update_one({"customer_id": customer_id}, ops)
    updated = await db.customers.find_one({"customer_id": customer_id}, {"_id": 0})
    return updated


@router.delete("/{customer_id}")
async def delete_customer(customer_id: str):
    db = db_manager.get_db()
    res = await db.customers.delete_one({"customer_id": customer_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Customer not found")
    return {"deleted": True, "customer_id": customer_id}
