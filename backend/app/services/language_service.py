import re
from typing import Dict, Optional, Tuple
from app.models.schemas import LanguageCode

HINDI_KEYWORDS = {
    "hindi", "namaste", "haan", "nahi", "nahin", "kya", "aap", "mujhe", "mera",
    "meri", "humara", "rupaye", "rupaya", "chahiye", "baat", "kar", "sakte",
    "hain", "hai", "kal", "aaj", "subah", "shaam", "baje", "karein", "karo",
    "samajh", "kitna", "paisa", "paise", "ke liye", "mein", "batao", "theek",
    "bilkul", "dhanyawad", "shukriya",
}

TAMIL_KEYWORDS = {
    "tamil", "vanakkam", "pesunga", "pesalam", "iruku", "irukku", "vendam",
    "venum", "eppadi", "evvalavu", "naan", "engaluku", "engalukku", "nandri",
    "seri", "aamam", "illai", "nalai", "innaiku", "kandippa", "sollunga",
}

ENGLISH_SWITCH_PHRASES = (
    "in english", "switch to english", "english please", "speak english",
    "talk in english", "back to english",
)
HINDI_SWITCH_PHRASES = (
    "in hindi", "hindi mein", "hindi me", "speak hindi", "switch to hindi",
    "hindi please", "talk in hindi", "hindi bol",
)
TAMIL_SWITCH_PHRASES = (
    "in tamil", "tamil la", "tamil il", "speak tamil", "switch to tamil",
    "tamil please", "tamil pesunga",
)


def detect_language(text: str, current_language: LanguageCode = "en") -> Tuple[LanguageCode, bool]:
    """Detect language (en, hi, ta) from Unicode scripts, explicit switch phrases, or Romanized cues."""
    if not text or not text.strip():
        return current_language, False

    lower = text.lower()

    # 1. Explicit language switch request
    if any(p in lower for p in ENGLISH_SWITCH_PHRASES):
        return "en", current_language != "en"
    if any(p in lower for p in HINDI_SWITCH_PHRASES):
        return "hi", current_language != "hi"
    if any(p in lower for p in TAMIL_SWITCH_PHRASES):
        return "ta", current_language != "ta"

    # 2. Native Unicode script check
    if re.search(r"[\u0900-\u097F]", text):
        return "hi", current_language != "hi"
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "ta", current_language != "ta"

    # 3. Romanized Hindi / Tamil cues
    tokens = set(re.findall(r"[a-zA-Z]+", lower))
    hi_hits = len(tokens & HINDI_KEYWORDS)
    ta_hits = len(tokens & TAMIL_KEYWORDS)

    if hi_hits >= 2 or ("hindi" in tokens and hi_hits >= 1):
        return "hi", current_language != "hi"
    if ta_hits >= 2 or ("tamil" in tokens and ta_hits >= 1):
        return "ta", current_language != "ta"

    return current_language, False


GREETINGS: Dict[str, str] = {
    "en": "Hello{name_part}! Welcome to the AI-Powered WhatsApp Automation System. How can I help automate your business conversations today?",
    "hi": "Namaste{name_part}! AI-Powered WhatsApp Automation System mein aapka swagat hai. Aaj main aapke business ke liye kaise madad kar sakta hoon?",
    "ta": "Vanakkam{name_part}! AI-Powered WhatsApp Automation System-kku varaverkirom. Ungal business automation-kku naan eppadi udhava mudiyum?",
}

RETURNING_GREETINGS: Dict[str, str] = {
    "en": "Welcome back, {name}! Last time we discussed {req}. Would you like to continue from there or update your requirements?",
    "hi": "Wapas aane par swagat hai, {name} ji! Pichli baar humne {req} par baat ki thi. Kya aap wahin se aage badhna chahenge ya koi badlav hai?",
    "ta": "Meendum varaverkirom, {name}! Kadantha murai naam {req} patri pesinom. Adhai thodaralama alladhu maatram ulladha?",
}

SILENCE_RETRIES: Dict[str, str] = {
    "en": "Hello? I didn't catch a response. Are you still there? Feel free to share your requirement or budget whenever you're ready.",
    "hi": "Hello? Mujhe aapki aawaz nahi mili. Kya aap line par hain? Jab aap taiyar hon, apni requirement ya budget batayein.",
    "ta": "Hello? Ungal kural kekkavillai. Neengal line-il irukkireergala? Thayavu seidhu ungal thevai alladhu budget-ai sollungal.",
}

SILENCE_TIMEOUT_CLOSE: Dict[str, str] = {
    "en": "It seems you're away right now. I'll end this call and send a follow-up summary on WhatsApp so you can reply anytime.",
    "hi": "Lagta hai aap abhi vyast hain. Main yeh call yahin samapt kar raha hoon aur WhatsApp par follow-up message bhej dunga.",
    "ta": "Neengal ippozhudhu busy-aga irukkireergal pola. Indha call-ai mudithu WhatsApp-il follow-up anuppugiren.",
}

STT_ERROR_PROMPTS: Dict[str, str] = {
    "en": "I had trouble hearing the audio clearly due to speech recognition interference. Could you repeat that, or type your message in the box below?",
    "hi": "Aawaz saaf samajh nahi aayi. Kya aap dobara bol sakte hain ya neeche chat box mein likh sakte hain?",
    "ta": "Audio thelivaga kekkavillai. Thayavu seidhu meendum sollungal alladhu keezhe type seiyungal.",
}


def get_greeting(language: LanguageCode, name: Optional[str] = None, prior_req: Optional[str] = None) -> str:
    lang = "hi" if language == "en-hi" else language
    if name and prior_req:
        return RETURNING_GREETINGS.get(lang, RETURNING_GREETINGS["en"]).format(name=name, req=prior_req)
    name_part = f", {name}" if name else ""
    return GREETINGS.get(lang, GREETINGS["en"]).format(name_part=name_part)


def get_silence_retry(language: LanguageCode) -> str:
    lang = "hi" if language == "en-hi" else language
    return SILENCE_RETRIES.get(lang, SILENCE_RETRIES["en"])


def get_silence_close(language: LanguageCode) -> str:
    lang = "hi" if language == "en-hi" else language
    return SILENCE_TIMEOUT_CLOSE.get(lang, SILENCE_TIMEOUT_CLOSE["en"])


def get_stt_recovery(language: LanguageCode) -> str:
    lang = "hi" if language == "en-hi" else language
    return STT_ERROR_PROMPTS.get(lang, STT_ERROR_PROMPTS["en"])
