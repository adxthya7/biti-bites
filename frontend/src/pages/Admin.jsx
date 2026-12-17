import { useCallback, useEffect, useState } from "react";
import { useToast } from "../components/Toast";
import { ErrorBox, Page, Pagination, Skeleton } from "../components/ui";
import { api, errorMessage, get } from "../lib/api";
import { dateShort } from "../lib/format";

const TABS = [["overview", "Overview"], ["users", "Users"], ["reviews", "Review moderation"], ["restaurants", "Restaurants & links"]];

function useData(path, params) {
  const [d, setD] = useState(null); const [err, setErr] = useState("");
  const key = JSON.stringify(params);
  const load = useCallback(() => { setErr(""); get(path, params).then(setD).catch((e) => setErr(errorMessage(e))); }, [path, key]); // eslint-disable-line
  useEffect(load, [load]);
  return [d, err, load];
}
const Stat = ({ label, value }) => <div className="rounded-3xl bg-white p-5 shadow-card"><p className="text-sm text-ink/60">{label}</p><p className="mt-1 font-display text-3xl font-bold text-burgundy">{value?.toLocaleString("en-IN")}</p></div>;
const Rank = ({ title, rows }) => (
  <div className="rounded-3xl bg-white p-5 shadow-card"><h3 className="mb-3 font-semibold">{title}</h3>
    {rows.length === 0 ? <p className="text-sm text-ink/55">No data yet.</p> : <ol className="space-y-2">{rows.map((r, i) => <li key={i} className="flex justify-between text-sm"><span className="line-clamp-1">{r.name}</span><b>{r.count}</b></li>)}</ol>}
  </div>
);

function Overview() {
  const [d, err, load] = useData("/admin/overview");
  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Skeleton className="h-48" />;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5"><Stat label="Registered users" value={d.users} /><Stat label="Restaurants" value={d.restaurants} /><Stat label="Community reviews" value={d.reviews} /><Stat label="Favourites" value={d.favourites} /><Stat label="Searches" value={d.searches} /></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Rank title="Restaurants by city" rows={d.restaurants_by_city} /><Rank title="Popular restaurants (views)" rows={d.popular_restaurants} /><Rank title="Popular cities" rows={d.popular_cities} /><Rank title="Popular cuisines" rows={d.popular_cuisines} /><Rank title="Top search terms" rows={d.popular_queries} /></div>
    </div>
  );
}

function Users() {
  const toast = useToast(); const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const [d, err, load] = useData("/admin/users", { q, page });
  async function change(u, patch) { try { await api.put(`/admin/users/${u.id}`, { role: u.role, is_active: u.is_active, ...patch }); toast("User updated"); load(); } catch (e) { toast(errorMessage(e), "error"); } }
  return (
    <div>
      <input className="input mb-4 max-w-sm" placeholder="Search name or email" aria-label="Search users" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      {err && <ErrorBox message={err} />}
      <div className="overflow-x-auto rounded-3xl bg-white shadow-card"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase text-ink/55"><tr><th className="p-3">Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th /></tr></thead>
        <tbody>{d?.items.map((u) => <tr key={u.id} className="border-b border-ink/5"><td className="p-3 font-medium">{u.full_name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.is_active ? "Active" : "Suspended"}</td><td>{dateShort(u.created_at)}</td>
          <td className="space-x-2 p-3 text-right"><button className="text-burgundy hover:underline" onClick={() => change(u, { role: u.role === "admin" ? "user" : "admin" })}>{u.role === "admin" ? "Remove admin" : "Make admin"}</button><button className="text-red-700 hover:underline" onClick={() => change(u, { is_active: !u.is_active })}>{u.is_active ? "Suspend" : "Reactivate"}</button></td></tr>)}</tbody></table></div>
      {d && <Pagination page={d.page} pages={d.pages} onChange={setPage} />}
    </div>
  );
}

