"""Manicure photos and a colour palette taken from the photo.

Sources:
  1. Pixabay   - stock photos; needs PIXABAY_API_KEY (free, instant on sign-up).
                 Pixabay forbids hotlinking, so the chosen photo is saved into images/.
  2. Openverse - Creative Commons photos, no key needed, but mostly amateur
                 Flickr shots; off unless USE_OPENVERSE=1 is set in .env.

How a photo is picked: collect manicure close-ups (strict tag filter), download
small previews, and take the one whose colours are closest to the colours the
AI chose for the sign. Each photo comes with author and source links: show
them next to the picture.
"""
import colorsys
import io
import os
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import truststore
from colorthief import ColorThief
from dotenv import load_dotenv
from PIL import Image

truststore.inject_into_ssl()
load_dotenv()

IMAGES_DIR = Path(__file__).with_name("images")
MAX_SIDE = 1080
MAX_PREVIEWS = 20  # previews downloaded per search to compare colours
HEADERS = {"User-Agent": "NailForecast/1.0"}

# A photo needs one manicure tag AND one hand tag (nails must be in view).
NAIL_TAGS = {
    "manicure", "nail polish", "nail art", "nail design", "fingernails", "nail gel",
    "gel nails", "painted nails", "nail salon", "nail tech", "lacquer", "varnish",
    "nail varnish", "colorful nails", "hybrid manicure", "nails",
}
HAND_TAGS = {"hand", "hands", "finger", "fingers", "fingernails", "palm", "manicure"}
# Words (and longer words starting with them) that disqualify a photo.
FORBIDDEN_STEMS = (
    "nake", "nude", "nudit", "erotic", "sex", "sensual", "fetish", "lingerie",
    "topless", "bikini", "underwear", "breast", "feet", "foot", "toe", "pedicure",
    "legs", "hammer", "screw", "deer", "antler", "blood", "wound", "injur",
    "halloween", "pokemon", "statue", "sculpture", "rendering", "broken", "cracked",
    "chipped", "fungus", "bitten", "dirty",
)
# Photos where the person is the subject: nails are tiny there.
PORTRAIT_WORDS = {"portrait", "face", "model", "fashion", "posing", "pose", "photosession"}


# ---------- searching ----------

def _search_pixabay(query: str, api_key: str) -> list[dict]:
    response = httpx.get(
        "https://pixabay.com/api/",
        params={
            "key": api_key,
            "q": query,
            "image_type": "photo",
            "safesearch": "true",
            "per_page": 50,
        },
        timeout=15,
    )
    response.raise_for_status()
    return [
        {
            "preview_url": hit["webformatURL"],
            "download_url": hit["largeImageURL"],
            "alt": hit.get("tags") or query,
            "author": hit["user"],
            "author_url": f"https://pixabay.com/users/{hit['user']}-{hit['user_id']}/",
            "source_url": hit["pageURL"],
            "source": "Pixabay",
            "license": "Pixabay License",
        }
        for hit in response.json().get("hits", [])
    ]


def _search_openverse(query: str) -> list[dict]:
    response = httpx.get(
        "https://api.openverse.org/v1/images/",
        params={"q": query, "license_type": "commercial", "page_size": 20},
        timeout=15,
    )
    response.raise_for_status()
    return [
        {
            "preview_url": r["url"],
            "download_url": r["url"],
            # Openverse has titles, not tags; make it look like a tag list.
            "alt": f"{r.get('title') or ''}, hands, nails",
            "author": r.get("creator") or "Unknown",
            "author_url": r.get("creator_url"),
            "source_url": r.get("foreign_landing_url"),
            "source": "Openverse",
            "license": f"CC {r.get('license', '').upper()} {r.get('license_version', '')}".strip(),
        }
        for r in response.json().get("results", [])
    ]


def _tags(photo: dict) -> set[str]:
    return {tag.strip().lower() for tag in photo["alt"].split(",")}


def _is_good_nail_photo(photo: dict) -> bool:
    """Stock sites mix up nails (fingernails / metal nails / deer "velvet") and
    their safe search lets some nudity through: keep clear manicure close-ups only."""
    tags = _tags(photo)
    if not tags & NAIL_TAGS or not tags & HAND_TAGS:
        return False
    words = re.findall(r"[a-z]+", photo["alt"].lower())
    return not any(word.startswith(FORBIDDEN_STEMS) for word in words)


def _candidates(query: str) -> list[dict]:
    """All usable manicure photos for a query, close-ups before portraits."""
    words = [w for w in query.lower().split() if w not in ("nails", "nail", "manicure")]
    queries = [f"{words[0]} manicure"] if words else []
    queries += ["manicure", "nail polish", "nail art"]

    pixabay_key = os.getenv("PIXABAY_API_KEY")
    use_openverse = os.getenv("USE_OPENVERSE") == "1"
    found: dict[str, dict] = {}
    for q in queries:
        results = _search_pixabay(q, pixabay_key) if pixabay_key else []
        if not results and use_openverse:
            results = _search_openverse(q)
        for photo in results:
            if _is_good_nail_photo(photo):
                found.setdefault(photo["source_url"], photo)

    photos = list(found.values())
    photos.sort(key=lambda p: len(PORTRAIT_WORDS & set(re.findall(r"[a-z]+", p["alt"].lower()))))
    return photos


# ---------- colours ----------

def _hex_to_rgb(color: str) -> tuple[int, int, int]:
    color = color.lstrip("#")
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))


