from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


LanguageCode = Literal["en", "hi", "ta", "en-hi"]
InterestLevel = Literal["high", "medium", "low", "none", "unknown"]
QualificationStatus = Literal["qualified", "unqualified", "pending", "follow_up_needed"]
CallDirection = Literal["inbound", "outbound"]
CallStatus = Literal["in_progress", "completed", "failed", "interrupted", "no_response"]


class RequirementChangeRecord(BaseModel):
    old_requirement: Optional[str] = None
    new_requirement: str
    changed_at: datetime = Field(default_factory=utc_now)
    reason: str = "Customer updated requirement mid-conversation"


class ContradictionRecord(BaseModel):
    field: str
    old_value: str
    new_value: str
    resolved: bool = False
    clarification_prompt: Optional[str] = None
    detected_at: datetime = Field(default_factory=utc_now)


class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=5, max_length=32)
    email: Optional[str] = None
    company: Optional[str] = None
    requirement: Optional[str] = None
    budget_amount: Optional[float] = Field(default=None, ge=0)
    budget_text: Optional[str] = None
    interest_level: InterestLevel = "unknown"
    preferred_callback_time: Optional[str] = None
    preferred_language: LanguageCode = "en"


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, min_length=5, max_length=32)
    email: Optional[str] = None
    company: Optional[str] = None
    requirement: Optional[str] = None
    budget_amount: Optional[float] = Field(default=None, ge=0)
    budget_text: Optional[str] = None
    interest_level: Optional[InterestLevel] = None
    preferred_callback_time: Optional[str] = None
    preferred_language: Optional[LanguageCode] = None
    qualification_status: Optional[QualificationStatus] = None
    follow_up_recommendation: Optional[str] = None


class CustomerOut(BaseModel):
    customer_id: str
    name: str
    phone: str
    email: Optional[str] = None
    company: Optional[str] = None
    requirement: Optional[str] = None
    previous_requirements: List[RequirementChangeRecord] = Field(default_factory=list)
    budget_amount: Optional[float] = None
    budget_text: Optional[str] = None
    currency: str = "INR"
    interest_level: InterestLevel = "unknown"
    preferred_callback_time: Optional[str] = None
    preferred_language: LanguageCode = "en"
    qualification_status: QualificationStatus = "pending"
    qualification_score: int = 0
    qualification_reason: Optional[str] = None
    follow_up_recommendation: Optional[str] = None
    contradictions_log: List[ContradictionRecord] = Field(default_factory=list)
    total_interactions: int = 0
    last_interaction_summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    is_demo_seed: bool = False


class ConversationTurn(BaseModel):
    turn_id: str
    speaker: Literal["customer", "agent", "system"]
    text: str
    language: LanguageCode = "en"
    intent: Optional[str] = None
    interrupted_ai: bool = False
    is_unrelated_question: bool = False
    requirement_changed: bool = False
    contradiction_detected: bool = False
    timestamp: datetime = Field(default_factory=utc_now)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class ContextMemory(BaseModel):
    known_name: Optional[str] = None
    known_requirement: Optional[str] = None
    previous_requirements: List[str] = Field(default_factory=list)
    known_budget_amount: Optional[float] = None
    known_budget_text: Optional[str] = None
    known_interest_level: InterestLevel = "unknown"
    known_callback_time: Optional[str] = None
    pending_clarification: Optional[str] = None
    contradiction_field: Optional[str] = None
    contradiction_old_value: Optional[str] = None
    contradiction_new_value: Optional[str] = None
    last_agent_question: Optional[str] = None
    returning_customer: bool = False
    prior_summary: Optional[str] = None


class StartVoiceCallRequest(BaseModel):
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    direction: CallDirection = "inbound"
    language: LanguageCode = "en"
    initial_context: Optional[str] = None


class VoiceTurnRequest(BaseModel):
    call_id: str
    utterance: str = ""
    language: Optional[LanguageCode] = None
    interrupted_ai: bool = False
    speech_recognition_error: Optional[str] = None
    simulate_ai_failure: bool = False


class SilenceEventRequest(BaseModel):
    call_id: str
    silence_seconds: int = 10


class EndVoiceCallRequest(BaseModel):
    call_id: str
    status: Optional[CallStatus] = None
    failure_reason: Optional[str] = None
    duration_seconds: Optional[int] = None


class QualificationRules(BaseModel):
    rule_id: str = "default_rules"
    min_budget_qualified: float = Field(default=25000, ge=0)
    high_budget_threshold: float = Field(default=100000, ge=0)
    currency: str = "INR"
    required_interest_levels: List[InterestLevel] = Field(default_factory=lambda: ["high", "medium"])
    require_name: bool = True
    require_requirement: bool = True
    require_callback_for_followup: bool = True
    disqualifying_intents: List[str] = Field(default_factory=lambda: ["not_interested"])
    auto_schedule_followup: bool = True
    updated_at: datetime = Field(default_factory=utc_now)


class WhatsAppEnquiryCreate(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=120)
    customer_phone: str = Field(..., min_length=5, max_length=32)
    message: str = Field(..., min_length=1, max_length=2000)
    language: Optional[LanguageCode] = None


class WhatsAppReplyRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    sender: Literal["customer", "agent"] = "customer"
    language: Optional[LanguageCode] = None


class WhatsAppFollowUpUpdate(BaseModel):
    follow_up_at: Optional[str] = None
    follow_up_notes: Optional[str] = None
    workflow_stage: Optional[str] = None


class SystemSettingsUpdate(BaseModel):
    gemini_model: Optional[str] = None
    simulate_ai_failure: Optional[bool] = None
    default_language: Optional[LanguageCode] = None
    silence_timeout_seconds: Optional[int] = Field(default=None, ge=3, le=60)
    max_silence_retries: Optional[int] = Field(default=None, ge=1, le=5)
    tts_rate: Optional[float] = Field(default=None, ge=0.5, le=2.0)
