from app.models.schemas import ContextMemory, QualificationRules
from app.services.extraction_service import analyze_utterance
from app.services.language_service import detect_language
from app.services.qualification_service import evaluate_lead_qualification


def test_language_detection_switches_to_hindi_and_tamil():
    lang_hi, switched_hi = detect_language("Kya aap Hindi mein baat kar sakte hain? Mujhe chatbot chahiye.", "en")
    assert lang_hi == "hi"
    assert switched_hi is True

    lang_ta, switched_ta = detect_language("Tamil la pesunga, engaluku chatbot venum.", "en")
    assert lang_ta == "ta"
    assert switched_ta is True


def test_requirement_change_detection():
    mem = ContextMemory(known_name="Sneha", known_requirement="Dental clinic bookings")
    res = analyze_utterance("Actually forget the dental clinic, we need ecommerce order alerts instead.", mem)
    assert res.requirement_changed is True
    assert res.old_requirement == "Dental clinic bookings"
    assert res.requirement is not None
    assert "ecommerce" in res.requirement.lower()


def test_contradiction_detection_and_confirmation():
    mem = ContextMemory(known_budget_amount=15000.0, known_budget_text="₹15,000")
    res = analyze_utterance("Wait, our budget is 180000 rupees for the full rollout.", mem)
    assert res.contradiction_detected is True
    assert res.contradiction_field == "budget"

    mem.contradiction_field = "budget"
    mem.pending_clarification = "Confirm budget"
    res_confirm = analyze_utterance("Confirming 180000 rupees is final.", mem)
    assert res_confirm.contradiction_resolved is True
    assert res_confirm.budget_amount == 180000.0


def test_unrelated_question_detection():
    mem = ContextMemory(known_name="Divya")
    res = analyze_utterance("By the way, who won the cricket match yesterday?", mem)
    assert res.is_unrelated_question is True
    assert res.intent == "unrelated_question"


def test_qualification_rules_evaluation():
    rules = QualificationRules(min_budget_qualified=25000, high_budget_threshold=100000)
    high_mem = ContextMemory(
        known_name="Vikram",
        known_requirement="WhatsApp CRM Automation",
        known_budget_amount=150000.0,
        known_budget_text="₹1,50,000",
        known_interest_level="high",
        known_callback_time="Tomorrow 4 PM",
    )
    status, score, _, _ = evaluate_lead_qualification(high_mem, rules)
    assert status == "qualified"
    assert score >= 85

    low_mem = ContextMemory(
        known_name="Ritu",
        known_requirement="Boutique bot",
        known_budget_amount=4000.0,
        known_budget_text="₹4,000",
        known_interest_level="medium",
    )
    low_status, _, _, _ = evaluate_lead_qualification(low_mem, rules)
    assert low_status == "unqualified"
