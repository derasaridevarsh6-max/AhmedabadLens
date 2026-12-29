from typing import Literal
from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.services.ai import ai_configured, generate_text

router = APIRouter(prefix="/assistant", tags=["assistant"])
Language = Literal["en", "hi", "gu"]

class AssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    language: Language = "en"
    use_ai: bool = False

class AssistantResponse(BaseModel):
    reply: str
    mode: Literal["ai", "faq"]
    provider_configured: bool

def local_answer(message: str, language: Language) -> str:
    q = message.lower()
    intent = 2 if any(word in q for word in ("emergency", "danger", "आपात", "खतरा", "કટોકટી", "જોખમ")) else 1 if any(word in q for word in ("track", "status", "स्थिति", "ट्रैक", "સ્થિતિ", "ટ્રૅક")) else 0
    replies = {
        "en": ["Choose City services to report an issue. Add a clear description and area; save the reference number and private tracking code shown after submission.", "Choose Track a report and enter both your reference number and private tracking code. Staff updates appear in the timeline.", "For immediate danger, contact local emergency services. CivicLens is a portfolio prototype, not an emergency service."],
        "hi": ["समस्या दर्ज करने के लिए नागरिक सेवाएँ चुनें। स्पष्ट विवरण और स्थान दें; जमा करने के बाद मिला रेफरेंस नंबर और निजी कोड सुरक्षित रखें।", "रिपोर्ट ट्रैक करें चुनकर रेफरेंस नंबर और निजी कोड दोनों डालें। कर्मचारियों के अपडेट टाइमलाइन में दिखेंगे।", "तत्काल खतरे में स्थानीय आपातकालीन सेवा से संपर्क करें। CivicLens पोर्टफोलियो प्रोटोटाइप है, आपातकालीन सेवा नहीं।"],
        "gu": ["સમસ્યા નોંધાવવા નાગરિક સેવાઓ પસંદ કરો. સ્પષ્ટ વિગતો અને સ્થળ આપો; સબમિટ થયા પછી મળેલો રેફરન્સ નંબર અને ખાનગી કોડ સાચવો.", "રિપોર્ટ ટ્રૅક કરો પસંદ કરીને રેફરન્સ નંબર અને ખાનગી કોડ બંને દાખલ કરો. સ્ટાફના અપડેટ ટાઇમલાઇનમાં દેખાશે.", "તાત્કાલિક જોખમમાં સ્થાનિક કટોકટી સેવાનો સંપર્ક કરો. CivicLens પોર્ટફોલિયો પ્રોટોટાઇપ છે, કટોકટી સેવા નથી."],
    }
    return replies[language][intent]

@router.get("/status")
def assistant_status() -> dict[str, bool]:
    return {"ai_configured": ai_configured()}

@router.post("/chat", response_model=AssistantResponse)
def chat(payload: AssistantRequest) -> AssistantResponse:
    configured = ai_configured()
    if payload.use_ai and configured:
        language_name = {"en":"English", "hi":"Hindi", "gu":"Gujarati"}[payload.language]
        answer = generate_text(
            instructions=("You are CivicLens, a concise civic-services guide for Ahmedabad. "
                f"Reply in {language_name}. Explain only how this prototype works: reporting, tracking, categories, and privacy. "
                "Do not claim to contact officials or guarantee repairs. For emergencies, direct users to local emergency services. "
                "Do not ask for personal identifiers, private tracking codes, or sensitive information. Keep under 100 words."),
            user_text=payload.message, max_output_tokens=180,
        )
        if answer:
            return AssistantResponse(reply=answer, mode="ai", provider_configured=True)
    return AssistantResponse(reply=local_answer(payload.message, payload.language), mode="faq", provider_configured=configured)
