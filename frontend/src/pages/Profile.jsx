import { useEffect, useState } from "react";
import { useToast } from "../components/Toast";
import { Field, Page } from "../components/ui";
import { api, errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLocationCtx } from "../lib/location";

const BUDGETS = [["", "No limit"], ["500", "Up to ₹500"], ["1000", "Up to ₹1,000"], ["2000", "Up to ₹2,000"], ["5000", "Up to ₹5,000"]];

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const { cities } = useLocationCtx();
  const toast = useToast();
  const [cuisines, setCuisines] = useState([]);
  const [f, setF] = useState(null);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { get("/cuisines").then((d) => setCuisines(d.cuisines)).catch(() => {}); }, []);
  useEffect(() => { if (user) setF({ ...user, phone: user.phone || "", preferred_city: user.preferred_city || "", max_cost_for_two: user.max_cost_for_two ? String(user.max_cost_for_two) : "" }); }, [user]);
  if (!f) return null;
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const toggle = (slug) => set("favourite_cuisines", f.favourite_cuisines.includes(slug) ? f.favourite_cuisines.filter((x) => x !== slug) : [...f.favourite_cuisines, slug]);

  async function uploadPhoto(file) {
    if (!file) return;
    try {
      const sig = (await api.post("/uploads/signature")).data;
      const fd = new FormData();
      ["api_key", "timestamp", "signature", "folder", "allowed_formats"].forEach((k) => fd.append(k, sig[k]));
      fd.append("file", file);
      const res = await fetch(sig.upload_url, { method: "POST", body: fd });
      if (!res.ok) throw new Error();
      set("profile_image", (await res.json()).secure_url);
    } catch (e) { toast(e?.response ? errorMessage(e) : "Photo upload failed", "error"); }
  }
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const { data } = await api.put("/users/me", { full_name: f.full_name, email: f.email, phone: f.phone || null, profile_image: f.profile_image || null, preferred_city: f.preferred_city || null, favourite_cuisines: f.favourite_cuisines, food_preference: f.food_preference, max_cost_for_two: f.max_cost_for_two ? Number(f.max_cost_for_two) : null });
      setUser(data); toast("Profile saved");
    } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); }
  }
  return (
    <Page title="Your profile">
      <form onSubmit={save} className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold">Your profile</h1>
        <div className="flex items-center gap-4">
          {f.profile_image ? <img src={f.profile_image} alt="Profile" className="h-20 w-20 rounded-full object-cover" /> : <span className="grid h-20 w-20 place-items-center rounded-full bg-burgundy text-3xl text-cream">{f.full_name[0]}</span>}
          <label className="btn btn-ghost cursor-pointer">Change photo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => uploadPhoto(e.target.files[0])} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className="input" required minLength={2} value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
          <Field label="Email"><input className="input" type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="Phone number"><input className="input" type="tel" placeholder="+91 98765 43210" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Preferred city"><select className="input" value={f.preferred_city} onChange={(e) => set("preferred_city", e.target.value)}><option value="">Not set</option>{cities.map((c) => <option key={c.name}>{c.name}</option>)}</select></Field>
          <Field label="Food preference"><select className="input" value={f.food_preference} onChange={(e) => set("food_preference", e.target.value)}><option value="any">No preference</option><option value="vegetarian">Vegetarian</option><option value="non_vegetarian">Non-vegetarian</option></select></Field>
          <Field label="Price range (cost for two)"><select className="input" value={f.max_cost_for_two} onChange={(e) => set("max_cost_for_two", e.target.value)}>{BUDGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <fieldset><legend className="mb-2 text-sm font-medium">Favourite cuisines</legend><div className="flex flex-wrap gap-2">{cuisines.map((c) => <button type="button" key={c.slug} className="chip" aria-pressed={f.favourite_cuisines.includes(c.slug)} onClick={() => toggle(c.slug)}>{c.name}</button>)}</div></fieldset>
        {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800">{err}</p>}
        <div className="flex gap-3"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button><button type="button" className="btn btn-ghost" onClick={logout}>Log out</button></div>
      </form>
    </Page>
  );
}
