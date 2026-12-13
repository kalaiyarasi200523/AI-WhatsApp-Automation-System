# AI-Powered WhatsApp Automation System

A complete, full-stack conversational automation platform built from scratch with **React + TypeScript + Tailwind CSS**, **FastAPI (Python)**, **MongoDB**, **Web Speech API (STT/TTS)**, and **Google Gemini LLM** integration.

## Key Capabilities

- **AI Voice Agent (Inbound & Outbound)**: Browser microphone speech-to-text, MediaRecorder audio sample storage, text-to-speech playback, barge-in interruption handling, silence detection with auto-retry, and mid-conversation language switching (**English**, **Hindi/Hinglish**, **Tamil**).
- **Intelligent Conversation Engine**: Context memory across turns and repeat calls, mid-call requirement change detection & clarification, contradiction detection & resolution, and off-topic question redirection.
- **WhatsApp Automation Workflow**: Enquiry intake, intent classification, automated contextual replies, lead qualification pipeline, and follow-up scheduling (runs in clearly labelled **Simulation Mode** unless Meta WhatsApp Cloud API credentials are provided).
- **Configurable Lead Qualification**: Editable budget/interest/completeness rules stored in MongoDB with one-click re-scoring across all leads.
- **Analytics & History**: Real-time KPIs, call trends, failure reason breakdowns, language usage charts, full transcripts, and recorded audio playback.
- **16 Executable Test Scenarios**: Run individual scenarios or the entire suite live from the UI or `pytest`.

## Folder Structure

- `backend/` — FastAPI application, routers, AI conversation engine, and MongoDB integration
- `frontend/` — React + TypeScript + Tailwind CSS SaaS dashboard (10 pages + animated pastel UI)
- `database/` — MongoDB schema reference and seed metadata
- `docs/` — Architecture, conversation flow, API, database, and test documentation
- `tests/` — Automated pytest unit, scenario, and API integration tests
- `demo/` — Automated demo recording script and captured demo video (`demo_video.webm` / `.mp4`)

## Setup Instructions

### 1. Environment Variables
```bash
cp .env.example .env
```
Configure `MONGODB_URI`, `GEMINI_API_KEY` (optional — contextual dialogue fallback runs when unset), and optional WhatsApp Cloud API credentials.

### 2. Start MongoDB
Ensure MongoDB (`mongod`) is running on `127.0.0.1:27017` (or set `MONGODB_URI`).

### 3. Start Backend (FastAPI)
```bash
pip install -r requirements.txt
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Interactive API docs: `http://127.0.0.1:8000/docs`

### 4. Start Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in Chrome or Edge (recommended for Web Speech API microphone STT & TTS).

### 5. Run Tests
```bash
cd backend
pytest
```
