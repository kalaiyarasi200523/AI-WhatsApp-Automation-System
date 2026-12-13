from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from app.config import AUDIO_SAMPLES_DIR
from app.database.connection import db_manager

router = APIRouter(prefix="/api/calls", tags=["Call History"])


@router.get("")
async def list_calls(
    status: Optional[str] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    qualification_result: Optional[str] = Query(default=None),
):
    db = db_manager.get_db()
    query: dict = {}
    if status and status != "all":
        query["status"] = status
    if direction and direction != "all":
        query["direction"] = direction
    if qualification_result and qualification_result != "all":
        query["qualification_result"] = qualification_result
    items = await db.calls.find(query, {"_id": 0}).sort("started_at", -1).to_list(length=300)
    return {"items": items, "total": len(items)}


@router.get("/{call_id}")
async def get_call_detail(call_id: str):
    db = db_manager.get_db()
    call = await db.calls.find_one({"call_id": call_id}, {"_id": 0})
    if not call:
        raise HTTPException(status_code=404, detail="Call not found")
    conv = await db.conversations.find_one({"conversation_id": call.get("conversation_id")}, {"_id": 0})
    customer = await db.customers.find_one({"customer_id": call.get("customer_id")}, {"_id": 0})
    return {"call": call, "conversation": conv, "customer": customer}


@router.get("/{call_id}/audio")
async def get_call_audio(call_id: str):
    for ext in ("webm", "wav"):
        candidate = AUDIO_SAMPLES_DIR / f"{call_id}.{ext}"
        if candidate.exists():
            return FileResponse(str(candidate), media_type=f"audio/{ext}")
    raise HTTPException(status_code=404, detail="Audio recording not found for this call")
