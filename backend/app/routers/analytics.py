from fastapi import APIRouter
from app.database.connection import db_manager
from app.services.analytics_service import compute_dashboard_and_analytics

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/overview")
async def get_analytics_overview():
    db = db_manager.get_db()
    return await compute_dashboard_and_analytics(db)