function ReviewsTab() {
  const toast = useToast(); const [reported, setReported] = useState(true);
  const [d, err, load] = useData("/admin/reviews", { reported });
  async function set(id, status) { try { await api.put(`/admin/reviews/${id}`, null, { params: { status } }); toast(status === "hidden" ? "Review hidden" : "Review restored"); load(); } catch (e) { toast(errorMessage(e), "error"); } }
  return (
    <div>
      <div className="mb-4 flex gap-2"><button className="chip" aria-pressed={reported} onClick={() => setReported(true)}>Reported</button><button className="chip" aria-pressed={!reported} onClick={() => setReported(false)}>All recent</button></div>
      {err && <ErrorBox message={err} />}
      {d?.length === 0 && <p className="rounded-2xl bg-cream p-6 text-sm">Nothing to moderate.</p>}
      <ul className="space-y-3">{d?.map((r) => <li key={r.id} className="rounded-2xl bg-white p-4 shadow-card"><div className="flex items-center justify-between text-sm"><span><b>{r.author}</b> · {r.rating}★ · restaurant #{r.restaurant_id} · <i>{r.status}</i></span>
        <button className="btn btn-ghost !py-1.5" onClick={() => set(r.id, r.status === "visible" ? "hidden" : "visible")}>{r.status === "visible" ? "Hide" : "Restore"}</button></div>
        <p className="mt-2 text-sm">{r.content}</p>{r.reports.length > 0 && <p className="mt-2 text-xs text-red-700">Reports: {r.reports.join(" · ")}</p>}</li>)}</ul>
    </div>
  );
}

const KINDS = ["restaurant", "cafe", "fast-food", "bakery", "sweets", "cloud-kitchen", "food-court", "bar", "dhaba"];
const blank = { name: "", kind: "restaurant", cuisines: "", diet: "", address: "", locality: "", city: "", state: "", pincode: "", latitude: "", longitude: "", cost_for_two: "", price_band: "", hours_raw: "", is_hidden: false };

function RestaurantForm({ initial, onSave, onCancel, saveLabel }) {
  const [f, setF] = useState(initial);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const num = (v) => (v === "" || v == null ? null : Number(v));
  const submit = (e) => { e.preventDefault(); onSave({ ...f, cuisines: String(f.cuisines).split(/[;,]/).map((x) => x.trim()).filter(Boolean), diet: f.diet || null, address: f.address || null, locality: f.locality || null, state: f.state || null, pincode: f.pincode || null, latitude: Number(f.latitude), longitude: Number(f.longitude), cost_for_two: num(f.cost_for_two), price_band: num(f.price_band), hours_raw: f.hours_raw || null }); };
  const I = (label, k, props = {}) => <label className="block text-xs font-semibold">{label}<input className="input mt-1" value={f[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} /></label>;
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      {I("Name", "name", { required: true, minLength: 2 })}
      <label className="block text-xs font-semibold">Type<select className="input mt-1" value={f.kind} onChange={(e) => set("kind", e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
      {I("Cuisines (comma separated)", "cuisines")}
      {I("Address", "address")}{I("Locality", "locality")}{I("City", "city", { required: true })}
      {I("State", "state")}{I("PIN code", "pincode", { pattern: "\\d{6}", title: "6 digits" })}
      <label className="block text-xs font-semibold">Diet<select className="input mt-1" value={f.diet || ""} onChange={(e) => set("diet", e.target.value)}><option value="">Not specified</option><option value="pure-veg">Pure veg</option><option value="halal">Halal</option></select></label>
      {I("Latitude", "latitude", { required: true, type: "number", step: "any" })}{I("Longitude", "longitude", { required: true, type: "number", step: "any" })}
      {I("Cost for two (₹)", "cost_for_two", { type: "number", min: 50 })}
      <label className="block text-xs font-semibold">Price band<select className="input mt-1" value={f.price_band ?? ""} onChange={(e) => set("price_band", e.target.value)}><option value="">Not set</option>{[1, 2, 3, 4].map((b) => <option key={b} value={b}>{"₹".repeat(b)}</option>)}</select></label>
      {I("Hours, e.g. Mo-Sa 09:00-22:00; Su 10:00-20:00", "hours_raw")}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_hidden} onChange={(e) => set("is_hidden", e.target.checked)} /> Hide from site</label>
      <div className="flex gap-2 sm:col-span-3"><button className="btn btn-primary">{saveLabel}</button>{onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}

function RestaurantRow({ r, onSaved }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState({ platform: "swiggy", url: "", supports_booking: false });
  const run = async (fn, ok) => { try { await fn(); toast(ok); onSaved(); } catch (e) { toast(errorMessage(e), "error"); } };
  return (
    <li className="rounded-3xl bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{r.name} <span className="text-xs font-normal text-ink/50">#{r.id} · {[r.locality, r.city].filter(Boolean).join(", ")} · {r.views} views{r.is_hidden && " · hidden"}</span></h3>
        <div className="flex gap-3 text-sm font-semibold text-burgundy"><a href={`/restaurants/${r.id}`} target="_blank" rel="noopener noreferrer">View</a><button onClick={() => setEditing(!editing)}>{editing ? "Close" : "Edit"}</button></div></div>
      {editing && <div className="mt-4"><RestaurantForm initial={{ ...r, cuisines: r.cuisines.join(", ") }} saveLabel="Save changes" onCancel={() => setEditing(false)} onSave={(b) => run(() => api.put(`/admin/restaurants/${r.id}`, b), "Saved")} /></div>}
      <h4 className="mb-2 mt-5 text-sm font-bold">External booking links</h4>
      {r.links.length === 0 && <p className="text-sm text-ink/55">None yet. Visitors see “Search on …” buttons.</p>}
      <ul className="space-y-2">{r.links.map((l) => <li key={l.platform} className="flex flex-wrap items-center gap-2 text-sm"><b className="w-16 capitalize">{l.platform}</b><a className="max-w-xs truncate text-burgundy underline" href={l.url} target="_blank" rel="noopener noreferrer">{l.url}</a>
        <span className={l.verified ? "text-emerald-700" : "text-amber-700"}>{l.verified ? "Verified" : "Needs verification"}</span>{l.supports_booking && <span className="text-ink/60">· booking</span>}
        {!l.verified && <button className="btn btn-primary !py-1" onClick={() => run(() => api.post(`/admin/restaurants/${r.id}/links/${l.platform}/verify`), "Marked verified")}>I opened it: verify</button>}
        <button className="text-red-700" onClick={() => run(() => api.delete(`/admin/restaurants/${r.id}/links/${l.platform}`), "Removed")}>Remove</button></li>)}</ul>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.put(`/admin/restaurants/${r.id}/links`, link), "Link saved. Open it and verify."); setLink({ ...link, url: "" }); }}>
        <select className="input !w-auto" aria-label="Platform" value={link.platform} onChange={(e) => setLink({ ...link, platform: e.target.value })}><option value="swiggy">Swiggy</option><option value="zomato">Zomato</option></select>
        <input className="input min-w-0 flex-1" type="url" required placeholder="https://www.swiggy.com/…" aria-label="Listing URL" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={link.supports_booking} onChange={(e) => setLink({ ...link, supports_booking: e.target.checked })} /> Supports booking</label>
        <button className="btn btn-ghost">Add / replace</button></form>
    </li>
  );
}

