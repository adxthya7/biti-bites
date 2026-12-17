"""Builds a small catalog CSV with deliberately dirty rows to exercise the importer."""
import csv

HEAD = ["id", "name", "kind", "cuisines", "diet", "locality", "city", "state", "pincode", "address", "lat", "lon", "hours",
        "cost_for_two", "price_band", "menu_items", "url"]


def row(i, name, kind="restaurant", cuisines="", diet="", locality="Anna Nagar", city="Chennai", pin="600040", address="1 Main Rd",
        lat=13.05, lon=80.25, hours="", cost="", band="", menu="", url=None):
    return dict(zip(HEAD, [i, name, kind, cuisines, diet, locality, city, "Tamil Nadu", pin, address, lat, lon, hours, cost, band, menu,
                           url or f"https://indiarestros.com/r/{i.lower()}"]))


def rows():
    r = [
        row("IRR-DOSA", "Dosa Corner", "restaurant", "south-indian", "pure-veg", "Anna Nagar", lat=13.0850, lon=80.2101, hours="Mo-Su 07:00-23:00", cost="300", band="1", menu="12"),
        row("IRR-STEAK", "Grand Steakhouse", "restaurant", "continental; american", "", "T Nagar", pin="600017", lat=13.0418, lon=80.2341, hours="Mo-Su 12:00-23:59", cost="2500", band="4"),
        row("IRR-BEAN", "Bean Brew", "cafe", "coffee; desserts", "", "T Nagar", pin="600017", lat=13.0430, lon=80.2400, hours="24/7", cost="500", band="2", menu="5"),
        row("IRR-BIRY", "Biryani House", "restaurant", "biryani; mughlai", "", "Adyar", pin="600020", lat=13.0012, lon=80.2565, hours="Mo-Sa 10:00-16:00; Su off", cost="400", band="2"),
        row("IRR-BAR", "Night Owl Bar", "bar", "bar-food", "", "T Nagar", pin="600017", lat=13.0440, lon=80.2330, hours="Mo-Su 18:00-02:00", cost="1500", band="3"),
        row("IRR-SWEET", "Mamata Sweets", "sweets", "desserts", "pure-veg", "Anna Nagar", lat=13.0860, lon=80.2110, cost="200", band="1"),
        row("IRR-MCD1", "McDonald's", "sweets", "american", "", "T Nagar", pin="600017", lat=13.04180, lon=80.23420, hours="Mo-Su 08:00-23:00", cost="400", band="2"),
        row("IRR-MCD2", "McDonald's", "fast-food", "american; burgers", "", "T Nagar", pin="600017", lat=13.04181, lon=80.23421),
        row("IRR-MCD3", "McDonalds", "restaurant", "american", "", "T Nagar", pin="600017", lat=13.04179, lon=80.23419),
        row("IRR-NOHOURS", "Plain Eatery", "dhaba", "", "", "", pin="", address="", lat=13.0700, lon=80.2500),
        row("IRR-GARBAGE", "Odd Hours Place", "restaurant", "chinese", "", "Adyar", pin="600020", lat=13.0020, lon=80.2570, hours="whenever we feel like it"),
        # rows that must be rejected
        row("IRR-FAR", "Far Away Cafe", "cafe", "coffee", "", "Banjara Hills", lat=17.4, lon=78.4),
        row("IRR-NOCITY", "No City Place", city=""),
        row("IRR-BADCOORD", "Nowhere Place", lat="", lon=""),
        row("IRR-OVERSEAS", "Overseas Place", lat=51.5, lon=-0.12),
        row("IRR-BADKIND", "Weird Kind", kind="spaceship"),
        # Surat
        row("IRR-SURAT", "Surat Dhaba", "dhaba", "north-indian; gujarati", "", "Adajan", city="Surat", pin="395009", lat=21.19, lon=72.79, hours="Mo-Su 10:00-23:00", cost="600", band="2"),
    ]
    r[-1]["state"] = "Gujarat"
    for n in range(5):  # a chain: same name 5 times in one city
        r.append(row(f"IRR-CHAIN{n}", "Chain Coffee", "cafe", "coffee", "", "Adyar", pin="600020", lat=13.00 + n * 0.01, lon=80.25 + n * 0.01, hours="Mo-Su 08:00-22:00", cost="300", band="1"))
    for n in range(20):  # filler so Chennai has a reliable centre
        r.append(row(f"IRR-FILL{n}", f"Filler Kitchen {n}", "restaurant", "north-indian", "", "Mylapore", pin="600004", lat=13.03 + n * 0.002, lon=80.26))
    return r


def write(path):
    with open(path, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=HEAD)
        w.writeheader()
        w.writerows(rows())
