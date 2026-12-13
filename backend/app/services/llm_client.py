import asyncio
from typing import Dict, List, Optional, Tuple
from app.config import settings
from app.models.schemas import ContextMemory, LanguageCode, QualificationStatus
from app.services.extraction_service import ExtractionResult


class AIResponseError(Exception):
    """Raised when the LLM fails to produce a valid response."""


def _lang_name(lang: LanguageCode) -> str:
    return {"en": "English", "hi": "Hindi (natural conversational Hinglish/Hindi)", "ta": "Tamil (natural conversational Tamil/Tanglish)", "en-hi": "Hinglish"}.get(lang, "English")


def _build_contextual_fallback_reply(
    utterance: str,
    language: LanguageCode,
    memory: ContextMemory,
    extraction: ExtractionResult,
    qual_status: QualificationStatus,
    interrupted_ai: bool,
    language_switched: bool,
) -> str:
    """
    Generate natural, dynamic, context-aware responses grounded in conversation memory,
    detected changes, contradictions, unrelated questions, and missing lead fields.
    """
    lang = "hi" if language == "en-hi" else language
    parts: List[str] = []

    if interrupted_ai:
        ack = {
            "en": "Sure, go ahead — I paused to listen.",
            "hi": "Bilkul, boliye — main sun raha hoon.",
            "ta": "Kandippa sollungal — naan ketkiren.",
        }
        parts.append(ack.get(lang, ack["en"]))

    if language_switched:
        sw = {
            "en": "Sure, switching to English!",
            "hi": "Bilkul, ab hum Hindi mein baat kar sakte hain!",
            "ta": "Kandippa, ippo naam Tamil-il pesalam!",
        }
        parts.append(sw.get(lang, sw["en"]))

    # Handle unrelated question gracefully without losing business thread
    if extraction.is_unrelated_question:
        topic = extraction.unrelated_topic or "that"
        unrel = {
            "en": f"Haha, good question about {topic}! I don't have live sports or trivia feeds handy here, though I'm happy to help with your business automation.",
            "hi": f"{topic} ke baare mein achha sawaal hai! Mere paas live trivia data nahi hai, par main aapke WhatsApp automation setup mein zaroor madad kar sakta hoon.",
            "ta": f"{topic} patri nalla kelvi! Ennidam live trivia thagaval illai, aanal ungal business automation-kku udhava mudiyum.",
        }
        parts.append(unrel.get(lang, unrel["en"]))

    # Handle not interested politely
    if extraction.intent == "not_interested":
        ni = {
            "en": "Totally understood — thank you for your time! Feel free to reach out on WhatsApp if your needs change later.",
            "hi": "Bilkul samajh gaya — aapke samay ke liye dhanyawad! Agar future mein zaroorat ho toh WhatsApp par message kar sakte hain.",
            "ta": "Purigiradhu — ungal nerathirkku nandri! Edhirkaalathil thevai irundhaal WhatsApp-il thodarbu kollungal.",
        }
        return ni.get(lang, ni["en"])

    # Handle contradiction detection
    if extraction.contradiction_detected:
        c_msg = {
            "en": (
                f"Just to make sure I record this accurately: earlier you mentioned {extraction.contradiction_old} "
                f"for your {extraction.contradiction_field}, and now you mentioned {extraction.contradiction_new}. "
                f"Which one should I confirm for your proposal?"
            ),
            "hi": (
                f"Ek chhota sa clarification chahiye: pehle aapne {extraction.contradiction_old} bataya tha "
                f"aur ab {extraction.contradiction_new} kaha hai. Proposal ke liye kaunsa final confirm karun?"
            ),
            "ta": (
                f"Oru chinna clarification: munbu {extraction.contradiction_old} endru sonneergal, "
                f"ippo {extraction.contradiction_new} solgireergal. Edhai final-aga confirm seiyattum?"
            ),
        }
        parts.append(c_msg.get(lang, c_msg["en"]))
        return " ".join(parts)

    # Handle mid-call requirement change
    if extraction.requirement_changed:
        old_r = extraction.old_requirement or "your earlier request"
        new_r = memory.known_requirement or "the updated scope"
        rc_msg = {
            "en": (
                f"Got it — I've noted the change from '{old_r}' to '{new_r}'. "
                f"Just to clarify, should I replace the earlier requirement completely with {new_r}?"
            ),
            "hi": (
                f"Samajh gaya — maine aapki requirement ko '{old_r}' se badalkar '{new_r}' update kar diya hai. "
                f"Confirm karein kya main purani requirement ko replace kar doon?"
            ),
            "ta": (
                f"Purindhadhu — '{old_r}'-ilirundhu '{new_r}'-kku maatrivitten. "
                f"Pazhaiya requirement-ai muzhuvadhumaga replace seiyalama?"
            ),
        }
        parts.append(rc_msg.get(lang, rc_msg["en"]))
        if memory.known_budget_amount is None:
            parts.append({"en": "Also, what budget have you allocated for this?", "hi": "Saath hi iske liye aapka budget kitna rahega?", "ta": "Idharkana ungal budget evvalavu?"}.get(lang))
        return " ".join(parts)

    # Normal contextual progression based on missing slots
    name_prefix = f"{memory.known_name}, " if memory.known_name else ""
    missing: List[str] = []
    if not memory.known_requirement:
        missing.append("requirement")
    if memory.known_budget_amount is None:
        missing.append("budget")
    if not memory.known_callback_time:
        missing.append("callback")

    if extraction.contradiction_resolved:
        conf = {
            "en": f"Thanks for confirming{', ' + memory.known_name if memory.known_name else ''}! I've updated your record with {memory.known_budget_text or memory.known_requirement}.",
            "hi": f"Confirm karne ke liye shukriya! Maine aapka record update kar diya hai.",
            "ta": f"Confirm seidhadharkku nandri! Ungal record-ai update seidhuvitten.",
        }
        parts.append(conf.get(lang, conf["en"]))

    if not missing:
        if qual_status == "qualified":
            done_msg = {
                "en": (
                    f"Thank you, {name_prefix}everything looks great! Your {memory.known_requirement} enquiry "
                    f"with a {memory.known_budget_text} budget is qualified. We've scheduled your callback for {memory.known_callback_time}."
                ),
                "hi": (
                    f"Dhanyawad {name_prefix}aapki jaankari complete ho gayi hai! {memory.known_requirement} "
                    f"aur {memory.known_budget_text} budget ke saath aapki lead qualify ho gayi hai. Callback {memory.known_callback_time} par scheduled hai."
                ),
                "ta": (
                    f"Nandri {name_prefix}ungal thagavalgal muzhumaiyaga ullana! {memory.known_requirement} "
                    f"matrum {memory.known_budget_text} budget-udan ungal lead qualify aagivittadhu. Callback {memory.known_callback_time}-kku schedule seiyappattulladhu."
                ),
            }
        else:
            done_msg = {
                "en": (
                    f"Thanks {name_prefix}I've recorded your {memory.known_requirement} requirement "
                    f"({memory.known_budget_text or 'budget noted'}) and callback preference ({memory.known_callback_time}). "
                    f"Our team will follow up with the best matching plan."
                ),
                "hi": (
                    f"Shukriya {name_prefix}maine aapki requirement aur {memory.known_callback_time} ka callback note kar liya hai. "
                    f"Hamari team aapko best option share karegi."
                ),
                "ta": (
                    f"Nandri {name_prefix}ungal thevai matrum {memory.known_callback_time} callback nerathai kurithukonden. "
                    f"Engal team ungalukku thagundha thittathai pagirum."
                ),
            }
        parts.append(done_msg.get(lang, done_msg["en"]))
        return " ".join(parts)

    # Ask specifically for the next missing piece(s)
    if "requirement" in missing:
        ask_req = {
            "en": f"Could you share what workflow or business process you'd like to automate with WhatsApp or voice AI?",
            "hi": f"Kya aap bata sakte hain ki aap apne business mein WhatsApp ya voice AI se kya automate karna chahte hain?",
            "ta": f"Ungal business-il WhatsApp alladhu voice AI moolam edhai automate seiya virumbugireergal?",
        }
        parts.append(ask_req.get(lang, ask_req["en"]))
    elif "budget" in missing:
        req_ref = f" for {memory.known_requirement}" if memory.known_requirement else ""
        ask_budget = {
            "en": f"Great{', ' + memory.known_name if memory.known_name else ''}! Setting up automation{req_ref} is right up our alley. What approximate budget do you have in mind, and when would you prefer a callback?",
            "hi": f"Bahut badhiya! {memory.known_requirement or 'Automation'} ke liye aapka approximate budget kya hai aur callback ke liye kaunsa time sahi rahega?",
            "ta": f"Arumai! {memory.known_requirement or 'Automation'}-kku ungal budget evvalavu matrum eppozhudhu callback seiyalam?",
        }
        parts.append(ask_budget.get(lang, ask_budget["en"]))
    elif "callback" in missing:
        ask_cb = {
            "en": f"Thanks {name_prefix}I've noted your {memory.known_requirement} requirement and {memory.known_budget_text} budget. What is your preferred callback date and time?",
            "hi": f"Dhanyawad {name_prefix}maine aapki requirement aur {memory.known_budget_text} budget note kar liya hai. Callback ke liye kaunsa din aur samay sahi rahega?",
            "ta": f"Nandri {name_prefix}ungal {memory.known_budget_text} budget-ai kurithukonden. Ungalukku callback seiya ugandha neram edhu?",
        }
        parts.append(ask_cb.get(lang, ask_cb["en"]))

    return " ".join(parts)


