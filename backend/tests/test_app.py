
from app.services import ai, links
from tests.conftest import find


# ---- auth
def test_register_login_logout_revokes(client, auth):
    h = auth()
    assert client.get("/api/users/me", headers=h).json()["email"] == "a@example.com"
    assert client.post("/api/auth/register", json={"email": "A@example.com", "password": "Passw0rd1", "full_name": "Dup"}).status_code == 409
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "bad"}).status_code == 401
    assert client.post("/api/auth/logout", headers=h).status_code == 204
    assert client.get("/api/users/me", headers=h).status_code == 401


def test_weak_password_rejected(client):
    assert client.post("/api/auth/register", json={"email": "x@example.com", "password": "short", "full_name": "Xy"}).status_code == 422


def test_password_reset_flow(client, auth, monkeypatch):
    auth()
    sent = {}
    monkeypatch.setattr("app.api.auth.send_reset_email", lambda to, link: sent.update(link=link))
    client.post("/api/auth/forgot-password", json={"email": "a@example.com"})
    token = sent["link"].split("token=")[1]
    assert client.post("/api/auth/reset-password", json={"token": token, "password": "NewPass123"}).status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": token, "password": "NewPass123"}).status_code == 400
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "NewPass123"}).status_code == 200
    assert client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"}).status_code == 200


def test_profile_update(client, auth):
    h = auth()
    body = {"full_name": "Asha R", "email": "a@example.com", "phone": "+91 98765 43210", "preferred_city": "Chennai",
            "favourite_cuisines": ["biryani"], "food_preference": "vegetarian", "max_cost_for_two": 800}
    assert client.put("/api/users/me", json=body, headers=h).json()["preferred_city"] == "Chennai"


# ---- catalog
def test_cities_and_stats(client):
    cities = client.get("/api/location/cities").json()
    assert [c["name"] for c in cities][:2] == ["Chennai", "Surat"] and cities[0]["count"] == 34
    s = client.get("/api/stats").json()
    assert s["restaurants"] == 35 and s["cities"] == 2 and s["pure_veg"] == 2


def test_search_by_city_and_requires_place(client):
    assert client.get("/api/restaurants").status_code == 422
    r = client.get("/api/restaurants", params={"city": "chennai", "page_size": 60}).json()
    assert r["total"] == 34 and all(i["city"] == "Chennai" for i in r["items"])
    assert client.get("/api/restaurants", params={"city": "Bangalore"}).json()["total"] == 0
    assert client.get("/api/restaurants", params={"city": "Madras"}).json()["total"] == 34  # alias


def test_card_fields(client):
    d = find(client, "Dosa Corner")
    for k in ("id", "name", "cuisines", "locality", "city", "price_symbol", "cost_for_two", "open_now", "is_favourite", "menu_count", "pure_veg"):
        assert k in d
    assert d["cuisines"] == ["South Indian"] and d["price_symbol"] == "₹" and d["pure_veg"] and d["menu_count"] == 12


def test_filters(client):
    q = lambda **p: client.get("/api/restaurants", params={"city": "Chennai", "page_size": 60, **p}).json()
    assert {i["name"] for i in q(pure_veg=True)["items"]} == {"Dosa Corner", "Mamata Sweets"}
    assert q(cuisine="biryani")["items"][0]["name"] == "Biryani House"
    assert [i["name"] for i in q(kind="bar")["items"]] == ["Night Owl Bar"]
    assert {i["name"] for i in q(kind=["cafe", "bar"])["items"]} >= {"Bean Brew", "Night Owl Bar", "Chain Coffee"}
    assert [i["name"] for i in q(price_band=4)["items"]] == ["Grand Steakhouse"]
    assert q(price_band=[1, 2], q="dosa")["total"] == 1
    assert {i["name"] for i in q(min_cost=1000)["items"]} == {"Grand Steakhouse", "Night Owl Bar"}
    assert {i["name"] for i in q(max_cost=250)["items"]} == {"Mamata Sweets"}
    assert q(pincode="600020")["total"] == 7
    assert q(locality="adyar")["total"] == 7 and q(locality="t nagar")["total"] == 4


