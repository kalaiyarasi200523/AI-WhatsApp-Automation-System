from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database.connection import db_manager
from app.database.indexes import ensure_indexes
from app.database.seed import seed_database
from app.routers import (
    analytics,
    calls,
    conversations,
    customers,
    health,
    qualification,
    scenarios,
    settings as settings_router,
    voice,
    whatsapp,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db_manager.connect()
    db = db_manager.get_db()
    await ensure_indexes(db)
    await seed_database(db, force_reset=False)
    try:
        yield
    finally:
        await db_manager.disconnect()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="AI-Powered WhatsApp Automation & Voice Conversational Workflow Engine API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(voice.router)
app.include_router(whatsapp.router)
app.include_router(customers.router)
app.include_router(calls.router)
app.include_router(conversations.router)
app.include_router(qualification.router)
app.include_router(analytics.router)
app.include_router(scenarios.router)
app.include_router(settings_router.router)


@app.get("/")
async def root():
    return {
        "app": settings.app_name,
        "docs": "/docs",
        "health": "/api/health",
    }
