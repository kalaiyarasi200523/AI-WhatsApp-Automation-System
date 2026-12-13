from datetime import datetime, timezone
from fastapi import APIRouter
from app.config import settings
from app.database.connection import db_manager
from app.database.seed import seed_database
from app.models.schemas import SystemSettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("")
async def get_settings():
    db = db_manager.get_db()
    doc = await db.system_settings.find_one({"settings_id": "global"}, {"_id": 0})
    counts = {
        "customers": await db.customers.count_documents({}),
        "calls": await db.calls.count_documents({}),
        "conversations": await db.conversations.count_documents({}),
        "whatsapp_enquiries": await db.whatsapp_enquiries.count_documents({}),
        "test_scenarios": await db.test_scenarios.count_documents({}),
    }
    return {
        "settings": doc or {},
        "environment": {
            "gemini_configured": settings.gemini_configured,
            "whatsapp_live_configured": settings.whatsapp_live_configured,
            "mongodb_db": settings.mongodb_db_name,
            "mongodb_connected": db_manager.connected,
        },
        "collection_counts": counts,
    }


@router.put("")
async def update_settings(payload: SystemSettingsUpdate):
    db = db_manager.get_db()
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    updates["updated_at"] = datetime.now(timezone.utc)
    await db.system_settings.update_one(
        {"settings_id": "global"},
        {"$set": updates},
        upsert=True,
    )
    doc = await db.system_settings.find_one({"settings_id": "global"}, {"_id": 0})
    return {"settings": doc}


@router.post("/reseed")
async def reseed_demo_data():
    db = db_manager.get_db()
    counts = await seed_database(db, force_reset=True)
    return {"reseeded": True, "counts": counts}
