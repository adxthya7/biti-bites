import { Sparkles } from "lucide-react";
import { useState } from "react";
import RestaurantCard from "../components/RestaurantCard";
import { CardSkeleton, ErrorBox, Grid, Page } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useLocationCtx } from "../lib/location";

const EXAMPLES = ["Pure veg South Indian in Chennai under ₹500", "Best biryani near me", "Affordable cafes in Surat", "Open late in Jaipur", "Premium dining in Hyderabad", "Bakeries in Anna Nagar Chennai", "Romantic restaurants in Gurugram"]; // eslint-disable-line
const label = { city: "City", locality: "Area", cuisine: "Cuisine", max_cost: "Budget", min_rating: "Min rating", max_distance: "Distance", open_now: "Open now", open_late: "Open late", pure_veg: "Pure veg", kind: "Type", price_band: "Price band", pincode: "PIN" };
const show = (k, v) => (k === "max_cost" ? `≤ ₹${v}` : k === "min_rating" ? `${v}+` : k === "max_distance" ? `${v} km` : k === "price_band" ? v.map((b) => "₹".repeat(b)).join(" / ") : v === true ? "Yes" : Array.isArray(v) ? v.join(", ") : v);

export default function AiSearch() {
  const loc = useLocationCtx();
  const [q, setQ] = useState(""); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  async function ask(text) {
    if (text.trim().length < 3) return;
    setQ(text); setBusy(true); setErr(""); setRes(null);
    try {
      const { data } = await api.post("/ai/search", { query: text, lat: loc.place.source === "gps" ? loc.place.coords.lat : undefined, lng: loc.place.source === "gps" ? loc.place.coords.lng : undefined, city: loc.place.city });
      setRes(data);
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  }
  const chips = res ? Object.entries(res.filters).filter(([k, v]) => label[k] && (v === true || (Array.isArray(v) ? v.length : v))) : [];
  return (
    <Page title="BITI AI">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="flex items-center justify-center gap-3 text-4xl font-bold text-burgundy"><Sparkles className="text-coral" /> BITI AI</h1>
        <p className="mt-2 text-ink/65">Describe what you’re craving. We turn it into filters and search our listings. Results are never invented, and we tell you when something you asked for isn’t in our data.</p>
        <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="mt-6 flex gap-2">
          <input className="input !py-3.5" aria-label="Ask BITI AI" maxLength={200} placeholder="e.g. pure veg south indian in Chennai under ₹500" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-primary" disabled={busy}>{busy ? "Searching…" : "Ask"}</button>
        </form>
        <div className="mt-4 flex flex-wrap justify-center gap-2">{EXAMPLES.map((x) => <button key={x} className="chip text-xs" onClick={() => ask(x)}>{x}</button>)}</div>
      </div>
      <div className="mt-10">
        {err && <ErrorBox message={err} />}
        {busy && <Grid>{Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />)}</Grid>}
        {res && <>
          {chips.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">Understood as:</span>{chips.map(([k, v]) => <span key={k} className="rounded-full bg-cream px-3 py-1">{label[k]}: <b>{show(k, v)}</b></span>)}</div>}
          <p className="mb-2 text-sm text-ink/65" aria-live="polite">{res.message}</p>
          {res.notes?.length > 0 && <ul className="mb-5 list-disc pl-5 text-sm text-amber-800">{res.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          <Grid>{res.items.map((r) => <RestaurantCard key={r.id} r={r} />)}</Grid>
        </>}
      </div>
    </Page>
  );
}
