import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

export const SORTS = [["recommended", "Recommended"], ["rating", "Highest rated"], ["reviews", "Most reviewed"], ["distance", "Nearest first"], ["price_low", "Lowest price"], ["price_high", "Highest price"], ["popular", "Most popular"]];
const RATINGS = [["", "Any"], ["3", "3.0+"], ["4", "4.0+"], ["4.5", "4.5+"]];
const COSTS = [["", "Any", ""], ["", "Under ₹300", "300"], ["300", "₹300 – ₹600", "600"], ["600", "₹600 – ₹1,000", "1000"], ["1000", "₹1,000+", ""]];
const DISTANCES = ["", "1", "3", "5", "10"];
const BANDS = [["1", "₹"], ["2", "₹₹"], ["3", "₹₹₹"], ["4", "₹₹₹₹"]];
const TOGGLES = [["open_now", "Open now"], ["open_late", "Open late (past 11 PM)"], ["pure_veg", "Pure veg"], ["independent", "Independent (not a chain)"]];

function Group({ title, children }) { return <fieldset className="border-b border-ink/10 pb-4"><legend className="mb-2.5 text-sm font-bold">{title}</legend><div className="flex flex-wrap gap-2">{children}</div></fieldset>; }

export default function FilterPanel({ values, cuisines, kinds, hasCoords, onChange, onReset }) {
  const [open, setOpen] = useState(false);
  const arr = (k) => values[k] || [];
  const toggleIn = (k, v) => onChange({ [k]: arr(k).includes(v) ? arr(k).filter((x) => x !== v) : [...arr(k), v] });
  const body = (
    <div className="space-y-4">
      <Group title="Type of place">{kinds.map((k) => <button key={k.slug} className="chip" aria-pressed={arr("kind").includes(k.slug)} onClick={() => toggleIn("kind", k.slug)}>{k.name}</button>)}</Group>
      <Group title="Cuisine">
        <button className="chip" aria-pressed={!values.cuisine} onClick={() => onChange({ cuisine: "" })}>All</button>
        {cuisines.slice(0, 24).map((c) => <button key={c.slug} className="chip" aria-pressed={values.cuisine === c.slug} onClick={() => onChange({ cuisine: c.slug })}>{c.name}</button>)}
      </Group>
      <Group title="Price band">{BANDS.map(([v, l]) => <button key={v} className="chip" aria-pressed={arr("price_band").includes(v)} aria-label={`Price band ${l}`} onClick={() => toggleIn("price_band", v)}>{l}</button>)}</Group>
      <Group title="Cost for two">{COSTS.map(([lo, l, hi]) => <button key={l} className="chip" aria-pressed={(values.min_cost || "") === lo && (values.max_cost || "") === hi} onClick={() => onChange({ min_cost: lo, max_cost: hi })}>{l}</button>)}</Group>
      <Group title="Member rating">{RATINGS.map(([v, l]) => <button key={l} className="chip" aria-pressed={(values.min_rating || "") === v} onClick={() => onChange({ min_rating: v })}>{l}</button>)}</Group>
      <Group title="Distance">
        {hasCoords ? DISTANCES.map((d) => <button key={d} className="chip" aria-pressed={(values.max_distance || "") === d} onClick={() => onChange({ max_distance: d })}>{d ? `Within ${d} km` : "Any"}</button>)
          : <p className="text-xs text-ink/60">Share your location or choose a locality to filter by distance.</p>}
      </Group>
      <Group title="More">{TOGGLES.map(([k, l]) => <button key={k} className="chip" aria-pressed={values[k] === "1"} onClick={() => onChange({ [k]: values[k] === "1" ? "" : "1" })}>{l}</button>)}</Group>
      <button className="text-sm font-semibold text-burgundy hover:underline" onClick={onReset}>Clear all filters</button>
    </div>
  );
  return (
    <>
      <button className="btn btn-ghost lg:hidden" onClick={() => setOpen(true)}><SlidersHorizontal size={16} /> Filters</button>
      <aside className="hidden lg:block" aria-label="Filters">{body}</aside>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-paper lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="flex items-center justify-between border-b border-ink/10 p-4"><h2 className="text-xl font-semibold">Filters</h2><button aria-label="Close filters" onClick={() => setOpen(false)}><X /></button></div>
          <div className="flex-1 overflow-auto p-4">{body}</div>
          <div className="border-t border-ink/10 p-4"><button className="btn btn-primary w-full" onClick={() => setOpen(false)}>Show results</button></div>
        </div>
      )}
    </>
  );
}
