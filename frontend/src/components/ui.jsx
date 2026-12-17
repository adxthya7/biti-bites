import { motion } from "framer-motion";
import { Star, UtensilsCrossed } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";

export const cx = (...a) => a.filter(Boolean).join(" ");

export function Logo({ light }) {
  return (
    <span className={cx("flex items-center gap-2 font-display text-xl font-bold tracking-tight", light ? "text-cream" : "text-burgundy")}>
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-burgundy text-cream"><UtensilsCrossed size={17} aria-hidden /></span>
      BITI BITES
    </span>
  );
}

export function Stars({ value = 0, size = 16 }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-ink/20"} aria-hidden />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => onChange(i)}>
          <Star size={28} className={i <= value ? "fill-amber-400 text-amber-400" : "text-ink/25 hover:text-amber-300"} />
        </button>
      ))}
    </div>
  );
}

export const Skeleton = ({ className }) => <div className={cx("skeleton rounded-xl", className)} aria-hidden />;

export function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-card" aria-hidden>
      <Skeleton className="h-48 rounded-none" />
      <div className="space-y-3 p-4"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-full" /></div>
    </div>
  );
}

export function Grid({ children, className }) {
  return <div className={cx("grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>{children}</div>;
}

export function Empty({ title, text, action }) {
  return (
    <div className="mx-auto max-w-md rounded-4xl bg-cream px-8 py-14 text-center">
      <svg viewBox="0 0 120 80" className="mx-auto mb-5 h-24" aria-hidden>
        <ellipse cx="60" cy="58" rx="46" ry="14" fill="#8B1538" opacity=".12" />
        <circle cx="60" cy="40" r="30" fill="#fff" stroke="#8B1538" strokeWidth="3" />
        <circle cx="60" cy="40" r="19" fill="none" stroke="#F26B5B" strokeWidth="2" strokeDasharray="4 5" />
        <path d="M100 14v22M94 14v8a6 6 0 0 0 12 0v-8" stroke="#8B1538" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
      <h3 className="text-xl font-semibold">{title}</h3>
      {text && <p className="mt-2 text-sm text-ink/65">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-sm text-red-800">
      <p>{message}</p>
      {onRetry && <button className="btn btn-ghost mt-3" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Section({ title, subtitle, to, children }) {
  return (
    <section className="py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div><h2 className="text-2xl font-semibold sm:text-3xl">{title}</h2>{subtitle && <p className="mt-1 text-sm text-ink/60">{subtitle}</p>}</div>
        {to && <Link to={to} className="shrink-0 text-sm font-semibold text-burgundy hover:underline">See all</Link>}
      </div>
      {children}
    </section>
  );
}

export function Page({ title, children, wide }) {
  useEffect(() => { document.title = title ? `${title} · BITI BITES` : "BITI BITES · Discover. Explore. Dine."; }, [title]);
  return (
    <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
      className={cx("container-x py-6", wide && "max-w-none")}>{children}</motion.main>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
      <button className="btn btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="text-sm text-ink/70">Page {page} of {pages}</span>
      <button className="btn btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  );
}

export function Field({ label, error, children }) {
  return <label className="block text-sm font-medium"><span className="mb-1.5 block">{label}</span>{children}{error && <span className="mt-1 block text-xs text-red-700">{error}</span>}</label>;
}
