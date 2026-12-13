import re
from dataclasses import dataclass, field
from typing import List, Optional, Tuple
from app.models.schemas import ContextMemory, InterestLevel


@dataclass
class ExtractionResult:
    name: Optional[str] = None
    company: Optional[str] = None
    requirement: Optional[str] = None
    requirement_changed: bool = False
    old_requirement: Optional[str] = None
    budget_amount: Optional[float] = None
    budget_text: Optional[str] = None
    interest_level: Optional[InterestLevel] = None
    callback_time: Optional[str] = None
    intent: str = "general_enquiry"
    is_unrelated_question: bool = False
    unrelated_topic: Optional[str] = None
    contradiction_detected: bool = False
    contradiction_field: Optional[str] = None
    contradiction_old: Optional[str] = None
    contradiction_new: Optional[str] = None
    contradiction_resolved: bool = False
    notes: List[str] = field(default_factory=list)


UNRELATED_MARKERS = (
    "weather", "cricket", "football", "match", "score", "movie", "capital of",
    "president", "prime minister", "recipe", "cook", "joke", "sing a song",
    "bitcoin price", "stock market", "mausam", "match kaun",
)

REQUIREMENT_CHANGE_MARKERS = (
    "actually", "forget", "change that", "instead", "replace", "rather than",
    "switch to", "pivot", "on second thought", "don't need that", "never mind",
    "badal", "nahi mujhe", "iski jagah",
)

NOT_INTERESTED_MARKERS = (
    "not interested", "no thanks", "no thank you", "don't call", "do not call",
    "already have", "stop calling", "nahi chahiye", "interest nahi", "vendam",
)

HIGH_INTEREST_MARKERS = (
    "very interested", "definitely", "urgently", "asap", "this week", "this month",
    "ready to start", "want a demo", "schedule a demo", "book a demo", "keen",
    "approved budget", "finalize", "jaldi", "zaroor",
)

MEDIUM_INTEREST_MARKERS = (
    "maybe", "exploring", "checking", "looking into", "basic plan", "interested",
    "send info", "considering", "soch rahe",
)

CONFIRMATION_MARKERS = (
    "confirm", "confirming", "final", "yes", "correct", "lock", "go with",
    "replace", "haan", "bilkul", "aamam", "seri",
)

DOMAIN_REQUIREMENT_PATTERNS = [
    (r"(whatsapp\s+(?:crm\s+)?(?:automation|bot|chatbot|assistant|alerts?|integration|lead qualification))", None),
    (r"(ai\s+voice\s+(?:agent|assistant|bot|support|calls?))", None),
    (r"(e-?commerce\s+order\s+(?:tracking|alerts?|automation|updates?))", None),
    (r"(dental\s+clinic\s+(?:bookings?|appointments?|bot))", None),
    (r"(real\s+estate\s+(?:crm|automation|leads?|bot))", None),
    (r"(coaching\s+institute\s+(?:ke\s+liye\s+)?(?:chatbot|bot|automation))", None),
    (r"(appointment\s+(?:booking|scheduling)\s+(?:bot|automation)?)", None),
    (r"(lead\s+qualification\s+(?:system|bot|agent|automation)?)", None),
    (r"(shipment\s+alerts?(?:\s+and\s+voice\s+support)?)", None),
    (r"(messaging\s+tool)", None),
]


def _extract_name_and_company(text: str) -> Tuple[Optional[str], Optional[str]]:
    name = None
    company = None
    name_patterns = [
        r"(?i:my name is|i am|i'm|this is|myself)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)",
        r"(?i:mera naam|main)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(?i:hai|bol)",
    ]
    for pat in name_patterns:
        match = re.search(pat, text)
        if match:
            candidate = match.group(1).strip()
            if candidate.lower() not in {"checking", "calling", "looking", "very", "not", "busy", "me", "interested", "here"}:
                name = candidate
                break

    comp_match = re.search(r"\bfrom\s+([A-Z][A-Za-z0-9&\s]{2,35}?)(?:\.|,|\s+(?:we|and|looking|our|need)\b|$)", text)
    if comp_match:
        company = comp_match.group(1).strip(" .,")
    return name, company


