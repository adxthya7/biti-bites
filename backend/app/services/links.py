"""External booking providers. Add an official API (e.g. Swiggy Builders Club Dineout,
once approved) by replacing the matching provider's `resolve`."""
from urllib.parse import quote_plus, urlparse

ALLOWED_HOSTS = {"swiggy": ("swiggy.com",), "zomato": ("zomato.com", "zoma.to")}


def valid_platform_url(platform: str, url: str) -> bool:
    u = urlparse(url)
    host = (u.hostname or "").lower()
    return (u.scheme == "https" and not u.username and u.path not in ("", "/")
            and any(host == d or host.endswith("." + d) for d in ALLOWED_HOSTS.get(platform, ())))


class Provider:
    def __init__(self, key: str, label: str):
        self.key, self.label = key, label

    def resolve(self, link, name: str, area: str) -> dict:
        if link and link.verified:
            return {"platform": self.key, "url": link.url, "verified": True,
                    "supports_booking": link.supports_booking,
                    "label": f"{'Book on' if link.supports_booking else 'View on'} {self.label}"}
        # A web search scoped to the platform: always a working URL, never a guessed listing.
        q = quote_plus(f"site:{ALLOWED_HOSTS[self.key][0]} {name} {area}".strip())
        return {"platform": self.key, "url": f"https://www.google.com/search?q={q}", "verified": False,
                "supports_booking": False, "label": f"Search on {self.label}"}


PROVIDERS = [Provider("swiggy", "Swiggy"), Provider("zomato", "Zomato")]


def directions_url(lat: float, lng: float) -> str:
    return f"https://www.google.com/maps/dir/?api=1&destination={lat},{lng}"


def external_links(restaurant, name: str, area: str, lat, lng) -> dict:
    by_platform = {l.platform: l for l in restaurant.links}
    return {"booking": [p.resolve(by_platform.get(p.key), name, area) for p in PROVIDERS],
            "directions": directions_url(lat, lng) if lat is not None else None}
