"""Zodiac sign helpers."""
from datetime import date

ZODIAC_SIGNS = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]

# (month, last day of the sign that starts the month, that sign, the next sign)
_BOUNDARIES = {
    1: (19, "Capricorn", "Aquarius"),
    2: (18, "Aquarius", "Pisces"),
    3: (20, "Pisces", "Aries"),
    4: (19, "Aries", "Taurus"),
    5: (20, "Taurus", "Gemini"),
    6: (20, "Gemini", "Cancer"),
    7: (22, "Cancer", "Leo"),
    8: (22, "Leo", "Virgo"),
    9: (22, "Virgo", "Libra"),
    10: (22, "Libra", "Scorpio"),
    11: (21, "Scorpio", "Sagittarius"),
    12: (21, "Sagittarius", "Capricorn"),
}


def get_zodiac(month: int, day: int) -> str:
    last_day, first_sign, second_sign = _BOUNDARIES[month]
    return first_sign if day <= last_day else second_sign


if __name__ == "__main__":
    today = date.today()
    print(get_zodiac(today.month, today.day))
