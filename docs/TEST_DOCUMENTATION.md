# Test Documentation

## Automated Test Suites (`tests/`)

1. **`tests/test_conversation_engine.py`** — Unit & state tests for language switching (`en`, `hi`, `ta`), entity extraction, mid-call requirement changes, contradiction detection & resolution, unrelated question redirection, and configurable qualification scoring.
2. **`tests/test_15_scenarios.py`** — Live end-to-end execution of all **16 scenarios** (`SCN-01` through `SCN-16`) against FastAPI + MongoDB, verifying expected vs actual outcomes, failure reasons, and persistence.
3. **`tests/test_api_integration.py`** — REST API tests covering `/api/health`, `/api/customers`, `/api/voice/*`, `/api/whatsapp/*`, `/api/qualification/*`, `/api/analytics/overview`, and `/api/settings`.

## 16 Built-In Scenarios (Executable via UI & API)

| # | ID | Scenario | Expected Outcome |
|---|-----|----------|------------------|
| 1 | SCN-01 | Successful customer enquiry | Qualified lead, name/requirement/budget/callback captured |
| 2 | SCN-02 | Customer with a low budget | Unqualified lead (`budget < 25,000 INR`) |
| 3 | SCN-03 | Customer with a high budget | Qualified lead with enterprise score >= 85 |
| 4 | SCN-04 | Customer changes requirements midway | Pivot detected, old requirement logged, clarified & updated |
| 5 | SCN-05 | Customer gives contradictory information | Contradiction flagged, clarified, updated on confirmation |
| 6 | SCN-06 | Customer asks an unrelated question | Off-topic acknowledged briefly & steered back to scope |
| 7 | SCN-07 | Customer interrupts the AI | Barge-in logged, TTS stopped, utterance handled smoothly |
| 8 | SCN-08 | Customer remains silent | Retry prompts issued; closed with `customer_unresponsive_silence` |
| 9 | SCN-09 | Customer gives incomplete information | Marked `pending` / `follow_up_needed` without false qualification |
| 10 | SCN-10 | Customer switches language | Auto-switches mid-call to Hindi (`hi`) and qualifies lead |
| 11 | SCN-11 | Customer is not interested | Polite opt-out closing; marked `unqualified` |
| 12 | SCN-12 | Customer requests a callback | Callback time captured; `follow_up_needed` scheduled |
| 13 | SCN-13 | Speech recognition failure | Graceful STT retry; fails cleanly with `speech_recognition_failure` |
| 14 | SCN-14 | AI response failure | LLM error caught cleanly; fails with `ai_response_failure` |
| 15 | SCN-15 | Successful lead qualification | Outbound lead scored >= 80 & auto-saved in MongoDB |
| 16 | SCN-16 | Returning customer context memory | Prior customer profile & requirement recalled on greeting |