def _extract_budget(text: str) -> Tuple[Optional[float], Optional[str]]:
    lower = text.lower()
    patterns = [
        r"(?:rs\.?|inr|₹|\$)?\s*(\d+(?:[.,]\d+)?)\s*(crore|cr|lakh|lakhs|lac|k|thousand)\b",
        r"(?:budget\s+(?:is|of|around|at|only)?\s*|spend\s+(?:up\s+to\s+)?|around\s+|only\s+)(?:rs\.?|inr|₹|\$)?\s*(\d[\d,]*)(?:\s*(?:rupees|rupaye|rs|inr|dollars|\$))?",
        r"(?:rs\.?|inr|₹)\s*(\d[\d,]*)",
        r"(\d[\d,]{3,})\s*(?:rupees|rupaye|rs|inr)",
    ]
    for pat in patterns:
        match = re.search(pat, lower)
        if match:
            raw_num = match.group(1).replace(",", "")
            try:
                val = float(raw_num)
            except ValueError:
                continue
            unit = match.group(2) if match.lastindex and match.lastindex >= 2 else None
            if unit in {"k", "thousand"}:
                val *= 1000
            elif unit in {"lakh", "lakhs", "lac"}:
                val *= 100000
            elif unit in {"crore", "cr"}:
                val *= 10000000
            formatted = f"₹{int(val):,}" if val.is_integer() else f"₹{val:,.0f}"
            return val, formatted
    return None, None


def _extract_requirement(text: str) -> Optional[str]:
    lower = text.lower()
    # Explicit "need/want X for Y" or "instead X"
    clause_patterns = [
        r"(?:need|want|looking for|chahiye|require)\s+(?:an?\s+|some\s+kind\s+of\s+)?([a-zA-Z0-9\s\-&/]{4,75}?)(?:\.|,|instead|budget|rupees|rupaye|and\s+we|and\s+call|$)",
        r"(?:for\s+(?:my|our)\s+)([a-zA-Z0-9\s\-&]{4,50}?)(?:\.|,|instead|budget|$)",
    ]
    for pat, _ in DOMAIN_REQUIREMENT_PATTERNS:
        m = re.search(pat, lower)
        if m:
            snippet = m.group(1).strip(" .,").title()
            # Append "for <domain>" if present
            for_m = re.search(r"for\s+(?:my|our)\s+([a-zA-Z0-9\s\-&]{3,40}?)(?:\.|,|instead|$)", lower)
            if for_m and for_m.group(1).strip() not in snippet.lower():
                return f"{snippet} for {for_m.group(1).strip()}"
            return snippet

    for pat in clause_patterns:
        m = re.search(pat, lower)
        if m:
            candidate = m.group(1).strip(" .,")
            if len(candidate) >= 4 and not any(w in candidate for w in ["pricing", "hindi", "tamil", "english", "right now"]):
                return candidate[0].upper() + candidate[1:]
    return None


def _extract_callback(text: str) -> Optional[str]:
    lower = text.lower()
    patterns = [
        r"(?:call(?:back)?(?:\s+me)?|schedule(?:\s+a\s+[^,]+?)?|demo)\s+(?:on\s+|at\s+|for\s+)?((?:today|tomorrow|kal|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+week)[^.!?\n]{0,35})",
        r"\b((?:today|tomorrow|kal|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:(?:morning|afternoon|evening|subah|shaam|at)\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)?)\b",
        r"\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)(?:\s+(?:today|tomorrow))?)",
    ]
    for pat in patterns:
        m = re.search(pat, lower)
        if m:
            cb = m.group(1).strip(" .,")
            return cb[0].upper() + cb[1:]
    return None


