import { Flag, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { dateShort } from "../lib/format";
import { useToast } from "./Toast";
import { Pagination, StarInput, Stars } from "./ui";

function Bars({ dist, total }) {
  return (
    <ul className="space-y-1.5" aria-label="Rating distribution">
      {[5, 4, 3, 2, 1].map((s) => (
        <li key={s} className="flex items-center gap-2 text-xs"><span className="w-3">{s}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10"><div className="h-full rounded-full bg-amber-400" style={{ width: `${total ? ((dist[s] || 0) / total) * 100 : 0}%` }} /></div>
          <span className="w-6 text-right text-ink/60">{dist[s] || 0}</span></li>
      ))}
    </ul>
  );
}
const SortChips = ({ value, onChange, options }) => <div className="flex flex-wrap gap-2" role="group" aria-label="Sort reviews">{options.map(([k, l]) => <button key={k} className="chip" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;

function Community({ id }) {
  const { user } = useAuth();
  const toast = useToast();
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [form, setForm] = useState({ rating: 0, content: "" });
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(() => get(`/restaurants/${id}/reviews`, { sort, page }).then(setD).catch((e) => setErr(errorMessage(e))), [id, sort, page]);
  useEffect(() => { load(); }, [load, user?.id]);

  async function submit(e) {
    e.preventDefault(); setErr("");
    try {
      editing ? await api.put(`/reviews/${d.mine.id}`, form) : await api.post(`/restaurants/${id}/reviews`, form);
      toast(editing ? "Review updated" : "Review posted"); setEditing(false); setForm({ rating: 0, content: "" }); load();
    } catch (e2) { setErr(errorMessage(e2)); }
  }
  async function remove(rid) { if (!window.confirm("Delete your review?")) return; try { await api.delete(`/reviews/${rid}`); toast("Review deleted"); load(); } catch (e) { toast(errorMessage(e), "error"); } }
  async function report(rid) {
    const reason = window.prompt("What's wrong with this review?");
    if (!reason || reason.trim().length < 3) return;
    try { await api.post(`/reviews/${rid}/report`, { reason: reason.trim() }); toast("Thanks, a moderator will take a look"); } catch (e) { toast(errorMessage(e), "error"); }
  }
  const showForm = user && (!d?.mine || editing);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3"><h3 className="text-lg font-semibold">BITI BITES community reviews</h3><span className="rounded-full bg-burgundy-50 px-2.5 py-0.5 text-xs font-semibold text-burgundy">From our members</span></div>
      {d && d.total > 0 && <div className="mt-3 flex items-center gap-3 text-sm"><Stars value={d.average} /><b>{d.average}</b><span className="text-ink/60">from {d.total} review{d.total > 1 ? "s" : ""}</span></div>}
      {d && d.total > 0 && <div className="mt-3 max-w-xs"><Bars dist={d.distribution} total={d.total} /></div>}

      {!user && <p className="mt-4 rounded-2xl bg-cream p-4 text-sm"><Link to="/login" state={{ from: location.pathname }} className="font-semibold text-burgundy underline">Log in</Link> to write a review.</p>}
      {showForm && (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl bg-white p-4 shadow-card">
          <p className="text-sm font-semibold">{editing ? "Edit your review" : "Write a review"}</p>
          <StarInput value={form.rating} onChange={(rating) => setForm({ ...form, rating })} />
          <textarea className="input min-h-24" placeholder="Share what you ordered and how it was (10+ characters)" maxLength={2000} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} aria-label="Your review" />
          {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
          <div className="flex gap-2"><button className="btn btn-primary" disabled={!form.rating || form.content.trim().length < 10}>{editing ? "Save changes" : "Post review"}</button>{editing && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>}</div>
        </form>
      )}

      {d && d.total > 0 && <div className="mt-5"><SortChips value={sort} onChange={(s) => { setSort(s); setPage(1); }} options={[["recent", "Most recent"], ["highest", "Highest rated"], ["lowest", "Lowest rated"]]} /></div>}
      {d && d.total === 0 && <p className="mt-4 text-sm text-ink/60">No community reviews yet. Be the first.</p>}
      <ul className="mt-4 space-y-4">
        {d?.items.map((r) => (
          <li key={r.id} className="rounded-2xl bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-burgundy text-sm text-cream">{r.author[0]}</span>
              <div><p className="text-sm font-semibold">{r.author}</p><p className="text-xs text-ink/55">{dateShort(r.created_at)}{r.updated_at && " · edited"}</p></div>
              <span className="ml-auto"><Stars value={r.rating} size={14} /></span>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm text-ink/80">{r.content}</p>
            <div className="mt-3 flex gap-4 text-xs font-semibold text-ink/60">
              {r.mine ? (<>
                <button className="flex items-center gap-1 hover:text-burgundy" onClick={() => { setEditing(true); setForm({ rating: r.rating, content: r.content }); }}><Pencil size={13} /> Edit</button>
                <button className="flex items-center gap-1 hover:text-red-700" onClick={() => remove(r.id)}><Trash2 size={13} /> Delete</button>
              </>) : user && <button className="flex items-center gap-1 hover:text-red-700" onClick={() => report(r.id)}><Flag size={13} /> Report</button>}
            </div>
          </li>
        ))}
      </ul>
      {d && <Pagination page={d.page} pages={d.pages} onChange={setPage} />}
    </div>
  );
}

export default function Reviews({ restaurantId }) {
  return (
    <section className="mt-10 space-y-6" aria-labelledby="rev">
      <h2 id="rev" className="text-2xl font-semibold">Reviews</h2>
      <Community id={restaurantId} />
    </section>
  );
}