async def generate_agent_reply(
    utterance: str,
    language: LanguageCode,
    memory: ContextMemory,
    extraction: ExtractionResult,
    qual_status: QualificationStatus,
    history: List[Dict[str, str]],
    model_name: Optional[str] = None,
    simulate_ai_failure: bool = False,
    interrupted_ai: bool = False,
    language_switched: bool = False,
) -> Tuple[str, str]:
    """
    Generate contextual AI reply using Gemini API when configured, or contextual fallback engine.
    Returns (reply_text, engine_mode). Raises AIResponseError on simulated or live LLM failure.
    """
    if simulate_ai_failure:
        raise AIResponseError("Simulated AI response failure: upstream LLM service returned 503 Service Unavailable.")

    if settings.gemini_configured:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            chosen_model = model_name or settings.gemini_model

            recent_history = "\n".join(
                f"{m['speaker'].upper()}: {m['text']}" for m in history[-8:]
            )
            system_instruction = (
                "You are an intelligent, natural business voice & WhatsApp AI agent for 'AI-Powered WhatsApp Automation System'. "
                f"Respond strictly in {_lang_name(language)}. Keep responses concise (2-3 sentences max) for spoken voice calls. "
                "Never recite robotic scripts. Remember context across turns. "
                "If requirement_changed is True, acknowledge the pivot and ask a brief clarification. "
                "If contradiction_detected is True, politely highlight old vs new value and ask to confirm. "
                "If is_unrelated_question is True, answer briefly and steer back to qualifying requirement, budget, and callback time."
            )
            prompt = (
                f"Known Customer Memory:\n"
                f"- Name: {memory.known_name}\n"
                f"- Requirement: {memory.known_requirement} (Previous: {memory.previous_requirements})\n"
                f"- Budget: {memory.known_budget_text}\n"
                f"- Interest: {memory.known_interest_level}\n"
                f"- Callback: {memory.known_callback_time}\n"
                f"- Qualification Status: {qual_status}\n"
                f"Turn Analysis Flags: interrupted_ai={interrupted_ai}, language_switched={language_switched}, "
                f"requirement_changed={extraction.requirement_changed}, contradiction={extraction.contradiction_detected} "
                f"({extraction.contradiction_old} vs {extraction.contradiction_new}), unrelated={extraction.is_unrelated_question}.\n\n"
                f"Recent Conversation:\n{recent_history}\n"
                f"CUSTOMER JUST SAID: {utterance}\n\n"
                f"Reply naturally in {_lang_name(language)}:"
            )

            def _call_gemini() -> str:
                resp = client.models.generate_content(
                    model=chosen_model,
                    contents=f"{system_instruction}\n\n{prompt}",
                )
                text = getattr(resp, "text", None)
                if not text or not text.strip():
                    raise AIResponseError("Gemini returned an empty response.")
                return text.strip()

            reply = await asyncio.to_thread(_call_gemini)
            return reply, f"gemini_live:{chosen_model}"
        except AIResponseError:
            raise
        except Exception as exc:
            raise AIResponseError(f"Gemini API failure: {exc}") from exc

    # Contextual deterministic dialogue engine (when Gemini API key is not configured)
    reply = _build_contextual_fallback_reply(
        utterance=utterance,
        language=language,
        memory=memory,
        extraction=extraction,
        qual_status=qual_status,
        interrupted_ai=interrupted_ai,
        language_switched=language_switched,
    )
    return reply, "contextual_engine_fallback"