def analyze_utterance(text: str, memory: ContextMemory, language_switched: bool = False) -> ExtractionResult:
    """Extract entities, detect requirement pivots, contradictions, and unrelated questions."""
    res = ExtractionResult()
    lower = text.lower().strip()

    # 1. Check unrelated question
    if any(marker in lower for marker in UNRELATED_MARKERS):
        res.is_unrelated_question = True
        res.intent = "unrelated_question"
        for marker in UNRELATED_MARKERS:
            if marker in lower:
                res.unrelated_topic = marker
                break
        res.notes.append(f"Detected off-topic question ({res.unrelated_topic})")

    # 2. Check not interested
    if any(marker in lower for marker in NOT_INTERESTED_MARKERS):
        res.interest_level = "none"
        res.intent = "not_interested"
        res.notes.append("Customer declined / not interested")
        if memory.known_interest_level == "high":
            res.contradiction_detected = True
            res.contradiction_field = "interest_level"
            res.contradiction_old = "high"
            res.contradiction_new = "none"
        return res

    # 3. Name & company
    name, company = _extract_name_and_company(text)
    if name:
        res.name = name
    if company:
        res.company = company

    # 4. Budget & Contradiction Detection
    budget_val, budget_txt = _extract_budget(text)
    is_confirming = any(m in lower for m in CONFIRMATION_MARKERS)
    if budget_val is not None:
        res.budget_amount = budget_val
        res.budget_text = budget_txt
        if memory.known_budget_amount is not None:
            prev = memory.known_budget_amount
            ratio_diff = abs(budget_val - prev) / max(prev, 1.0)
            if ratio_diff > 0.35 and not (is_confirming and memory.contradiction_field == "budget"):
                res.contradiction_detected = True
                res.contradiction_field = "budget"
                res.contradiction_old = memory.known_budget_text or f"₹{int(prev):,}"
                res.contradiction_new = budget_txt
                res.notes.append(f"Budget contradiction detected: {res.contradiction_old} vs {res.contradiction_new}")
            elif memory.contradiction_field == "budget" and is_confirming:
                res.contradiction_resolved = True
                res.intent = "contradiction_clarified"
                res.notes.append(f"Confirmed final budget: {budget_txt}")

    # 5. Requirement & Mid-Call Change Detection
    req = _extract_requirement(text)
    has_change_cue = any(marker in lower for marker in REQUIREMENT_CHANGE_MARKERS)
    if req:
        res.requirement = req
        if memory.known_requirement and req.lower() != memory.known_requirement.lower():
            if has_change_cue or (not is_confirming and req.lower() not in memory.known_requirement.lower()):
                res.requirement_changed = True
                res.old_requirement = memory.known_requirement
                res.intent = "requirement_change"
                res.notes.append(f"Requirement pivoted from '{memory.known_requirement}' to '{req}'")
    elif has_change_cue and memory.known_requirement:
        res.requirement_changed = True
        res.old_requirement = memory.known_requirement
        res.intent = "requirement_change"

    # 6. Interest level
    if any(m in lower for m in HIGH_INTEREST_MARKERS):
        res.interest_level = "high"
    elif any(m in lower for m in MEDIUM_INTEREST_MARKERS):
        res.interest_level = "medium"
    elif "not sure" in lower or "don't know" in lower or "uncertain" in lower:
        res.interest_level = "low"

    # 7. Callback time
    cb = _extract_callback(text)
    if cb:
        res.callback_time = cb

    # Infer engaged (medium) interest when customer supplies concrete budget or callback without declining
    if (
        res.interest_level is None
        and memory.known_interest_level == "unknown"
        and (res.budget_amount is not None or res.callback_time is not None)
        and "not sure" not in lower
        and "later" not in lower
    ):
        res.interest_level = "medium"

    # 8. Final intent classification
    if res.intent == "general_enquiry":
        if res.contradiction_detected:
            res.intent = "contradiction_detected"
        elif language_switched:
            res.intent = "language_switch"
        elif res.callback_time and not res.budget_amount and not res.requirement:
            res.intent = "callback_request"
        elif res.budget_amount is not None:
            res.intent = "budget_disclosure"
        elif res.requirement:
            res.intent = "product_enquiry"
        elif "price" in lower or "pricing" in lower or "cost" in lower:
            res.intent = "pricing_enquiry"
        elif is_confirming and memory.pending_clarification:
            res.contradiction_resolved = True
            res.intent = "confirmation"
        elif "not sure" in lower or "later" in lower:
            res.intent = "incomplete_info"

    return res