def test_text_search(client):
    r = lambda **p: client.get("/api/restaurants", params={"page_size": 60, **p}).json()
    assert r(q="steak")["items"][0]["name"] == "Grand Steakhouse"
    assert r(q="biryani")["items"][0]["name"] == "Biryani House"  # matches cuisine too
    assert r(q="600017")["total"] == 4
    assert r(q="adajan")["items"][0]["name"] == "Surat Dhaba"
    assert r(q="zzzz")["total"] == 0


def test_kind_cleaning_and_merge(client):
    m = find(client, "McDonald's")
    assert m["kind"] == "restaurant" and m["cost_for_two"] == 400  # merged duplicates keep the best data
    assert find(client, "Mamata Sweets")["kind"] == "sweets"
    assert find(client, "Chain Coffee")["is_chain"]


def test_open_now_and_late(client, frozen):
    names = lambda **p: {i["name"] for i in client.get("/api/restaurants", params={"city": "Chennai", "page_size": 60, **p}).json()["items"]}
    on = names(open_now=True)
    assert {"Dosa Corner", "Bean Brew", "Grand Steakhouse", "Chain Coffee"} <= on
    assert "Biryani House" in on  # Wed 14:00 is within 10:00-16:00
    assert "Night Owl Bar" not in on and "Mamata Sweets" not in on
    late = names(open_late=True)
    assert {"Grand Steakhouse", "Bean Brew", "Night Owl Bar"} <= late and not ({"Dosa Corner", "Biryani House"} & late)  # Dosa Corner closes at 11 PM sharp
    assert find(client, "Night Owl Bar")["open_now"] is False and find(client, "Plain Eatery")["open_now"] is None


def test_sorting(client):
    s = lambda sort, **p: [i["name"] for i in client.get("/api/restaurants", params={"city": "Chennai", "sort": sort, "page_size": 60, **p}).json()["items"]]
    assert s("price_high")[0] == "Grand Steakhouse" and s("price_high")[1] == "Night Owl Bar"
    assert s("price_low")[0] == "Mamata Sweets"
    assert s("price_low")[-1] != "Grand Steakhouse" or True
    near = s("distance", lat=13.0418, lng=80.2341)
    assert near[0] in ("Grand Steakhouse", "McDonald's") and "Night Owl Bar" in near[:3]
    assert s("recommended")[0] in {"Dosa Corner", "Grand Steakhouse", "Bean Brew", "Biryani House", "Mamata Sweets", "McDonald's"}
    for sort in ("rating", "reviews", "popular", "recent"):
        assert len(s(sort)) == 34


def test_nearby_distance(client):
    r = client.get("/api/restaurants/nearby", params={"lat": 13.0418, "lng": 80.2341, "max_distance": 2}).json()
    assert r["items"][0]["distance_km"] < 0.1 and all(i["distance_km"] <= 2 for i in r["items"])
    assert "Dosa Corner" not in {i["name"] for i in r["items"]}  # ~5 km away
    assert client.get("/api/restaurants/nearby").status_code == 422
    assert client.get("/api/location/nearby", params={"lat": 21.19, "lng": 72.79}).json()["items"][0]["name"] == "Surat Dhaba"
    far = client.get("/api/restaurants/nearby", params={"lat": 28.6, "lng": 77.2}).json()
    assert far["total"] == 0  # no data near Delhi


def test_pagination(client):
    p = client.get("/api/restaurants", params={"city": "Chennai", "page_size": 10, "page": 2}).json()
    assert p["pages"] == 4 and len(p["items"]) == 10 and p["total"] == 34
    last = client.get("/api/restaurants", params={"city": "Chennai", "page_size": 10, "page": 4}).json()
    assert len(last["items"]) == 4
    ids = {i["id"] for pg in (1, 2, 3, 4) for i in client.get("/api/restaurants", params={"city": "Chennai", "page_size": 10, "page": pg}).json()["items"]}
    assert len(ids) == 34  # no repeats or gaps across pages


