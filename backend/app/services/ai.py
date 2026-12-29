"""Small, consent-gated OpenAI Responses API wrapper."""
import logging
from openai import OpenAI
from app.settings import settings

logger = logging.getLogger(__name__)

def ai_configured() -> bool:
    return bool(settings.openai_api_key and settings.openai_api_key.strip())

def generate_text(*, instructions: str, user_text: str, max_output_tokens: int = 220) -> str | None:
    if not ai_configured():
        return None
    try:
        client = OpenAI(api_key=settings.openai_api_key, timeout=18.0, max_retries=0)
        response = client.responses.create(
            model=settings.openai_model,
            instructions=instructions,
            input=user_text,
            max_output_tokens=max_output_tokens,
            store=False,
        )
        text = response.output_text.strip()
        return text or None
    except Exception:
        logger.warning("Optional AI provider request failed; using local fallback.")
        return None
