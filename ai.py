"""Manicure text suggestions from Google Gemini (free tier is enough with the DB cache)."""
import os

import truststore

# Use the Windows certificate store, so HTTPS works behind antivirus/proxy TLS inspection.
truststore.inject_into_ssl()

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


# Traditional astrology: element and the colours usually linked to each sign.
ZODIAC_TRAITS = {
    "Aries": ("Fire", "red, scarlet, bright orange"),
    "Taurus": ("Earth", "green, pink, earthy beige"),
    "Gemini": ("Air", "yellow, light green, silver"),
    "Cancer": ("Water", "silver, white, pearl, pale blue"),
    "Leo": ("Fire", "gold, orange, deep yellow"),
    "Virgo": ("Earth", "navy, olive, beige, brown"),
    "Libra": ("Air", "pastel pink, light blue, lavender"),
    "Scorpio": ("Water", "black, burgundy, deep red"),
    "Sagittarius": ("Fire", "purple, royal blue, turquoise"),
    "Capricorn": ("Earth", "dark brown, charcoal, forest green"),
    "Aquarius": ("Air", "electric blue, turquoise, silver"),
    "Pisces": ("Water", "sea green, lilac, soft violet"),
}


class Manicure(BaseModel):
    """The JSON shape the frontend (main.html) reads."""

    style: str = Field(description="Name of the manicure style")
    search_query: str = Field(
        description="2-3 plain English words to find a photo of this manicure on a "
        "stock photo site: main polish colour first, then finish, e.g. 'burgundy glitter' "
        "or 'gold chrome' (no zodiac words, no word 'nails')"
    )
    colors: list[str] = Field(description="Exactly 3 hex colors like #A1B2C3")
    shape: list[str] = Field(description="Exactly 3 nail shapes that suit the sign")
    shape1: list[str] = Field(description="Exactly 3 trending nail shapes this month")
    description: str = Field(description="2 sentences about the design")
    outfits: list[str] = Field(description="Exactly 3 outfit ideas that match")


_client: genai.Client | None = None


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not set in .env")
        _client = genai.Client(api_key=api_key)
    return _client


def get_manicure(zodiac: str, month: int, photo: bytes | None = None) -> dict:
    """Manicure forecast for a sign. With `photo` (JPEG bytes) the text describes
    that exact manicure and the colours are read from its nails."""
    element, sign_colors = ZODIAC_TRAITS[zodiac]
    if photo is None:
        prompt = (
            "You are a professional nail artist who knows astrology. "
            f"Suggest a manicure design for the zodiac sign {zodiac} "
            f"(element: {element}; traditional colours: {sign_colors}) "
            f"in {MONTHS[month - 1]}, following current nail trends for that season. "
            "Give exactly 3 items in every list and real hex color codes."
        )
        contents = prompt
    else:
        prompt = (
            "You are a professional nail artist who knows astrology. "
            f"The photo shows this month's manicure for the zodiac sign {zodiac} "
            f"(element: {element}; traditional colours: {sign_colors}) "
            f"in {MONTHS[month - 1]}. Describe exactly the manicure in the photo: "
            "give it a style name, say why it suits the sign, and take the 3 colours "
            "as hex codes from the polish on the nails (not from skin or background). "
            "'shape' starts with the nail shape seen in the photo, then 2 more shapes "
            "that would suit this design. Give exactly 3 items in every list."
        )
        contents = [types.Part.from_bytes(data=photo, mime_type="image/jpeg"), prompt]
    response = _get_client().models.generate_content(
        model=MODEL,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=Manicure,
            temperature=0.9,
        ),
    )
    manicure = response.parsed
    if not isinstance(manicure, Manicure):
        manicure = Manicure.model_validate_json(response.text)
    return manicure.model_dump()


if __name__ == "__main__":
    print(get_manicure("Leo", 5))
