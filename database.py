"""SQLite cache for monthly manicure forecasts.

One row per (zodiac, period), where period is "YYYY-MM". With 12 signs the
AI is called at most 12 times a month, no matter how many visitors come.
"""
import json
import sqlite3
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).with_name("NailForecast_DB.db")


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the table if needed and add columns missing from older versions."""
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS forecast (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zodiac TEXT NOT NULL,
                style TEXT,
                description TEXT,
                shapes TEXT,
                colors TEXT,
                outfits TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(forecast)")}
        if "period" not in columns:
            conn.execute("ALTER TABLE forecast ADD COLUMN period TEXT")
        for name in ("trend_shapes", "search_query", "image", "gallery", "ai_colors", "source_fingerprint"):
            if name not in columns:
                conn.execute(f"ALTER TABLE forecast ADD COLUMN {name} TEXT")
        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_forecast_zodiac_period "
            "ON forecast (zodiac, period)"
        )


def get_forecast(zodiac: str, period: str) -> dict | None:
    """Return the cached forecast in the API's JSON shape, or None."""
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM forecast WHERE zodiac = ? AND period = ?",
            (zodiac, period),
        ).fetchone()
    if row is None:
        return None
    return {
        "style": row["style"],
        "colors": json.loads(row["colors"]),
        "shape": json.loads(row["shapes"]),
        "shape1": json.loads(row["trend_shapes"]),
        "description": row["description"],
        "outfits": json.loads(row["outfits"]),
        "search_query": row["search_query"],
        "image": json.loads(row["image"]) if row["image"] else None,
        "gallery": json.loads(row["gallery"]) if row["gallery"] else [],
        "ai_colors": json.loads(row["ai_colors"]) if row["ai_colors"] else None,
        "source_fingerprint": row["source_fingerprint"],
    }


def save_forecast(zodiac: str, period: str, data: dict) -> None:
    with _connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO forecast
                (zodiac, period, style, description, shapes, trend_shapes,
                 colors, outfits, search_query, image, gallery, ai_colors,
                 source_fingerprint, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                zodiac,
                period,
                data["style"],
                data["description"],
                json.dumps(data["shape"], ensure_ascii=False),
                json.dumps(data["shape1"], ensure_ascii=False),
                json.dumps(data["colors"]),
                json.dumps(data["outfits"], ensure_ascii=False),
                data.get("search_query"),
                json.dumps(data["image"], ensure_ascii=False) if data.get("image") else None,
                json.dumps(data["gallery"], ensure_ascii=False) if data.get("gallery") else None,
                json.dumps(data["ai_colors"]) if data.get("ai_colors") else None,
                data.get("source_fingerprint"),
                datetime.now().isoformat(timespec="seconds"),
            ),
        )


def used_photo_sources(period: str, except_zodiac: str) -> set[str]:
    """Main photos already given to other signs this month (to avoid repeats)."""
    with _connect() as conn:
        rows = conn.execute(
            "SELECT image FROM forecast WHERE period = ? AND zodiac != ? AND image IS NOT NULL",
            (period, except_zodiac),
        ).fetchall()
    return {json.loads(row["image"]).get("source_url") for row in rows} - {None}


def forget_images_before(cutoff_period: str) -> None:
    """Old photos get deleted from disk; drop the links to them, keep the text."""
    with _connect() as conn:
        conn.execute(
            "UPDATE forecast SET image = NULL, gallery = NULL "
            "WHERE period < ? AND (image IS NOT NULL OR gallery IS NOT NULL)",
            (cutoff_period,),
        )


if __name__ == "__main__":
    init_db()
    with _connect() as conn:
        for row in conn.execute("SELECT zodiac, period, style FROM forecast"):
            print(dict(row))