function RestaurantsTab() {
  const toast = useToast();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [adding, setAdding] = useState(false);
  const [d, err, load] = useData("/admin/restaurants", { q, page });
  return (
    <div>
      <p className="mb-4 rounded-2xl bg-cream p-4 text-sm">Only listing pages on swiggy.com or zomato.com are accepted. A link is shown as verified to visitors only after you open it, confirm it is the right restaurant, and press verify. Editing a link resets verification.</p>
      <div className="mb-4 flex flex-wrap gap-2"><input className="input max-w-sm" placeholder="Search restaurants by name" aria-label="Search restaurants" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><button className="btn btn-primary" onClick={() => setAdding(!adding)}>{adding ? "Close form" : "Add restaurant"}</button></div>
      {adding && <div className="mb-6 rounded-3xl bg-white p-5 shadow-card"><RestaurantForm initial={blank} saveLabel="Create restaurant" onCancel={() => setAdding(false)} onSave={async (b) => { try { await api.post("/admin/restaurants", b); toast("Restaurant added"); setAdding(false); load(); } catch (e) { toast(errorMessage(e), "error"); } }} /></div>}
      {err && <ErrorBox message={err} onRetry={load} />}
      {!d && !err && <Skeleton className="h-48" />}
      {d?.items.length === 0 && <p className="text-sm">No restaurants match.</p>}
      <ul className="space-y-4">{d?.items.map((r) => <RestaurantRow key={r.id} r={r} onSaved={load} />)}</ul>
      {d && <Pagination page={d.page} pages={d.pages} onChange={setPage} />}
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState("overview");
  return (
    <Page title="Admin">
      <h1 className="mb-5 text-3xl font-bold">Admin dashboard</h1>
      <div className="mb-6 flex flex-wrap gap-2" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "overview" && <Overview />}{tab === "users" && <Users />}{tab === "reviews" && <ReviewsTab />}{tab === "restaurants" && <RestaurantsTab />}
    </Page>
  );
}
