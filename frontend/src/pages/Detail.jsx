import { BookOpen, Clock, ExternalLink, MapPin, Navigation, Share2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import FavouriteButton from "../components/FavouriteButton";
import FoodTile from "../components/FoodTile";
import Reviews from "../components/Reviews";
import { useToast } from "../components/Toast";
import { ErrorBox, Page, Skeleton, Stars } from "../components/ui";
import { errorMessage, get } from "../lib/api";
import { km, openLabel, rupees, shareUrl } from "../lib/format";
import { useLocationCtx } from "../lib/location";

export default function Detail() {
  const { id } = useParams();
  const loc = useLocationCtx();
  const toast = useToast();
  const [r, setR] = useState(null);
  const [error, setError] = useState("");
  const [shot, setShot] = useState(0);
  const coords = loc.place.coords;

  const load = useCallback(() => {
    setR(null); setError("");
    get(`/restaurants/${id}`, coords ? { lat: coords.lat, lng: coords.lng } : {}).then(setR).catch((e) => setError(errorMessage(e)));
  }, [id, coords?.lat, coords?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);

  async function share() {
    const data = { title: r.name, text: `${r.name} on BITI BITES`, url: shareUrl(r.id) };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast("Link copied"); }
    } catch (e) { if (e.name !== "AbortError") toast("Couldn't share. Copy the address bar link instead.", "error"); }
  }

  if (error) return <Page title="Restaurant"><ErrorBox message={error} onRetry={load} /></Page>;
  if (!r) return <Page><Skeleton className="h-56 w-full rounded-4xl" /><Skeleton className="mt-6 h-10 w-1/2" /><Skeleton className="mt-3 h-5 w-1/3" /></Page>;

  const open = openLabel(r.open_now);
  const booking = r.links.booking;
  const [w, s, e, n] = r.map_bbox;
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${w},${s},${e},${n}&layer=mapnik&marker=${r.latitude},${r.longitude}`;
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Kolkata" });

  return (
    <Page title={`${r.name}, ${r.city}`}>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink/55"><Link to="/" className="hover:underline">Home</Link> › <Link to={`/explore?city=${encodeURIComponent(r.city)}`} className="hover:underline">{r.city}</Link> › <span>{r.name}</span></nav>
      <div className="relative h-56 overflow-hidden rounded-4xl bg-cream sm:h-72">
        {r.images[shot] ? <img src={r.images[shot]} alt={`${r.name}, photo ${shot + 1}`} className="h-full w-full object-cover" /> : <FoodTile r={r} className="h-full w-full" />}
        {r.images.length > 1 && <div className="absolute bottom-3 left-3 flex gap-2" aria-label="Image gallery">{r.images.map((u, i) => <button key={u} onClick={() => setShot(i)} aria-label={`Show photo ${i + 1}`} className={`h-12 w-12 overflow-hidden rounded-xl ring-2 ${i === shot ? "ring-burgundy" : "ring-white"}`}><img src={u} alt="" className="h-full w-full object-cover" /></button>)}</div>}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold sm:text-4xl">{r.name}</h1>
              <p className="mt-1 text-ink/65">{[r.kind_label, ...r.cuisines].join(" · ")}</p>
            </div>
            <div className="flex gap-2">
              <FavouriteButton id={r.id} initial={r.is_favourite} label className="border border-ink/15" />
              <button className="btn btn-ghost" onClick={share}><Share2 size={16} /> Share</button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {r.rating != null ? <span className="flex items-center gap-2"><Stars value={r.rating} /><b>{r.rating.toFixed(1)}</b><span className="text-ink/60">({r.rating_count} member review{r.rating_count > 1 ? "s" : ""})</span></span> : <span className="text-ink/55">No member ratings yet</span>}
            {r.price_symbol && <span className="font-semibold text-burgundy" title="Price band">{r.price_symbol}</span>}
            {r.cost_for_two && <span>≈ <b>{rupees(r.cost_for_two)}</b> for two</span>}
            {open && <span className={`rounded-full px-2.5 py-1 font-semibold ${open.cls}`}>{open.text}</span>}
            {r.pure_veg && <span className="rounded-full bg-emerald-600 px-2.5 py-1 font-semibold text-white">Pure veg</span>}
            {r.distance_km != null && <span className="font-semibold text-burgundy">{km(r.distance_km)} away</span>}
          </div>

          <dl className="mt-6 grid gap-4 rounded-3xl bg-white p-5 shadow-card sm:grid-cols-2">
            <div className="flex gap-3"><MapPin className="mt-0.5 shrink-0 text-coral" size={18} aria-hidden /><div><dt className="text-xs font-bold uppercase text-ink/50">Address</dt><dd className="text-sm">{r.address || "Address not listed"}<span className="block text-ink/60">{[r.locality, r.city, r.state, r.pincode].filter(Boolean).join(", ")}</span></dd></div></div>
            {r.menu_count > 0 && <div className="flex gap-3"><BookOpen className="mt-0.5 shrink-0 text-coral" size={18} aria-hidden /><div><dt className="text-xs font-bold uppercase text-ink/50">Menu</dt><dd className="text-sm">{r.menu_count} items listed at the source</dd></div></div>}
            <div className="flex gap-3 sm:col-span-2"><Clock className="mt-0.5 shrink-0 text-coral" size={18} aria-hidden /><div className="w-full"><dt className="text-xs font-bold uppercase text-ink/50">Opening hours</dt>
              <dd>{r.hours.length ? <ul className="mt-1 grid gap-x-8 text-sm sm:grid-cols-2">{r.hours.map((h) => <li key={h.day} className={`flex justify-between gap-4 ${h.day === today ? "font-bold text-burgundy" : ""}`}><span>{h.day}</span><span>{h.hours}</span></li>)}</ul> : <p className="text-sm text-ink/60">Opening hours aren’t listed. Please call or check before visiting.</p>}</dd></div></div>
          </dl>

          <section className="mt-6" aria-labelledby="loc"><h2 id="loc" className="mb-3 text-xl font-semibold">Location</h2>
            <iframe title={`Map showing ${r.name}`} src={mapSrc} loading="lazy" className="h-72 w-full rounded-3xl border-0" />
            <p className="mt-1 text-xs text-ink/55">Map © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></p>
          </section>

          <section className="mt-6 rounded-3xl bg-cream p-5 text-sm" aria-label="Data source">
            <p><b>About this listing.</b> Details can be out of date, so check with the restaurant before you go. Listing data from IndiaRestros{r.source_url && <> (<a className="inline-flex items-center gap-1 font-semibold text-burgundy underline" href={r.source_url} target="_blank" rel="noopener noreferrer">view source listing <ExternalLink size={12} /></a>)</>} and © OpenStreetMap contributors.</p>
          </section>

          <Reviews restaurantId={r.id} />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Book or get directions">
          <div className="rounded-4xl bg-white p-5 shadow-card">
            <h2 className="mb-1 text-xl font-semibold">Plan your visit</h2>
            <p className="mb-4 text-sm text-ink/60">Bookings are completed on the partner’s site or app.</p>
            <div className="space-y-3">
              {booking.map((b) => (
                <div key={b.platform}>
                  <a href={b.url} target="_blank" rel="noopener noreferrer" data-testid={`link-${b.platform}`} className={`btn w-full py-3.5 ${b.platform === "swiggy" ? "bg-[#fc8019] text-white hover:brightness-95" : "bg-[#cb202d] text-white hover:brightness-95"}`}>{b.label.toUpperCase()}</a>
                  <p className="mt-1 text-center text-xs text-ink/55">{b.verified ? (b.supports_booking ? "Verified listing with booking" : "Verified listing") : "Not verified: opens a search for this restaurant"}</p>
                </div>
              ))}
              {r.links.directions && <a href={r.links.directions} target="_blank" rel="noopener noreferrer" data-testid="link-directions" className="btn btn-primary w-full py-3.5"><Navigation size={16} /> GET DIRECTIONS</a>}
            </div>
          </div>
        </aside>
      </div>
    </Page>
  );
}
