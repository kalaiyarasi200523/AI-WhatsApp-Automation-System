# REST API Documentation

Base URL: `http://127.0.0.1:8000` (Interactive OpenAPI docs available at `/docs`)

## 1. Health
- `GET /api/health` — Returns MongoDB connectivity, Gemini configuration status, and WhatsApp mode (`simulation` or `live_cloud_api`).

## 2. AI Voice Agent (`/api/voice`)
- `POST /api/voice/start` — Starts an inbound or outbound call, loads returning customer context if matched, creates `calls` and `conversations` documents, returns initial greeting.
- `POST /api/voice/turn` — Processes a customer turn (`utterance`, `language`, `interrupted_ai`, `speech_recognition_error`, `simulate_ai_failure`). Performs language detection, entity extraction, requirement change & contradiction detection, qualification scoring, and contextual AI reply.
- `POST /api/voice/silence` — Records a silence timeout event; issues localized retry prompts up to `max_silence_retries`, then closes call with `customer_unresponsive_silence`.
- `POST /api/voice/end` — Finalizes call duration, status, summary, and syncs lead qualification status to MongoDB.
- `POST /api/voice/{call_id}/audio` — Uploads browser-recorded `audio/webm` call sample (`multipart/form-data`).

## 3. WhatsApp Automation (`/api/whatsapp`)
- `GET /api/whatsapp/enquiries` — Lists WhatsApp enquiries and current delivery mode (`simulation` or `live_cloud_api`).
- `POST /api/whatsapp/enquiries` — Creates an incoming WhatsApp enquiry, classifies intent, generates automated AI reply, qualifies lead, and updates workflow stage.
- `POST /api/whatsapp/enquiries/{enquiry_id}/reply` — Simulates customer reply (re-triggers AI) or sends manual agent follow-up.
- `PATCH /api/whatsapp/enquiries/{enquiry_id}/followup` — Updates follow-up timestamp, notes, and workflow stage.

## 4. Customers (`/api/customers`)
- `GET /api/customers` — Filterable by `search`, `qualification_status`, `interest_level`, `language`.
- `GET /api/customers/{customer_id}` — Full customer profile including past calls and conversations.
- `POST /api/customers` — Creates customer and auto-scores lead qualification.
- `PATCH /api/customers/{customer_id}` — Updates fields and logs requirement changes.
- `DELETE /api/customers/{customer_id}` — Deletes a customer record.

## 5. Call History & Conversation History
- `GET /api/calls` & `GET /api/calls/{call_id}` & `GET /api/calls/{call_id}/audio`
- `GET /api/conversations` & `GET /api/conversations/{conversation_id}`

## 6. Lead Qualification (`/api/qualification`)
- `GET /api/qualification/rules` & `PUT /api/qualification/rules`
- `POST /api/qualification/evaluate-all` — Re-scores all stored customers against updated rules.
- `GET /api/qualification/leads`

## 7. Analytics & Test Scenarios & Settings
- `GET /api/analytics/overview`
- `GET /api/scenarios`, `POST /api/scenarios/{scenario_id}/run`, `POST /api/scenarios/run-all`
- `GET /api/settings`, `PUT /api/settings`, `POST /api/settings/reseed`
