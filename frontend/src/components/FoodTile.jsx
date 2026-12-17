import { emojiFor, tintFor } from "../lib/format";

/** Stand-in when a listing has no photo. We only show photos we hold rights to. */
export default function FoodTile({ r, className = "" }) {
  return (
    <div className={`grid place-items-center ${className}`} style={{ background: `linear-gradient(135deg, ${tintFor(r.id)}, #fff)` }} aria-hidden>
      <span className="text-5xl drop-shadow-sm">{emojiFor(r)}</span>
    </div>
  );
}
