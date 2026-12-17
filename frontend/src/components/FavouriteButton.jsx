import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "./Toast";

export default function FavouriteButton({ id, initial, className = "", onChange, label }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [on, setOn] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOn(!!initial), [initial]);

  async function toggle(e) {
    e.preventDefault(); e.stopPropagation();
    if (!user) { toast("Log in to save favourites"); nav("/login", { state: { from: loc.pathname + loc.search } }); return; }
    setBusy(true);
    const next = !on;
    try {
      next ? await api.post(`/users/favourites/${id}`) : await api.delete(`/users/favourites/${id}`);
      setOn(next); onChange?.(next);
      toast(next ? "Saved to favourites" : "Removed from favourites");
    } catch (err) { toast(errorMessage(err), "error"); } finally { setBusy(false); }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} aria-label={on ? "Remove from favourites" : "Add to favourites"}
      className={`grid place-items-center rounded-full bg-white/95 shadow transition hover:scale-110 ${label ? "gap-2 px-4 py-2.5 text-sm font-semibold" : "h-9 w-9"} ${className}`}>
      <span className="flex items-center gap-2"><Heart size={18} className={on ? "fill-coral text-coral" : "text-ink/70"} />{label && (on ? "Saved" : "Save")}</span>
    </button>
  );
}
