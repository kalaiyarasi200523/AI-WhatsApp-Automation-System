export type NavPageId =
  | 'dashboard'
  | 'voice-agent'
  | 'whatsapp'
  | 'customers'
  | 'call-history'
  | 'conversation-history'
  | 'lead-qualification'
  | 'analytics'
  | 'test-scenarios'
  | 'settings';

export type LanguageCode = 'en' | 'hi' | 'ta' | 'en-hi';

export interface RequirementChangeRecord {
  old_requirement?: string | null;
  new_requirement: string;
  changed_at: string;
  reason: string;
}

export interface ContradictionRecord {
  field: string;
  old_value: string;
  new_value: string;
  resolved: boolean;
  clarification_prompt?: string | null;
  detected_at: string;
}

export interface Customer {
  customer_id: string;
  name: string;
  phone: string;
  email?: string | null;
  company?: string | null;
  requirement?: string | null;
  previous_requirements: RequirementChangeRecord[];
  budget_amount?: number | null;
  budget_text?: string | null;
  currency: string;
  interest_level: 'high' | 'medium' | 'low' | 'none' | 'unknown';
  preferred_callback_time?: string | null;
  preferred_language: LanguageCode;
  qualification_status: 'qualified' | 'unqualified' | 'pending' | 'follow_up_needed';
  qualification_score: number;
  qualification_reason?: string | null;
  follow_up_recommendation?: string | null;
  contradictions_log: ContradictionRecord[];
  total_interactions: number;
  last_interaction_summary?: string | null;
  created_at: string;
  updated_at: string;
  is_demo_seed?: boolean;
}

export interface CallRecord {
  call_id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  direction: 'inbound' | 'outbound';
  status: 'in_progress' | 'completed' | 'failed' | 'interrupted' | 'no_response';
  started_at: string;
  ended_at?: string | null;
  duration_seconds: number;
  languages_used: LanguageCode[];
  active_language: LanguageCode;
  qualification_result: 'qualified' | 'unqualified' | 'pending' | 'follow_up_needed';
  failure_reason?: string | null;
  summary?: string | null;
  audio_sample_url?: string | null;
  interruption_count: number;
  silence_retry_count: number;
  requirement_changes_count: number;
  contradictions_count: number;
  conversation_id: string;
  is_demo_seed?: boolean;
}

export interface ConversationMessage {
  turn_id: string;
  speaker: 'customer' | 'agent' | 'system';
  text: string;
  language: LanguageCode;
  intent?: string | null;
  interrupted_ai?: boolean;
  is_unrelated_question?: boolean;
  requirement_changed?: boolean;
  contradiction_detected?: boolean;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface ContextMemory {
  known_name?: string | null;
  known_requirement?: string | null;
  previous_requirements: string[];
  known_budget_amount?: number | null;
  known_budget_text?: string | null;
  known_interest_level: string;
  known_callback_time?: string | null;
  pending_clarification?: string | null;
  returning_customer?: boolean;
  prior_summary?: string | null;
}

export interface ConversationRecord {
  conversation_id: string;
  channel: 'voice' | 'whatsapp';
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  call_id?: string | null;
  status: string;
  active_language: LanguageCode;
  languages_used: LanguageCode[];
  detected_intents: string[];
  messages: ConversationMessage[];
  context_memory: ContextMemory;
  summary?: string | null;
  created_at: string;
  updated_at: string;
  is_demo_seed?: boolean;
}

export interface WhatsAppMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  status: string;
  intent?: string;
  language: LanguageCode;
  timestamp: string;
}

export interface WhatsAppEnquiry {
  enquiry_id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  conversation_id: string;
  mode: 'simulation' | 'live_cloud_api';
  workflow_stage: string;
  latest_message: string;
  latest_intent: string;
  message_status: string;
  qualification_status: string;
  follow_up_at?: string | null;
  follow_up_notes?: string | null;
  messages: WhatsAppMessage[];
  created_at: string;
  updated_at: string;
  is_demo_seed?: boolean;
}

export interface QualificationRules {
  rule_id: string;
  min_budget_qualified: number;
  high_budget_threshold: number;
  currency: string;
  required_interest_levels: string[];
  require_name: boolean;
  require_requirement: boolean;
  require_callback_for_followup: boolean;
  disqualifying_intents: string[];
  auto_schedule_followup: boolean;
  updated_at?: string;
}

export interface TestScenario {
  scenario_id: string;
  number: number;
  title: string;
  category: string;
  description: string;
  expected_result: string;
  last_status: 'passed' | 'failed' | 'pending';
  actual_result?: string | null;
  failure_reason?: string | null;
  duration_ms?: number | null;
  transcript: ConversationMessage[];
  extracted_data: ContextMemory;
  last_run_at?: string | null;
}

export interface AnalyticsOverview {
  kpis: {
    total_conversations: number;
    total_calls: number;
    successful_calls: number;
    failed_calls: number;
    in_progress_calls: number;
    qualified_leads: number;
    unqualified_leads: number;
    pending_followups: number;
    total_customers: number;
    total_whatsapp_enquiries: number;
    avg_duration_seconds: number;
    qualification_rate: number;
    live_calls_count: number;
    demo_calls_count: number;
  };
  charts: {
    trends: Array<{ date: string; total: number; successful: number; failed: number; qualified: number }>;
    failure_reasons: Array<{ reason: string; raw_key: string; count: number }>;
    language_usage: Array<{ language: string; code: string; count: number }>;
    intent_distribution: Array<{ intent: string; count: number }>;
    qualification_breakdown: Array<{ status: string; count: number }>;
  };
  recent_activity: Array<{
    id: string;
    type: string;
    title: string;
    status: string;
    qualification: string;
    summary: string;
    timestamp: string;
    is_demo_seed?: boolean;
  }>;
}
