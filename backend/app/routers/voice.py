from fastapi import APIRouter, File, HTTPException, UploadFile
from app.database.connection import db_manager
from app.models.schemas import EndVoiceCallRequest, SilenceEventRequest, StartVoiceCallRequest, VoiceTurnRequest
from app.services.conversation_engine import (
    end_voice_call,
    handle_silence_event,
    process_voice_turn,
    save_call_audio_sample,
    start_voice_call,
)

router = APIRouter(prefix="/api/voice", tags=["AI Voice Agent"])


@router.post("/start")
async def api_start_voice_call(payload: StartVoiceCallRequest):
    db = db_manager.get_db()
    return await start_voice_call(db, payload)


@router.post("/turn")
async def api_voice_turn(payload: VoiceTurnRequest):
    db = db_manager.get_db()
    try:
        return await process_voice_turn(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/silence")
async def api_silence_event(payload: SilenceEventRequest):
    db = db_manager.get_db()
    try:
        return await handle_silence_event(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/end")
async def api_end_voice_call(payload: EndVoiceCallRequest):
    db = db_manager.get_db()
    try:
        return await end_voice_call(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{call_id}/audio")
async def api_upload_call_audio(call_id: str, audio: UploadFile = File(...)):
    db = db_manager.get_db()
    call_doc = await db.calls.find_one({"call_id": call_id})
    if not call_doc:
        raise HTTPException(status_code=404, detail="Call not found")
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty audio payload")
    url = await save_call_audio_sample(db, call_id, data, audio.content_type or "audio/webm")
    return {"call_id": call_id, "audio_sample_url": url, "bytes": len(data)}
