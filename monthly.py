"""Monthly manicure pictures made by hand (e.g. in ChatGPT) and cut into tiles.

Folder layout, one folder per month:

    monthly/2026-12/
        1.png 2.png 3.png  -> Aries, Taurus, Gemini, Cancer        (photo 1, 2, 3)
        4.png 5.png 6.png  -> Leo, Virgo, Libra, Scorpio
        7.png 8.png 9.png  -> Sagittarius, Capricorn, Aquarius, Pisces

Every picture is a 2x2 grid; the cells go top-left, top-right, bottom-left,
bottom-right in the sign order above. .png, .jpg, .jpeg and .webp all work.
Missing pictures are fine: a sign simply gets fewer photos.
"""
import io
from pathlib import Path

from PIL import Image

from app import ZODIAC_SIGNS

MONTHLY_DIR = Path(__file__).with_name("monthly")
IMAGES_DIR = Path(__file__).with_name("images")
EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")
PHOTOS_PER_SIGN = 3
SIGNS_PER_PICTURE = 4
# Cut this share off every side of a cell, to drop the white gaps between cells.
CELL_MARGIN = 0.04
MAX_SIDE = 1080


def _source_file(period: str, number: int) -> Path | None:
    for ext in EXTENSIONS:
        path = MONTHLY_DIR / period / f"{number}{ext}"
        if path.exists():
            return path
    return None


def sources_for(sign: str, period: str) -> list[tuple[Path, int]]:
    """(picture file, cell index 0-3) for each photo of this sign, in photo order."""
    group, cell = divmod(ZODIAC_SIGNS.index(sign), SIGNS_PER_PICTURE)
    found = []
    for photo in range(PHOTOS_PER_SIGN):
        source = _source_file(period, group * PHOTOS_PER_SIGN + photo + 1)
        if source:
            found.append((source, cell))
    return found


def fingerprint(sign: str, period: str) -> str:
    """Changes whenever a source picture of this sign is added, replaced or removed."""
    return ";".join(f"{path.name}:{path.stat().st_mtime_ns}" for path, _ in sources_for(sign, period))


def _cut_cell(picture: Image.Image, cell: int) -> Image.Image:
    width, height = picture.size
    row, col = divmod(cell, 2)
    left, top = col * width / 2, row * height / 2
    right, bottom = left + width / 2, top + height / 2
    dx, dy = (right - left) * CELL_MARGIN, (bottom - top) * CELL_MARGIN
    return picture.crop((round(left + dx), round(top + dy), round(right - dx), round(bottom - dy)))


def make_tiles(sign: str, period: str) -> list[dict]:
    """Cut this sign's cells out of the monthly pictures into images/.

    Returns one dict per photo: {"path": "/images/Leo-2026-12.jpg", "bytes": b"...",
    "source": "monthly/2026-12/4.png"}; "bytes" is the saved JPEG.
    """
    tiles = []
    IMAGES_DIR.mkdir(exist_ok=True)
    for number, (source, cell) in enumerate(sources_for(sign, period)):
        with Image.open(source) as picture:
            tile = _cut_cell(picture.convert("RGB"), cell)
        tile.thumbnail((MAX_SIDE, MAX_SIDE))
        name = f"{sign}-{period}" if number == 0 else f"{sign}-{period}-{number + 1}"
        buffer = io.BytesIO()
        tile.save(buffer, "JPEG", quality=90)
        (IMAGES_DIR / f"{name}.jpg").write_bytes(buffer.getvalue())
        tiles.append(
            {
                "path": f"/images/{name}.jpg",
                "bytes": buffer.getvalue(),
                "source": f"monthly/{period}/{source.name}",
            }
        )
    # Remove leftover extra photos of this sign (e.g. a picture was deleted).
    for extra in range(max(len(tiles), 1) + 1, PHOTOS_PER_SIGN + 2):
        (IMAGES_DIR / f"{sign}-{period}-{extra}.jpg").unlink(missing_ok=True)
    return tiles
