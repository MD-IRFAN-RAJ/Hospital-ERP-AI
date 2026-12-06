import os
import base64
from typing import Optional, Tuple
from dotenv import load_dotenv

load_dotenv()

def generate_text(
    prompt: str,
    system_prompt: str = "You are MediCore AI, an assistive hospital operations and clinical intelligence assistant.",
    max_tokens: int = 700,
    timeout: float = 12.0,
) -> Tuple[Optional[str], str]:
    """
    Attempts text generation via Gemini first, then OpenAI.
    Returns (text_or_None, engine_name).
    """
    # 1. Try Gemini (verified fast models: gemini-3.5-flash-lite, gemini-3-flash-preview)
    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if gemini_key and len(gemini_key) > 10 and not gemini_key.startswith("your_"):
        for model_name in ("gemini-3.5-flash-lite", "gemini-3-flash-preview"):
            try:
                from google import genai
                from google.genai import types
                client = genai.Client(api_key=gemini_key, http_options=types.HttpOptions(timeout=12000))
                resp = client.models.generate_content(
                    model=model_name,
                    contents=f"{system_prompt}\n\n{prompt}",
                )
                if resp and getattr(resp, "text", None):
                    return resp.text.strip(), f"Gemini ({model_name})"
            except Exception as e:
                print(f"[LLM] Gemini {model_name} unavailable: {e}")

    # 2. Try OpenAI
    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if openai_key and len(openai_key) > 15 and not openai_key.startswith("your_"):
        try:
            from openai import OpenAI
            client = OpenAI(api_key=openai_key, timeout=timeout)
            res = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt},
                ],
                max_tokens=max_tokens,
            )
            if res.choices and res.choices[0].message.content:
                return res.choices[0].message.content.strip(), "OpenAI (gpt-4o-mini)"
        except Exception as e:
            print(f"[LLM] OpenAI unavailable: {e}")

    return None, "MediCore Structured Engine"


def extract_text_from_image(image_bytes: bytes, mime_type: str = "image/jpeg") -> Tuple[Optional[str], str]:
    """
    Uses multimodal LLM (Gemini Vision or OpenAI Vision) to OCR a medical report image.
    """
    ocr_prompt = (
        "Extract ALL text, test names, numeric values, units, and reference ranges from this medical/lab report image. "
        "Return clean plain text preserving each test on its own line as 'TestName: Value Unit (Ref: Range)'."
    )

    # 1. Try Gemini Vision
    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if gemini_key and len(gemini_key) > 10 and not gemini_key.startswith("your_"):
        for model_name in ("gemini-3.5-flash-lite", "gemini-3-flash-preview"):
            try:
                from google import genai
                from google.genai import types
                client = genai.Client(api_key=gemini_key, http_options=types.HttpOptions(timeout=15000))
                resp = client.models.generate_content(
                    model=model_name,
                    contents=[
                        types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                        ocr_prompt,
                    ],
                )
                if resp and getattr(resp, "text", None):
                    return resp.text.strip(), f"Gemini Vision ({model_name})"
            except Exception as e:
                print(f"[Vision] Gemini {model_name} unavailable: {e}")

    # 2. Try OpenAI Vision
    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if openai_key and len(openai_key) > 15 and not openai_key.startswith("your_"):
        try:
            from openai import OpenAI
            b64 = base64.b64encode(image_bytes).decode("utf-8")
            client = OpenAI(api_key=openai_key, timeout=15.0)
            res = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": ocr_prompt},
                            {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
                        ],
                    }
                ],
                max_tokens=800,
            )
            if res.choices and res.choices[0].message.content:
                return res.choices[0].message.content.strip(), "OpenAI Vision (gpt-4o-mini)"
        except Exception as e:
            print(f"[Vision] OpenAI unavailable: {e}")

    return None, "Local Fallback"