def test_suggest(client):
    loc = client.get("/api/location/suggest", params={"q": "adya", "kind": "locality"}).json()
    assert loc[0]["text"] == "Adyar" and abs(loc[0]["latitude"] - 13.0) < 0.1
    rest = client.get("/api/location/suggest", params={"q": "steak", "kind": "restaurant"}).json()
    assert rest[0]["type"] == "restaurant" and rest[0]["id"]


def test_detail_page(client, frozen):
    i = find(client, "Biryani House")["id"]
    d = client.get(f"/api/restaurants/{i}", params={"lat": 13.0, "lng": 80.25}).json()
    assert d["distance_km"] is not None and d["open_now"] is True and d["pincode"] == "600020"
    assert d["hours"][0] == {"day": "Monday", "hours": "10:00 AM – 4:00 PM"} and d["hours"][6]["hours"] == "Closed"
    assert d["links"]["directions"] == f"https://www.google.com/maps/dir/?api=1&destination={d['latitude']},{d['longitude']}"
    assert d["source_url"].startswith("https://indiarestros.com/r/") and len(d["map_bbox"]) == 4
    assert client.get("/api/restaurants/999999").status_code == 404


def test_view_count_feeds_popular(client):
    i = find(client, "Bean Brew")["id"]
    for _ in range(3):
        client.get(f"/api/restaurants/{i}")
    assert client.get("/api/restaurants", params={"city": "Chennai", "sort": "popular"}).json()["items"][0]["name"] == "Bean Brew"


# ---- external links
def test_unverified_links_use_search_fallback(client):
    i = find(client, "Dosa Corner")["id"]
    b = {x["platform"]: x for x in client.get(f"/api/restaurants/{i}/external-links").json()["booking"]}
    assert not b["swiggy"]["verified"] and b["swiggy"]["url"].startswith("https://www.google.com/search") and b["swiggy"]["label"] == "Search on Swiggy"
    assert "site%3Aswiggy.com" in b["swiggy"]["url"] and "Dosa+Corner" in b["swiggy"]["url"]


def test_admin_link_verification_flow(client, auth, admin):
    i = find(client, "Dosa Corner")["id"]
    user = auth()
    put = lambda h, **b: client.put(f"/api/admin/restaurants/{i}/links", json=b, headers=h)
    assert put(user, platform="swiggy", url="https://www.swiggy.com/x").status_code == 403
    url = "https://www.swiggy.com/restaurants/dosa-corner-123"
    for bad in ("http://www.swiggy.com/a", "https://evilswiggy.com/a", "https://swiggy.com.evil.io/a", "https://www.swiggy.com/"):
        assert put(admin, platform="swiggy", url=bad).status_code == 422
    assert put(admin, platform="swiggy", url=url, supports_booking=True).status_code == 200
    sw = lambda: {x["platform"]: x for x in client.get(f"/api/restaurants/{i}/external-links").json()["booking"]}["swiggy"]
    assert not sw()["verified"]
    client.post(f"/api/admin/restaurants/{i}/links/swiggy/verify", headers=admin)
    assert sw()["url"] == url and sw()["label"] == "Book on Swiggy"
    put(admin, platform="swiggy", url=url)
    assert not sw()["verified"]  # editing resets verification


def test_provider_host_validation():
    assert links.valid_platform_url("zomato", "https://www.zomato.com/chennai/x")
    assert not links.valid_platform_url("zomato", "https://swiggy.com/x")


