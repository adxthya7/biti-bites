import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Field, Logo, Page } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";

function Shell({ title, sub, children, footer }) {
  return (
    <Page title={title}>
      <div className="mx-auto my-8 max-w-md rounded-4xl bg-white p-8 shadow-card">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <h1 className="text-center text-2xl font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-center text-sm text-ink/60">{sub}</p>}
        <div className="mt-6">{children}</div>
        <div className="mt-6 text-center text-sm text-ink/70">{footer}</div>
      </div>
    </Page>
  );
}
const Err = ({ m }) => (m ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800">{m}</p> : null);

export function Login() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from || "/";
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from} replace />;
  async function submit(e) { e.preventDefault(); setBusy(true); setErr(""); try { await login(f.email, f.password); nav(from, { replace: true }); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } }
  return (
    <Shell title="Welcome back" sub="Log in to save favourites and write reviews" footer={<>New here? <Link className="font-semibold text-burgundy" to="/signup" state={{ from }}>Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input className="input" type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Err m={err} />
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Logging in…" : "Login"}</button>
        <Link to="/forgot-password" className="block text-center text-sm font-semibold text-burgundy">Forgot password?</Link>
      </form>
    </Shell>
  );
}

export function Signup() {
  const { register, user } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from || "/";
  const [f, setF] = useState({ full_name: "", email: "", password: "" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from} replace />;
  async function submit(e) { e.preventDefault(); setBusy(true); setErr(""); try { await register(f); nav(from, { replace: true }); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } }
  return (
    <Shell title="Create your account" sub="Discover. Explore. Dine." footer={<>Already a member? <Link className="font-semibold text-burgundy" to="/login" state={{ from }}>Login</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name"><input className="input" required minLength={2} autoComplete="name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><span className="mt-1 block text-xs text-ink/55">8+ characters with a letter and a number.</span></Field>
        <Err m={err} />
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Creating…" : "Sign Up"}</button>
        <p className="text-center text-xs text-ink/55">By signing up you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      </form>
    </Shell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function submit(e) { e.preventDefault(); setErr(""); try { const { data } = await api.post("/auth/forgot-password", { email }); setMsg(data.message); } catch (x) { setErr(errorMessage(x)); } }
  return (
    <Shell title="Forgot your password?" sub="We’ll email you a reset link" footer={<Link className="font-semibold text-burgundy" to="/login">Back to login</Link>}>
      {msg ? <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{msg}</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Err m={err} /><button className="btn btn-primary w-full">Send reset link</button>
        </form>)}
    </Shell>
  );
}

export function Reset() {
  const nav = useNavigate();
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
  const [password, setPassword] = useState(""); const [err, setErr] = useState(""); const [done, setDone] = useState(false);
  async function submit(e) { e.preventDefault(); setErr(""); try { await api.post("/auth/reset-password", { token, password }); setDone(true); setTimeout(() => nav("/login"), 1800); } catch (x) { setErr(errorMessage(x)); } }
  return (
    <Shell title="Choose a new password" footer={<Link className="font-semibold text-burgundy" to="/login">Back to login</Link>}>
      {done ? <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">Password updated. Redirecting to login…</p> : !token ? <Err m="This reset link is incomplete. Request a new one." /> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password"><input className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Err m={err} /><button className="btn btn-primary w-full">Update password</button>
        </form>)}
    </Shell>
  );
}
