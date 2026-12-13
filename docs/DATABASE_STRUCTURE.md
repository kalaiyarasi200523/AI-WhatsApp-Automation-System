# MongoDB Database Structure (`ai_whatsapp_automation`)

## Collections & Indexes

1. **`customers`** (Indexes: `customer_id` unique, `phone`, `qualification_status`, `updated_at`)
   - Stores extracted profile (`name`, `phone`, `company`, `requirement`, `budget_amount`, `budget_text`, `interest_level`, `preferred_callback_time`, `preferred_language`)
   - Tracks `previous_requirements[]`, `contradictions_log[]`, `qualification_status`, `qualification_score`, `qualification_reason`, `follow_up_recommendation`, `total_interactions`, `last_interaction_summary`.

2. **`calls`** (Indexes: `call_id` unique, `customer_id`, `status`, `started_at`)
   - Tracks `direction` (`inbound`/`outbound`), `status` (`in_progress`/`completed`/`failed`), `duration_seconds`, `languages_used[]`, `qualification_result`, `failure_reason`, `summary`, `audio_sample_url`, `interruption_count`, `silence_retry_count`, `requirement_changes_count`, `contradictions_count`, `conversation_id`.

3. **`conversations`** (Indexes: `conversation_id` unique, `customer_id`, `channel`, `updated_at`)
   - Stores unified `voice` and `whatsapp` transcripts (`messages[]`), `detected_intents[]`, and structured `context_memory` snapshot.

4. **`qualification_rules`** (Index: `rule_id` unique)
   - Configurable thresholds: `min_budget_qualified`, `high_budget_threshold`, `required_interest_levels[]`, `require_name`, `require_requirement`, `disqualifying_intents[]`.

5. **`whatsapp_enquiries`** (Indexes: `enquiry_id` unique, `customer_id`)
   - Tracks `mode` (`simulation` | `live_cloud_api`), `workflow_stage`, `latest_intent`, `message_status`, `follow_up_at`, `follow_up_notes`, and `messages[]`.

6. **`test_scenarios`** (Indexes: `scenario_id` unique, `number`)
   - Stores all 16 executable test conversation scenarios, last execution status, expected vs actual results, failure reasons, latency, and transcripts.

7. **`system_settings`** (Index: `settings_id` unique)
   - Persists Gemini model choice, global AI failure simulation toggle, silence timeout seconds, max retries, and TTS speech rate.