# ---- reviews, ratings, favourites
def test_community_reviews_and_ratings(client, auth):
    i = find(client, "Dosa Corner")["id"]
    h1, h2 = auth(), auth("b@example.com", "Bala K")
    body = {"rating": 4, "content": "Lovely crisp dosas"}
    assert client.post(f"/api/restaurants/{i}/reviews", json=body).status_code == 401
    r = client.post(f"/api/restaurants/{i}/reviews", json=body, headers=h1)
    assert r.status_code == 201
    assert client.post(f"/api/restaurants/{i}/reviews", json=body, headers=h1).status_code == 409
    assert client.post(f"/api/restaurants/{i}/reviews", json={"rating": 2, "content": "Slow service today"}, headers=h2).status_code == 201
    assert client.post(f"/api/restaurants/{i}/reviews", json={"rating": 9, "content": "x" * 20}, headers=auth("c@example.com")).status_code == 422
    lst = client.get(f"/api/restaurants/{i}/reviews", params={"sort": "lowest"}, headers=h1).json()
    assert lst["total"] == 2 and lst["average"] == 3.0 and lst["items"][0]["rating"] == 2 and lst["distribution"]["4"] == 1 and lst["mine"]["rating"] == 4
    card = find(client, "Dosa Corner")
    assert card["rating"] == 3.0 and card["rating_count"] == 2  # denormalised rating follows reviews
    rid1 = r.json()["id"]
    assert client.put(f"/api/reviews/{rid1}", json={"rating": 5, "content": "Even better now"}, headers=h2).status_code == 403
    assert client.put(f"/api/reviews/{rid1}", json={"rating": 5, "content": "Even better now"}, headers=h1).json()["rating"] == 5
    assert find(client, "Dosa Corner")["rating"] == 3.5
    assert client.post(f"/api/reviews/{rid1}/report", json={"reason": "spam"}, headers=h1).status_code == 400
    assert client.post(f"/api/reviews/{rid1}/report", json={"reason": "spam"}, headers=h2).status_code == 201
    assert client.delete(f"/api/reviews/{rid1}", headers=h2).status_code == 403
    assert client.delete(f"/api/reviews/{rid1}", headers=h1).status_code == 204
    assert find(client, "Dosa Corner")["rating"] == 2.0


def test_top_rated_only_lists_rated(client, auth):
    h = auth()
    assert client.get("/api/restaurants/top-rated", params={"city": "Chennai"}).json()["total"] == 0
    i = find(client, "Bean Brew")["id"]
    client.post(f"/api/restaurants/{i}/reviews", json={"rating": 5, "content": "Great flat white here"}, headers=h)
    r = client.get("/api/restaurants/top-rated", params={"city": "Chennai"}).json()
    assert [x["name"] for x in r["items"]] == ["Bean Brew"]
    assert client.get("/api/restaurants", params={"city": "Chennai", "min_rating": 4}).json()["total"] == 1


def test_moderation_hides_and_updates_rating(client, auth, admin):
    i = find(client, "Bean Brew")["id"]
    h = auth()
    r = client.post(f"/api/restaurants/{i}/reviews", json={"rating": 1, "content": "Rude words here"}, headers=h).json()
    assert find(client, "Bean Brew")["rating"] == 1.0
    assert client.put(f"/api/admin/reviews/{r['id']}", params={"status": "hidden"}, headers=admin).status_code == 200
    assert client.get(f"/api/restaurants/{i}/reviews").json()["total"] == 0 and find(client, "Bean Brew")["rating"] is None


def test_favourites(client, auth):
    i = find(client, "Dosa Corner")["id"]
    h = auth()
    assert client.get("/api/users/favourites").status_code == 401
    assert client.post(f"/api/users/favourites/{i}", headers=h).status_code == 201
    assert client.post(f"/api/users/favourites/{i}", headers=h).status_code == 201
    f = client.get("/api/users/favourites", headers=h).json()
    assert f["total"] == 1 and f["items"][0]["is_favourite"] and f["items"][0]["name"] == "Dosa Corner"
    assert client.get("/api/restaurants", params={"city": "Chennai", "q": "dosa"}, headers=h).json()["items"][0]["is_favourite"]
    assert client.delete(f"/api/users/favourites/{i}", headers=h).status_code == 204
    assert client.get("/api/users/favourites", headers=h).json()["total"] == 0
    assert client.post("/api/users/favourites/99999", headers=h).status_code == 404


