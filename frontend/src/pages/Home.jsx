import { motion } from "framer-motion";
import { Search, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CategoryStrip from "../components/CategoryStrip";
import LocationPicker from "../components/LocationPicker";
import RestaurantCard from "../components/RestaurantCard";
import Suggest from "../components/Suggest";
import { CardSkeleton, Empty, ErrorBox, Grid, Page, Section } from "../components/ui";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { num } from "../lib/format";
import { useLocationCtx } from "../lib/location";

const SECTIONS = [
  ["nearby", "Restaurants Near You", "Closest to where you are", "/explore?sort=distance"],
  ["trending", "Trending Restaurants", "Most viewed on BITI BITES", "/explore?sort=popular"],
  ["top_rated", "Top-Rated Restaurants", "Rated by BITI BITES members", "/top-rated"],
  ["recommended", "Recommended for You", "Complete listings, tuned to your tastes once you set them", "/explore"],
  ["budget", "Budget-Friendly Restaurants", "Price band ₹", "/explore?price_band=1"],
  ["premium", "Premium Dining", "Price band ₹₹₹ and above", "/explore?price_band=3&price_band=4"],
  ["hidden_gems", "Hidden Gems", "Independent places with complete listings, not chains", "/explore?independent=1&min_quality=8"],
  ["recent", "Recently Added Restaurants", "Newest on BITI BITES", "/explore?sort=recent"],
];
const FAQ = (s, cities) => [
  ["How many restaurants are listed?", `${num(s.restaurants)} restaurants across ${s.cities} cities: ${cities.slice(0, 5).map((c) => c.name).join(", ")} and more. ${num(s.with_hours)} have opening hours and ${num(s.with_cost)} have a cost for two.`],
  ["Can I book a table here?", "BITI BITES doesn’t take reservations. Where a restaurant’s Swiggy or Zomato listing has been verified by our team, we link straight to it. Otherwise the button says so and opens a search."],
  ["Where do the ratings come from?", "Ratings are from BITI BITES members who have reviewed the restaurant. Many listings have none yet; we never invent ratings."],
  ["How do you decide “Hidden Gems”?", "Independent (non-chain) restaurants whose listing is complete: hours, cost, cuisines and address."],
  ["Where does the data come from?", "Listings come from IndiaRestros and OpenStreetMap contributors. See Data sources in the footer. Details can go out of date, so check with the restaurant."],
];

function Plate() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      <defs><radialGradient id="g" cx="40%" cy="35%"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#f3e3d3" /></radialGradient></defs>
      <circle cx="200" cy="210" r="170" fill="#8B1538" opacity=".14" />
      <circle cx="200" cy="200" r="150" fill="url(#g)" stroke="#8B1538" strokeWidth="6" />
      <circle cx="200" cy="200" r="104" fill="#F26B5B" opacity=".9" />
      <circle cx="200" cy="200" r="104" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
      {[[160, 170], [230, 160], [200, 230], [150, 235], [250, 225]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={14 - i} fill={i % 2 ? "#FFF8F0" : "#8B1538"} />)}
      <path d="M345 70v90M330 70v35a15 15 0 0 0 30 0V70" stroke="#8B1538" strokeWidth="7" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function Home() {
  const loc = useLocationCtx();
  const { user } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [when, setWhen] = useState({ open_now: false, open_late: false });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [meta, setMeta] = useState({ cuisines: [], kinds: [] });
  const [stats, setStats] = useState(null);
  const key = JSON.stringify(loc.params);

  const load = useCallback(() => {
    if (!loc.place.city && !loc.place.coords) return;
    setData(null); setError("");
    get("/home", loc.place.source === "gps" ? loc.params : { city: loc.place.city }).then(setData).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, user?.id]);
  useEffect(load, [load]);
  useEffect(() => { get("/cuisines").then(setMeta).catch(() => {}); get("/stats").then(setStats).catch(() => {}); }, []);

  const search = (text) => {
    const p = new URLSearchParams();
    if (text?.trim()) p.set("q", text.trim());
    if (when.open_now) p.set("open_now", "1");
    if (when.open_late) p.set("open_late", "1");
    nav(`/explore?${p}`);
  };
  const pick = (s) => (s.type === "restaurant" ? nav(`/restaurants/${s.id}`) : nav(`/explore?locality=${encodeURIComponent(s.text)}&city=${encodeURIComponent(s.city)}`));

  return (
    <Page>
      <section className="relative overflow-hidden rounded-4xl bg-cream px-6 py-12 sm:px-12 lg:py-16">
        <div className="relative z-10 max-w-2xl">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-bold leading-tight text-burgundy sm:text-5xl lg:text-6xl">Discover the Best Restaurants Around You.</motion.h1>
          <p className="mt-4 max-w-xl text-lg text-ink/70">Explore India’s finest restaurants, discover amazing cuisines and find the perfect place for your next dining experience.</p>
          <form role="search" onSubmit={(e) => { e.preventDefault(); search(q); }} className="mt-8 flex flex-col gap-3 rounded-3xl bg-white p-3 shadow-lift sm:flex-row sm:items-center">
            <LocationPicker variant="field" className="border border-ink/10 sm:w-56 sm:shrink-0" />
            <Suggest className="flex-1" value={q} onChange={setQ} onPick={pick} onSubmit={search} kind="all" city={loc.place.city} placeholder="Search restaurants or cuisines" inputProps={{ "aria-label": "Search restaurants", className: "input pl-11 border-transparent" }} />
            <button className="btn btn-primary py-3"><Search size={16} /> Search</button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="When">
            <button type="button" className="chip" aria-pressed={when.open_now} onClick={() => setWhen((w) => ({ ...w, open_now: !w.open_now }))}>Open now</button>
            <button type="button" className="chip" aria-pressed={when.open_late} onClick={() => setWhen((w) => ({ ...w, open_late: !w.open_late }))}>Open late</button>
          </div>
          <Link to="/ai" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-burgundy hover:underline"><Sparkles size={16} /> Or ask BITI AI, like “pure veg south indian in Chennai under ₹500”</Link>
        </div>
        <div className="absolute -right-10 top-1/2 hidden h-[26rem] w-[26rem] -translate-y-1/2 md:block lg:right-8"><Plate /></div>
      </section>

      {stats && (
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Catalog at a glance">
          {[["Restaurants", stats.restaurants], ["Cities", stats.cities], ["Pure veg", stats.pure_veg], ["With opening hours", stats.with_hours], ["With cost for two", stats.with_cost]].map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-white p-4 text-center shadow-card"><dd className="font-display text-2xl font-bold text-burgundy">{num(v)}</dd><dt className="text-xs text-ink/60">{l}</dt></div>
          ))}
        </dl>
      )}

      <div className="mt-6"><CategoryStrip kinds={meta.kinds} cuisines={meta.cuisines} city={loc.place.source === "manual" ? loc.place.city : undefined} /></div>

      <Section title="Popular Cities" subtitle="Tap a city to browse all its restaurants" to="/cities">
        <div className="flex gap-3 overflow-x-auto pb-2">
          {loc.cities.map((c) => (
            <Link key={c.name} to={`/explore?city=${encodeURIComponent(c.name)}`} className="shrink-0 rounded-2xl bg-white px-6 py-4 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <span className="block font-display text-lg font-semibold hover:text-burgundy">{c.name}</span><span className="text-xs text-ink/55">{num(c.count)} restaurants</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section title="Explore by Cuisine" to="/cuisines">
        <div className="flex flex-wrap gap-2">{meta.cuisines.slice(0, 18).map((c) => <Link key={c.slug} className="chip text-base" to={`/explore?cuisine=${c.slug}`}>{c.name}</Link>)}</div>
      </Section>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <Grid>{Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />)}</Grid>}
      {data && SECTIONS.map(([k, title, sub, to]) => {
        const items = data.sections[k];
        if (k === "nearby" && loc.place.source !== "gps") return (
          <Section key={k} title={title} subtitle={sub}><Empty title="Share your location to see nearby places" text="We only use it to find restaurants close to you." action={<button className="btn btn-primary" onClick={loc.detect}>Use my location</button>} /></Section>
        );
        if (!items.length) return null;
        return <Section key={k} title={title} subtitle={sub} to={to}><Grid>{items.slice(0, 4).map((r) => <RestaurantCard key={r.id} r={r} />)}</Grid></Section>;
      })}
      {data && data.sections.top_rated.length === 0 && (
        <Section title="Top-Rated Restaurants" subtitle="Rated by BITI BITES members"><Empty title="No member ratings yet" text="Be the first: open a restaurant you’ve visited and write a review." action={<Link to="/explore" className="btn btn-primary">Find a restaurant</Link>} /></Section>
      )}
      {data && <p className="mt-2 text-center text-xs text-ink/50">{data.city ? `Showing ${data.city}.` : "Showing places near you."} Listings from IndiaRestros and OpenStreetMap contributors.</p>}

      {stats && (
        <section className="mt-12 rounded-4xl bg-white p-6 shadow-card sm:p-10" aria-labelledby="faq">
          <h2 id="faq" className="mb-4 text-2xl font-semibold">Questions foodies ask</h2>
          <div className="divide-y divide-ink/10">
            {FAQ(stats, loc.cities).map(([q2, a]) => <details key={q2} className="group py-3"><summary className="cursor-pointer list-none font-semibold marker:hidden">{q2}</summary><p className="mt-2 text-sm text-ink/70">{a}</p></details>)}
          </div>
        </section>
      )}
    </Page>
  );
}
