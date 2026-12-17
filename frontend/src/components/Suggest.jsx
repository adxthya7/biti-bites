import { Loader2, MapPin, Search, Store } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { get } from "../lib/api";

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Debounced suggestions from our own catalog. onPick(suggestion) is called with {type, id?, text, city, latitude?, longitude?}. */
export default function Suggest({ value, onChange, onPick, onSubmit, kind = "all", city, placeholder, className = "", icon = true, inputProps }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);
  const debounced = useDebounced(value);
  const listId = useId();

  useEffect(() => {
    if (debounced.trim().length < 2 || !open) { setItems([]); return; }
    let stale = false;
    setBusy(true);
    get("/location/suggest", { q: debounced.trim(), kind, city })
      .then((d) => !stale && setItems(d)).catch(() => !stale && setItems([])).finally(() => !stale && setBusy(false));
    return () => { stale = true; };
  }, [debounced, kind, city, open]);

  const pick = (s) => { setOpen(false); setItems([]); onPick?.(s); };
  function onKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter") { e.preventDefault(); active >= 0 && items[active] ? pick(items[active]) : (setOpen(false), onSubmit?.(value)); }
  }
  return (
    <div className={`relative ${className}`}>
      {icon && <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" aria-hidden />}
      <input role="combobox" aria-expanded={open && items.length > 0} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        value={value} placeholder={placeholder} onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={onKey} onBlur={() => setTimeout(() => setOpen(false), 150)} onFocus={() => setOpen(true)}
        className={`input ${icon ? "pl-11" : ""}`} {...inputProps} />
      {busy && <Loader2 size={16} className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-ink/40" aria-label="Loading suggestions" />}
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-40 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-ink/10 bg-white py-2 text-left shadow-lift">
          {items.map((s, i) => (
            <li key={`${s.type}-${s.id || s.text}-${s.city}`} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(s); }}
              className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm ${i === active ? "bg-cream" : "hover:bg-cream"}`}>
              {s.type === "locality" ? <MapPin size={14} className="shrink-0 text-coral" aria-hidden /> : <Store size={14} className="shrink-0 text-burgundy" aria-hidden />}
              <span><span className="font-semibold">{s.text}</span> <span className="text-ink/55">{s.secondary}</span></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
