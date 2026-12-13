from datetime import datetime, timezone
from fastapi import APIRouter
from app.database.connection import db_manager
from app.models.schemas import ContextMemory, QualificationRules
from app.services.qualification_service import evaluate_lead_qualification, rules_from_doc

router = APIRouter(prefix="/api/qualification", tags=["Lead Qualification"])


@router.get("/rules")
async def get_qualification_rules():
    db = db_manager.get_db()
    doc = await db.qualification_rules.find_one({"rule_id": "default_rules"}, {"_id": 0})
    if not doc:
        return QualificationRules().model_dump()
    return doc


@router.put("/rules")
async def update_qualification_rules(payload: QualificationRules):
    db = db_manager.get_db()
    data = payload.model_dump()
    data["rule_id"] = "default_rules"
    data["updated_at"] = datetime.now(timezone.utc)
    await db.qualification_rules.update_one(
        {"rule_id": "default_rules"},
        {"$set": data},
        upsert=True,
    )
    return data


@router.post("/evaluate-all")
async def re_evaluate_all_leads():
    db = db_manager.get_db()
    rule_doc = await db.qualification_rules.find_one({"rule_id": "default_rules"})
    rules = rules_from_doc(rule_doc) if rule_doc else QualificationRules()
    customers = await db.customers.find({}).to_list(length=500)
    updated_count = 0
    for c in customers:
        memory = ContextMemory(
            known_name=c.get("name"),
            known_requirement=c.get("requirement"),
            known_budget_amount=c.get("budget_amount"),
            known_budget_text=c.get("budget_text"),
            known_interest_level=c.get("interest_level", "unknown"),
            known_callback_time=c.get("preferred_callback_time"),
        )
        q_status, q_score, q_reason, q_rec = evaluate_lead_qualification(memory, rules)
        await db.customers.update_one(
            {"customer_id": c["customer_id"]},
            {
                "$set": {
                    "qualification_status": q_status,
                    "qualification_score": q_score,
                    "qualification_reason": q_reason,
                    "follow_up_recommendation": q_rec,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
        )
        updated_count += 1
    return {"re_evaluated": updated_count}


@router.get("/leads")
async def list_qualification_pipeline():
    db = db_manager.get_db()
    customers = await db.customers.find({}, {"_id": 0}).sort("qualification_score", -1).to_list(length=300)
    return {"items": customers}
