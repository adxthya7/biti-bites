import { Link } from "react-router-dom";

const QUICK = [["Open now", "open_now=1"], ["Open late", "open_late=1"], ["Pure veg", "pure_veg=1"], ["Budget ₹", "price_band=1"], ["Premium ₹₹₹+", "price_band=3&price_band=4"]];

/** Horizontal strip of shortcuts into Explore, like a category bar. */
export default function CategoryStrip({ kinds = [], cuisines = [], city }) {
  const c = city ? `&city=${encodeURIComponent(city)}` : "";
  const chip = "chip shrink-0 whitespace-nowrap";
  return (
    <nav aria-label="Categories" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-2 pb-2">
        {QUICK.map(([l, q]) => <li key={l}><Link className={`${chip} !border-coral/40 !bg-cream`} to={`/explore?${q}${c}`}>{l}</Link></li>)}
        {kinds.map((k) => <li key={k.slug}><Link className={chip} to={`/explore?kind=${k.slug}${c}`}>{k.name}</Link></li>)}
        {cuisines.slice(0, 14).map((k) => <li key={k.slug}><Link className={chip} to={`/explore?cuisine=${k.slug}${c}`}>{k.name}</Link></li>)}
      </ul>
    </nav>
  );
}
