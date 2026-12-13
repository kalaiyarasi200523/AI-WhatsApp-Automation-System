from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from app.database.connection import db_manager

router = APIRouter(prefix="/api/conversations", tags=["Conversation History"])


@router.get("")
async def list_conversations(
    channel: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    db = db_manager.get_db()
    query: dict = {}
    if channel and channel != "all":
        query["channel"] = channel
    if search:
        query["$or"] = [
            {"customer_name": {"$regex": search, "$options": "i"}},
            {"summary": {"$regex": search, "$options": "i"}},
        ]
    items = await db.conversations.find(query, {"_id": 0}).sort("updated_at", -1).to_list(length=300)
    return {"items": items, "total": len(items)}


@router.get("/{conversation_id}")
async def get_conversation_detail(conversation_id: str):
    db = db_manager.get_db()
    conv = await db.conversations.find_one({"conversation_id": conversation_id}, {"_id": 0})
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    customer = await db.customers.find_one({"customer_id": conv.get("customer_id")}, {"_id": 0})
    return {"conversation": conv, "customer": customer}
