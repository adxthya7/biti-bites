"""Reference data: dining kinds and cuisine labels."""

KINDS = {
    "restaurant": "Restaurants", "cafe": "Cafés", "fast-food": "Fast food & quick bites", "bakery": "Bakeries",
    "sweets": "Sweet shops", "cloud-kitchen": "Cloud kitchens", "food-court": "Food courts", "bar": "Bars & pubs",
    "dhaba": "Dhabas",
}
PRICE_BANDS = {1: "₹", 2: "₹₹", 3: "₹₹₹", 4: "₹₹₹₹"}
CITY_ALIASES = {"bangalore": "Bengaluru", "bombay": "Mumbai", "madras": "Chennai", "calcutta": "Kolkata",
                "new delhi": "Delhi", "vizag": "Visakhapatnam", "cochin": "Kochi", "mysore": "Mysuru",
                "gurgaon": "Gurugram", "baroda": "Vadodara", "pimpri chinchwad": "Pimpri-Chinchwad", "pcmc": "Pimpri-Chinchwad"}
# Words a user may type for a kind.
KIND_WORDS = {"cafe": "cafe", "cafes": "cafe", "café": "cafe", "cafés": "cafe", "coffee shop": "cafe", "bakery": "bakery",
              "bakeries": "bakery", "bar": "bar", "bars": "bar", "pub": "bar", "pubs": "bar", "dhaba": "dhaba", "dhabas": "dhaba",
              "fast food": "fast-food", "quick bites": "fast-food", "sweet shop": "sweets", "sweet shops": "sweets",
              "sweets": "sweets", "cloud kitchen": "cloud-kitchen", "food court": "food-court"}


def slugify(text: str) -> str:
    import re
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def cuisine_label(slug: str) -> str:
    return " ".join(w.capitalize() for w in slug.split("-"))
