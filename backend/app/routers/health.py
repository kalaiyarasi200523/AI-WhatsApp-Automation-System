from fastapi import APIRouter
from app.config import settings
from app.database.connection import db_manager

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
async def health_check():
    mongo_ok = False
    if db_manager.client is not None:
        try:
            await db_manager.client.admin.command("ping")
            mongo_ok = True
        except Exception:
            mongo_ok = False
    return {
        "status": "ok" if mongo_ok else "degraded",
        "app_name": settings.app_name,
        "mongodb_connected": mongo_ok,
        "mongodb_db": settings.mongodb_db_name,
        "gemini_configured": settings.gemini_configured,
        "gemini_model": settings.gemini_model,
        "whatsapp_mode": "live_cloud_api" if settings.whatsapp_live_configured else "simulation",
    }
