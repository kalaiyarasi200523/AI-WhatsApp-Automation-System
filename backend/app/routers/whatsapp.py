from fastapi import APIRouter, HTTPException
from app.config import settings
from app.database.connection import db_manager
from app.models.schemas import WhatsAppEnquiryCreate, WhatsAppFollowUpUpdate, WhatsAppReplyRequest
from app.services.whatsapp_service import add_whatsapp_reply, create_whatsapp_enquiry, update_whatsapp_followup

router = APIRouter(prefix="/api/whatsapp", tags=["WhatsApp Automation"])


@router.get("/enquiries")
async def list_whatsapp_enquiries():
    db = db_manager.get_db()
    items = await db.whatsapp_enquiries.find({}, {"_id": 0}).sort("updated_at", -1).to_list(length=200)
    return {
        "mode": "live_cloud_api" if settings.whatsapp_live_configured else "simulation",
        "items": items,
    }


@router.post("/enquiries")
async def api_create_whatsapp_enquiry(payload: WhatsAppEnquiryCreate):
    db = db_manager.get_db()
    return await create_whatsapp_enquiry(db, payload)


@router.post("/enquiries/{enquiry_id}/reply")
async def api_reply_whatsapp(enquiry_id: str, payload: WhatsAppReplyRequest):
    db = db_manager.get_db()
    try:
        return await add_whatsapp_reply(db, enquiry_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.patch("/enquiries/{enquiry_id}/followup")
async def api_update_followup(enquiry_id: str, payload: WhatsAppFollowUpUpdate):
    db = db_manager.get_db()
    try:
        return await update_whatsapp_followup(db, enquiry_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