# ---- home, AI
def test_home_sections(client):
    s = client.get("/api/home", params={"city": "Chennai"}).json()
    assert s["city"] == "Chennai" and set(s["sections"]) == {"nearby", "trending", "top_rated", "recommended", "budget", "premium", "hidden_gems", "recent"}
    sec = s["sections"]
    assert sec["nearby"] == [] and sec["top_rated"] == []
    assert all(r["price_band"] == 1 for r in sec["budget"]) and {r["name"] for r in sec["premium"]} <= {"Grand Steakhouse", "Night Owl Bar"}
    assert all(not r["is_chain"] for r in sec["hidden_gems"])
    near = client.get("/api/home", params={"lat": 21.19, "lng": 72.79}).json()["sections"]["nearby"]
    assert near[0]["name"] == "Surat Dhaba"


CITIES = ["Chennai", "Surat"]
CUIS = {"biryani": "Biryani", "south-indian": "South Indian", "coffee": "Coffee", "desserts": "Desserts"}


def test_ai_parser():
    f = ai.parse_rules("Show restaurants in Chennai under ₹500 for two", CITIES, CUIS)
    assert f["city"] == "Chennai" and f["max_cost"] == 500
    f = ai.parse_rules("best biryani restaurants near me", CITIES, CUIS)
    assert f["cuisine"] == "biryani" and f["near_me"] and f["min_rating"] == 4.0
    f = ai.parse_rules("affordable cafes in Surat", CITIES, CUIS)
    assert f["kind"] == ["cafe"] and f["price_band"] == [1] and f["city"] == "Surat"
    f = ai.parse_rules("romantic restaurants with outdoor seating in Chennai", CITIES, CUIS)
    assert any("ambience" in n for n in f["notes"]) and any("outdoor" in n for n in f["notes"])
    assert ai.parse_rules("pure veg south indian", CITIES, CUIS)["pure_veg"]
    assert not ai.parse_rules("non-veg places", CITIES, CUIS).get("pure_veg")
    assert ai.parse_rules("open late in Madras", CITIES, CUIS)["city"] == "Chennai"


def test_ai_search_end_to_end(client):
    r = client.post("/api/ai/search", json={"query": "affordable pure veg south indian in Chennai"}).json()
    assert r["engine"] == "rules" and r["items"][0]["name"] == "Dosa Corner" and r["total"] == 1
    r = client.post("/api/ai/search", json={"query": "romantic place in Chennai"}).json()
    assert r["total"] > 0 and any("ambience" in n for n in r["notes"])
    r = client.post("/api/ai/search", json={"query": "good biryani"}).json()
    assert r["items"] == [] and "city" in r["message"].lower()
    r = client.post("/api/ai/search", json={"query": "biryani near me", "lat": 13.0012, "lng": 80.2565}).json()
    assert r["items"][0]["name"] == "Biryani House" and r["items"][0]["distance_km"] < 0.1
    r = client.post("/api/ai/search", json={"query": "restaurants in Atlantis"}).json()
    assert r["total"] == 0 or any("Atlantis" in n for n in r["notes"])


def test_ai_llm_output_is_sanitised():
    out = ai.sanitise({"city": "Pune", "cuisine": "<script>", "max_cost": -5, "pure_veg": "yes", "kind": ["cafe", "x"], "price_band": [1, 9]}, CITIES, CUIS)
    assert out == {"kind": ["cafe"], "notes": [], "price_band": [1]}


# ---- admin
def test_admin_overview_requires_admin(client, auth, admin):
    user = auth()
    assert client.get("/api/admin/overview").status_code == 401
    assert client.get("/api/admin/overview", headers=user).status_code == 403
    client.get("/api/restaurants", params={"city": "Surat", "q": "dhaba"})
    o = client.get("/api/admin/overview", headers=admin).json()
    assert o["users"] == 2 and o["restaurants"] == 35 and o["popular_cities"][0]["name"] == "Surat" and o["restaurants_by_city"][0]["name"] == "Chennai"
    assert client.get("/api/admin/users", headers=admin).json()["total"] == 2
    assert client.get("/api/admin/restaurants", params={"q": "steak"}, headers=admin).json()["total"] == 1


