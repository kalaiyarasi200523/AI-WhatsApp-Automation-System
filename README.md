# AI-Powered WhatsApp Automation System

AI powered WhatsApp Automation System — a full-stack conversational automation platform built using React, TypeScript, Tailwind CSS, FastAPI, Python, MongoDB, Web Speech API, and Google Gemini integration.

## Key Capabilities

- **AI Voice Agent (Inbound & Outbound):** Browser microphone speech-to-text, audio recording, text-to-speech playback, interruption handling, silence detection, and language switching (English, Hindi/Hinglish, and Tamil).
- **Intelligent Conversation Engine:** Context memory across conversations, requirement change detection, clarification, contradiction handling, and off-topic redirection.
- **WhatsApp Automation Workflow:** Enquiry intake, intent classification, automated replies, lead qualification, and follow-up scheduling. Runs in Simulation Mode unless Meta WhatsApp Cloud API credentials are configured.
- **Configurable Lead Qualification:** Editable budget, interest, and completeness rules stored in MongoDB, with lead re-scoring.
- **Analytics & History:** Dashboard KPIs, call trends, failure breakdowns, language usage charts, transcripts, and recorded audio playback.
- **Automated Testing:** Includes 16 executable test scenarios that can be run individually or through the test suite.

## Folder Structure

- `backend/` — FastAPI application, routers, AI conversation engine, and MongoDB integration.
- `frontend/` — React, TypeScript, and Tailwind CSS dashboard.
- `database/` — MongoDB schema reference and seed metadata.
- `docs/` — Architecture, conversation flow, API, database, and test documentation.
- `tests/` — Automated unit, scenario, and API integration tests.
- `demo/` — Demo recording script and captured demo video.

## Setup Instructions

### 1. Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Configure the required values in `.env`, including `MONGODB_URI` and `GEMINI_API_KEY`. WhatsApp Cloud API credentials are optional when using Simulation Mode.

### 2. Start MongoDB

Make sure MongoDB is running locally at:

```text
127.0.0.1:27017
```

Alternatively, configure a different MongoDB connection string using `MONGODB_URI`.

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Start the Backend

```bash
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Start the Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local frontend URL displayed in the terminal. Chrome or Edge is recommended for Web Speech API features.

### 6. Run Tests

```bash
cd backend
pytest
```

## Project Information

**Project Name:** AI-Powered WhatsApp Automation System

**Technologies:** React, TypeScript, Tailwind CSS, Python, FastAPI, MongoDB, Web Speech API, and Google Gemini.

**Note:** WhatsApp messaging runs in Simulation Mode unless valid WhatsApp Cloud API credentials are configured.