def _looks_like_skin_or_background(rgb: tuple[int, int, int]) -> bool:
    """Skin tones and plain white/grey backgrounds dominate nail photos; skip them."""
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    hue = h * 360
    is_skin = (hue <= 45 or hue >= 345) and 0.12 <= s <= 0.6 and v >= 0.45
    is_plain_light = s < 0.08 and v > 0.85
    return is_skin or is_plain_light


def _nail_palette(image_bytes: bytes, count: int = 3, quality: int = 3) -> list[tuple[int, int, int]]:
    palette = ColorThief(io.BytesIO(image_bytes)).get_palette(color_count=10, quality=quality)
    chosen = [rgb for rgb in palette if not _looks_like_skin_or_background(rgb)]
    # Too few nail colours left: top up with the most dominant remaining ones.
    for rgb in palette:
        if len(chosen) >= count:
            break
        if rgb not in chosen:
            chosen.append(rgb)
    return chosen[:count]


def palette_from_image(image_bytes: bytes, count: int = 3) -> list[str]:
    return ["#{:02X}{:02X}{:02X}".format(*rgb) for rgb in _nail_palette(image_bytes, count)]


def _colour_distance(target: list[tuple[int, int, int]], palette: list[tuple[int, int, int]]) -> float:
    """For each wanted colour, how far is the nearest photo colour (lower = better)."""
    def dist(a, b):
        # "Redmean" approximation of perceived colour difference.
        r = (a[0] + b[0]) / 2
        dr, dg, db = a[0] - b[0], a[1] - b[1], a[2] - b[2]
        return ((2 + r / 256) * dr * dr + 4 * dg * dg + (2 + (255 - r) / 256) * db * db) ** 0.5

    return sum(min(dist(t, p) for p in palette) for t in target) / len(target)


# ---------- files ----------

def _download(url: str) -> bytes:
    response = httpx.get(url, timeout=20, follow_redirects=True, headers=HEADERS)
    response.raise_for_status()
    return response.content


def _save_image(image_bytes: bytes, name: str) -> bytes:
    """Resize, re-encode as JPEG into images/<name>.jpg, return the saved bytes."""
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=85)
    IMAGES_DIR.mkdir(exist_ok=True)
    (IMAGES_DIR / f"{name}.jpg").write_bytes(buffer.getvalue())
    return buffer.getvalue()


def delete_photos_before(cutoff_period: str) -> list[str]:
    """Delete images/<Sign>-YYYY-MM[-N].jpg files older than cutoff_period ("YYYY-MM")."""
    deleted = []
    if not IMAGES_DIR.exists():
        return deleted
    for file in IMAGES_DIR.glob("*.jpg"):
        match = re.search(r"-(\d{4}-\d{2})(?:-\d+)?$", file.stem)
        if match and match.group(1) < cutoff_period:
            file.unlink(missing_ok=True)
            deleted.append(file.name)
    return deleted


# ---------- main entry ----------

def find_photos(
    query: str,
    name: str,
    target_colors: list[str] | None = None,
    exclude_sources: set[str] | None = None,
    count: int = 3,
) -> dict | None:
    """Pick the `count` manicure photos closest to target_colors and save them as
    images/<name>.jpg, images/<name>-2.jpg, ...

    exclude_sources: source_url values already used as the main photo of another
    sign this month; the main photo avoids them, the extra ones may repeat.
    Returns {"image": main, "gallery": [main, extra...], "colors": [...]}
    or None when nothing was found. Each photo has "path", e.g. "/images/Leo-2026-12.jpg".
    """
    exclude_sources = exclude_sources or set()
    candidates = _candidates(query)
    if not candidates:
        return None

    target = [_hex_to_rgb(c) for c in (target_colors or [])]
    pool = candidates[:MAX_PREVIEWS]
    if target:
        def score(photo: dict) -> tuple[float, dict] | None:
            try:
                preview = _download(photo["preview_url"])
                return _colour_distance(target, _nail_palette(preview, quality=5)), photo
            except Exception:
                return None

        # Download and compare previews in parallel: ~20 small files at once.
        with ThreadPoolExecutor(max_workers=10) as executor:
            ranked = [item for item in executor.map(score, pool) if item is not None]
    else:
        ranked = [(0.0, photo) for photo in pool]
    ranked.sort(key=lambda item: item[0])
    ordered = [photo for _, photo in ranked]
    # The main photo must be new this month: move unused photos to the front.
    ordered.sort(key=lambda photo: photo["source_url"] in exclude_sources)

    gallery: list[dict] = []
    main_colors: list[str] = []
    last_error: Exception | None = None
    for photo in ordered[: count + 3]:  # hosts sometimes fail: fall back to the next best
        if len(gallery) >= count:
            break
        file_name = name if not gallery else f"{name}-{len(gallery) + 1}"
        try:
            saved = _save_image(_download(photo["download_url"]), file_name)
        except Exception as exc:
            last_error = exc
            continue
        image = {k: v for k, v in photo.items() if k not in ("download_url", "preview_url")}
        image["path"] = f"/images/{file_name}.jpg"
        if not gallery:
            main_colors = palette_from_image(saved)
        gallery.append(image)

    if not gallery:
        if last_error:
            raise last_error
        return None
    return {"image": gallery[0], "gallery": gallery, "colors": main_colors}


if __name__ == "__main__":
    print(find_photos("burgundy velvet", "test", ["#800020", "#4A0E1C", "#D4AF37"]))
