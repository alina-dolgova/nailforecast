import logging
import threading
from datetime import date

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import database
import monthly
from ai import get_manicure
from app import ZODIAC_SIGNS, get_zodiac
from photos import IMAGES_DIR, delete_photos_before

logger = logging.getLogger("nailforecast")

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

database.init_db()
IMAGES_DIR.mkdir(exist_ok=True)
app.mount("/images", StaticFiles(directory=IMAGES_DIR), name="images")

# Stops two simultaneous visitors from both calling the AI for the same sign.
_generate_lock = threading.Lock()

# Photos of the current and previous month are kept; older ones are deleted.
# (Only the cut tiles in images/; your own pictures in monthly/ are never touched.)
KEEP_PHOTO_MONTHS = 2


def cleanup_old_photos(today: date) -> None:
    month_index = today.year * 12 + today.month - 1 - (KEEP_PHOTO_MONTHS - 1)
    cutoff = f"{month_index // 12:04d}-{month_index % 12 + 1:02d}"
    deleted = delete_photos_before(cutoff)
    database.forget_images_before(cutoff)
    if deleted:
        logger.info("Deleted %d old photos: %s", len(deleted), ", ".join(deleted))


cleanup_old_photos(date.today())


@app.get("/manicure/{zodiac}")
def endpoint_manicure(zodiac: str, request: Request):
    sign = zodiac.strip().capitalize()
    if sign not in ZODIAC_SIGNS:
        raise HTTPException(status_code=404, detail=f"Unknown zodiac sign: {zodiac}")

    today = date.today()
    period = today.strftime("%Y-%m")

    result = database.get_forecast(sign, period)
    if _needs_update(result, sign, period):
        with _generate_lock:
            result = database.get_forecast(sign, period)
            if _needs_update(result, sign, period):
                result = _generate(sign, period, today)
                database.save_forecast(sign, period, result)

    # Full URLs for the frontend, e.g. http://localhost:8000/images/Leo-2026-12.jpg
    base = str(request.base_url).rstrip("/")
    for photo in ([result["image"]] if result["image"] else []) + result["gallery"]:
        photo["url"] = base + photo["path"]
    return {"result": result}


def _needs_update(result: dict | None, sign: str, period: str) -> bool:
    """New forecast needed: none yet, or the monthly pictures for this sign changed."""
    if result is None:
        return True
    current = monthly.fingerprint(sign, period)
    return bool(current) and current != result.get("source_fingerprint")


def _generate(sign: str, period: str, today: date) -> dict:
    cleanup_old_photos(today)
    try:
        tiles = monthly.make_tiles(sign, period)
        # With pictures, Gemini describes the main one; otherwise text only.
        result = get_manicure(sign, today.month, photo=tiles[0]["bytes"] if tiles else None)
    except Exception as exc:
        logger.exception("Forecast generation failed for %s", sign)
        raise HTTPException(
            status_code=502, detail="Could not generate a forecast, try again later"
        ) from exc

    gallery = [
        {"path": tile["path"], "source": tile["source"], "author": "NailForecast"}
        for tile in tiles
    ]
    result["gallery"] = gallery
    result["image"] = gallery[0] if gallery else None
    result["source_fingerprint"] = monthly.fingerprint(sign, period) or None
    return result


@app.get("/zodiac")
def endpoint_zodiac(month: int, day: int):
    """Find the sign for a birthday, e.g. /zodiac?month=8&day=5."""
    if not 1 <= month <= 12 or not 1 <= day <= 31:
        raise HTTPException(status_code=422, detail="Invalid date")
    return {"zodiac": get_zodiac(month, day)}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