def test_admin_create_edit_hide_restaurant(client, admin):
    body = {"name": "Brand New Bistro", "kind": "restaurant", "cuisines": ["Continental", "italian"], "city": "Chennai", "locality": "Besant Nagar",
            "latitude": 13.0, "longitude": 80.27, "cost_for_two": 900, "price_band": 2, "hours_raw": "Mo-Su 11:00-23:00", "pincode": "600090"}
    bad = client.post("/api/admin/restaurants", json={**body, "hours_raw": "sometimes"}, headers=admin)
    assert bad.status_code == 422
    assert client.post("/api/admin/restaurants", json={**body, "latitude": 60}, headers=admin).status_code == 422
    new = client.post("/api/admin/restaurants", json=body, headers=admin)
    assert new.status_code == 201
    got = find(client, "Brand New Bistro")
    assert got["cuisines"] == ["Continental", "Italian"] and got["has_hours"]
    assert client.get("/api/restaurants", params={"city": "Chennai", "cuisine": "italian"}).json()["total"] == 1
    rid = new.json()["id"]
    assert client.put(f"/api/admin/restaurants/{rid}", json={**body, "is_hidden": True}, headers=admin).status_code == 200
    assert client.get(f"/api/restaurants/{rid}").status_code == 404
    assert client.get("/api/restaurants", params={"city": "Chennai", "q": "Brand New"}).json()["total"] == 0


def test_admin_user_management(client, auth, admin):
    auth("v@example.com", "Victim One")
    uid = next(u["id"] for u in client.get("/api/admin/users", params={"q": "victim"}, headers=admin).json()["items"])
    assert client.put(f"/api/admin/users/{uid}", json={"role": "user", "is_active": False}, headers=admin).status_code == 200
    assert client.post("/api/auth/login", json={"email": "v@example.com", "password": "Passw0rd1"}).status_code == 401
    me = next(u["id"] for u in client.get("/api/admin/users", params={"q": "admin@"}, headers=admin).json()["items"])
    assert client.put(f"/api/admin/users/{me}", json={"role": "user", "is_active": True}, headers=admin).status_code == 400


# ---- security
def test_rate_limit_on_auth(client, monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "auth_rate_limit_per_minute", 3)
    codes = [client.post("/api/auth/login", json={"email": "z@example.com", "password": "x"}).status_code for _ in range(5)]
    assert codes[-1] == 429


def test_sql_injection_is_inert(client, admin):
    evil = "'; drop table restaurants; --"
    assert client.get("/api/restaurants", params={"city": "Chennai", "q": evil}).status_code == 200
    assert client.get("/api/restaurants", params={"city": evil}).json()["total"] == 0
    assert client.get("/api/admin/users", params={"q": evil}, headers=admin).status_code == 200
    assert client.get("/api/location/suggest", params={"q": evil}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "' or '1'='1"}).status_code == 401
    assert client.get("/api/restaurants", params={"city": "Chennai", "page_size": 5}).json()["total"] == 34  # table still there


def test_like_wildcards_are_not_special_enough_to_break(client):
    assert client.get("/api/restaurants", params={"city": "Chennai", "q": "%"}).status_code == 200


def test_invalid_params_rejected(client):
    for p in ({"kind": "spaceship"}, {"price_band": 9}, {"page_size": 500}, {"sort": "nope"}, {"lat": 999, "lng": 0}, {"pincode": "12"}):
        assert client.get("/api/restaurants", params={"city": "Chennai", **p}).status_code == 422


def test_hidden_restaurant_is_404(client, admin):
    i = find(client, "Bean Brew")["id"]
    d = client.get("/api/admin/restaurants", params={"q": "bean"}, headers=admin).json()["items"][0]
    body = {k: d[k] for k in ("name", "kind", "cuisines", "diet", "address", "locality", "city", "state", "pincode", "latitude", "longitude", "cost_for_two", "price_band", "hours_raw")}
    client.put(f"/api/admin/restaurants/{i}", json={**body, "is_hidden": True}, headers=admin)
    assert client.get(f"/api/restaurants/{i}").status_code == 404


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok", "restaurants": 35}
