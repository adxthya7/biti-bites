import { motion } from "framer-motion";
import { BookOpen, MapPin, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { km, openLabel, rupees } from "../lib/format";
import FavouriteButton from "./FavouriteButton";
import FoodTile from "./FoodTile";

export default function RestaurantCard({ r, onFavChange }) {
  const open = openLabel(r.open_now);
  const place = [r.locality, r.city].filter(Boolean).join(", ");
  return (
    <motion.article whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="group relative overflow-hidden rounded-3xl bg-white shadow-card hover:shadow-lift">
      <Link to={`/restaurants/${r.id}`} className="block" aria-label={`${r.name}, ${r.kind_label}, ${place}`}>
        <div className="relative h-40 overflow-hidden bg-cream">
          {r.images?.[0] ? <img src={r.images[0]} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            : <FoodTile r={r} className="h-full w-full transition duration-500 group-hover:scale-105" />}
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-burgundy">{r.kind_label}</span>
          {open && <span className={`absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold ${open.cls}`}>{open.text}</span>}
          {r.pure_veg && <span className="absolute bottom-3 right-3 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">Pure veg</span>}
        </div>
        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-lg font-semibold">{r.name}</h3>
            {r.rating != null && <span className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-2 py-0.5 text-sm font-bold text-white" title={`${r.rating_count} member reviews`}>{r.rating.toFixed(1)}<Star size={12} className="fill-white" aria-hidden /></span>}
          </div>
          {r.cuisines.length > 0 && <ul className="flex flex-wrap gap-1.5">{r.cuisines.slice(0, 3).map((c) => <li key={c} className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-medium">{c}</li>)}{r.cuisines.length > 3 && <li className="text-xs text-ink/50">+{r.cuisines.length - 3}</li>}</ul>}
          <div className="flex items-center justify-between text-sm text-ink/70">
            <span className="font-semibold text-burgundy" title="Price band">{r.price_symbol || ""}</span>
            <span>{r.cost_for_two ? `≈ ${rupees(r.cost_for_two)} for two` : "Cost not listed"}</span>
          </div>
          <p className="flex items-center gap-1 text-sm text-ink/60"><MapPin size={14} className="shrink-0" aria-hidden /><span className="line-clamp-1">{place}</span>{r.distance_km != null && <span className="ml-auto shrink-0 font-semibold text-burgundy">{km(r.distance_km)}</span>}</p>
          {r.menu_count > 0 && <p className="flex items-center gap-1 text-xs text-ink/55"><BookOpen size={12} aria-hidden /> {r.menu_count} menu items listed</p>}
        </div>
      </Link>
      <FavouriteButton id={r.id} initial={r.is_favourite} onChange={(v) => onFavChange?.(r.id, v)} className="absolute right-3 top-3" />
    </motion.article>
  );
}
