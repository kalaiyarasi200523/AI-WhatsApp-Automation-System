from typing import Any, Dict, Tuple
from app.models.schemas import ContextMemory, QualificationRules, QualificationStatus


def evaluate_lead_qualification(
    memory: ContextMemory,
    rules: QualificationRules,
    latest_intent: str = "",
) -> Tuple[QualificationStatus, int, str, str]:
    """
    Evaluate lead qualification against configurable MongoDB rules.
    Returns (status, score_0_to_100, reason, follow_up_recommendation).
    """
    score = 0
    reasons = []

    # 1. Explicit disqualification intent
    if latest_intent in rules.disqualifying_intents or memory.known_interest_level == "none":
        return (
            "unqualified",
            5,
            "Customer explicitly declined interest (disqualifying intent).",
            "Do not call back aggressively; mark as opted-out / cold nurture.",
        )

    # 2. Unresolved contradiction pauses final qualification
    if memory.pending_clarification:
        return (
            "follow_up_needed",
            45,
            f"Pending clarification on {memory.contradiction_field or 'customer details'}.",
            "Resolve contradiction in next turn or follow-up message.",
        )

    # 3. Score completeness
    if memory.known_name:
        score += 15
    elif rules.require_name:
        reasons.append("customer name missing")

    if memory.known_requirement:
        score += 20
    elif rules.require_requirement:
        reasons.append("business requirement missing")

    # 4. Budget evaluation
    budget = memory.known_budget_amount
    if budget is not None:
        if budget >= rules.high_budget_threshold:
            score += 40
            reasons.append(f"high enterprise budget (₹{int(budget):,} >= ₹{int(rules.high_budget_threshold):,})")
        elif budget >= rules.min_budget_qualified:
            score += 30
            reasons.append(f"budget ₹{int(budget):,} meets minimum ₹{int(rules.min_budget_qualified):,}")
        else:
            score += 5
            return (
                "unqualified",
                min(score + (15 if memory.known_interest_level in rules.required_interest_levels else 0), 48),
                f"Budget ₹{int(budget):,} is below minimum qualified threshold of ₹{int(rules.min_budget_qualified):,}.",
                "Offer self-serve starter plan or revisit when budget increases.",
            )
    else:
        reasons.append("budget not disclosed yet")

    # 5. Interest evaluation
    if memory.known_interest_level == "high":
        score += 20
    elif memory.known_interest_level == "medium":
        score += 12
    elif memory.known_interest_level == "low":
        score += 3
        reasons.append("low buyer urgency")

    # 6. Callback time
    if memory.known_callback_time:
        score += 5

    score = max(0, min(100, score))

    # Determine final status
    has_req_fields = (not rules.require_name or bool(memory.known_name)) and (
        not rules.require_requirement or bool(memory.known_requirement)
    )

    if budget is not None and budget >= rules.min_budget_qualified and has_req_fields:
        if memory.known_interest_level in rules.required_interest_levels or budget >= rules.high_budget_threshold:
            rec = (
                f"Priority enterprise demo & proposal call at {memory.known_callback_time or 'earliest slot'}."
                if budget >= rules.high_budget_threshold
                else f"Schedule product walkthrough at {memory.known_callback_time or 'preferred callback time'}."
            )
            return "qualified", max(score, 75), f"Lead qualified: {'; '.join(reasons) or 'All rules satisfied'}.", rec

    if memory.known_callback_time:
        return (
            "follow_up_needed",
            score,
            f"Callback requested ({memory.known_callback_time}); missing info: {', '.join(reasons) or 'confirmation'}.",
            f"Call back at {memory.known_callback_time} to capture budget and finalize scope.",
        )

    return (
        "pending",
        score,
        f"Incomplete qualification details: {', '.join(reasons) or 'awaiting budget/interest'}.",
        "Send WhatsApp follow-up message to collect missing budget and timeline.",
    )


def rules_from_doc(doc: Dict[str, Any]) -> QualificationRules:
    clean = {k: v for k, v in doc.items() if k != "_id"}
    return QualificationRules(**clean)
