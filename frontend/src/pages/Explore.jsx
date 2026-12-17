import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import FilterPanel, { SORTS } from "../components/FilterPanel";
import RestaurantCard from "../components/RestaurantCard";
import Suggest from "../components/Suggest";
import { CardSkeleton, Empty, ErrorBox, Grid, Page, Pagination } from "../components/ui";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { num } from "../lib/format";
import { useLocationCtx } from "../lib/location";
import { useNavigate } from "react-router-dom";

const ARRAYS = ["kind", "price_band"];
const API_KEYS = ["q", "cuisine", "min_rating", "min_cost", "max_cost", "max_distance", "open_now", "open_late", "pure_veg", "independent", "min_quality", "kind", "price_band", "sort", "page", "pincode", "locality"];

export default function Explore({ mode = "explore" }) {
  const [sp, setSp] = useSearchParams();
  const loc = useLocationCtx();
  const { user } = useAuth();
  const nav = useNavigate();
  const [meta, setMeta] = useState({ cuisines: [], kinds: [] });
  const [res, setRes] = useState(null);
  const [error, setError] = useState("");
  const [qText, setQText] = useState(sp.get("q") || "");
  const topRated = mode === "top-rated";

  const values = useMemo(() => ({ ...Object.fromEntries(sp.entries()), kind: sp.getAll("kind"), price_band: sp.getAll("price_band") }), [sp]);

  // City in the URL wins; otherwise the chosen location.
  const where = useMemo(() => {
    if (values.city) return { city: values.city };
    return loc.params;
  }, [values.city, loc.params]);
  const hasCoords = !!(where.lat != null);

  const apiParams = useMemo(() => {
    const p = {};
    API_KEYS.forEach((k) => { if (values[k] != null && values[k] !== "" && !(Array.isArray(values[k]) && !values[k].length)) p[k] = values[k]; });
    if (!hasCoords) delete p.max_distance;
    if (!p.sort && topRated) p.sort = "rating";
    return { ...where, ...p, locality: values.locality || (values.city ? undefined : where.locality) };
  }, [values, where, hasCoords, topRated]);
  const paramKey = JSON.stringify(apiParams);

  useEffect(() => { get("/cuisines").then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    if (!apiParams.city && apiParams.lat == null && !apiParams.q && !apiParams.cuisine) { setRes({ items: [], total: 0, pages: 1, page: 1, needsPlace: true }); return; }
    let stale = false;
    setRes(null); setError("");
    get(topRated ? "/restaurants/top-rated" : "/restaurants", apiParams)
      .then((d) => !stale && setRes(d)).catch((e) => !stale && setError(errorMessage(e)));
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramKey, user?.id, topRated]);

  const update = (patch, keepPage = false) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => {
      next.delete(k);
      if (ARRAYS.includes(k)) v.forEach((x) => next.append(k, x));
      else if (v !== "" && v != null) next.set(k, v);
    });
    if (!keepPage) next.delete("page");
    setSp(next, { replace: true });
  };
  const reset = () => { const n = new URLSearchParams(); ["q", "city"].forEach((k) => sp.get(k) && n.set(k, sp.get(k))); setSp(n); };
  const pick = (s) => (s.type === "restaurant" ? nav(`/restaurants/${s.id}`) : update({ locality: s.text, city: s.city }));

  const cityName = values.city || loc.place.city;
  const heading = topRated ? "Top-Rated Restaurants" : values.q ? `Results for “${values.q}”` : values.cuisine ? `${meta.cuisines.find((c) => c.slug === values.cuisine)?.name || "Cuisine"} restaurants` : "Explore Restaurants";
  const sub = values.locality ? `in ${values.locality}, ${values.city || loc.place.city}` : values.city ? `in ${values.city}` : loc.place.source === "gps" ? "near you" : cityName ? `in ${cityName}` : "Choose a location to begin";

  return (
    <Page title={heading}>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink/55"><a href="/" className="hover:underline">Home</a> › <span>{topRated ? "Top rated" : "Restaurants"}</span>{cityName && <> › <span>{cityName}</span></>}</nav>
      <div className="mb-6">
        <h1 className="text-3xl font-bold sm:text-4xl">{heading}</h1>
        <p className="mt-1 text-sm text-ink/60">{sub}</p>
        {topRated && <p className="mt-1 text-sm text-ink/60">Only restaurants that BITI BITES members have reviewed are ranked here.</p>}
        <form role="search" className="mt-4 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); update({ q: qText.trim() }); }}>
          <Suggest className="flex-1" value={qText} onChange={setQText} onPick={pick} onSubmit={(t) => update({ q: t.trim() })} city={cityName} placeholder="Search by name, cuisine, locality or PIN code" inputProps={{ "aria-label": "Search restaurants" }} />
          <button className="btn btn-primary">Search</button>
        </form>
      </div>
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <div><FilterPanel values={values} cuisines={meta.cuisines} kinds={meta.kinds} hasCoords={hasCoords} onChange={update} onReset={reset} /></div>
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-sm text-ink/60" aria-live="polite">{res && !res.needsPlace ? `${num(res.total)} restaurant${res.total === 1 ? "" : "s"}` : ""}</p>
            <label className="flex items-center gap-2 text-sm font-medium">Sort by
              <select className="input !w-auto !py-2" value={values.sort || (topRated ? "rating" : "recommended")} onChange={(e) => update({ sort: e.target.value })}>
                {SORTS.map(([v, l]) => <option key={v} value={v} disabled={v === "distance" && !hasCoords}>{l}</option>)}
              </select>
            </label>
          </div>
          {error && <ErrorBox message={error} onRetry={() => setSp(new URLSearchParams(sp))} />}
          {!res && !error && <Grid className="xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}</Grid>}
          {res?.needsPlace && <Empty title="Where are you eating?" text="Pick a city, share your location or search above." />}
          {res && !res.needsPlace && !res.items.length && (topRated
            ? <Empty title="No member ratings here yet" text="Restaurants appear once members review them. Open one you’ve visited and write the first review." />
            : <Empty title="No restaurants match" text="Try removing a filter, or search a different area. We currently cover only the cities listed on the Cities page." action={<button className="btn btn-primary" onClick={reset}>Clear filters</button>} />)}
          {res?.items.length > 0 && <>
            <Grid className="xl:grid-cols-3">{res.items.map((r) => <RestaurantCard key={r.id} r={r} />)}</Grid>
            <Pagination page={res.page} pages={res.pages} onChange={(p) => { update({ page: p }, true); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
          </>}
        </div>
      </div>
    </Page>
  );
}
