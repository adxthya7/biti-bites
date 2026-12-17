import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Page } from "../components/ui";
import { get } from "../lib/api";
import { num } from "../lib/format";

export default function Cuisines() {
  const [d, setD] = useState({ cuisines: [], kinds: [] });
  useEffect(() => { get("/cuisines").then(setD).catch(() => {}); }, []);
  return (
    <Page title="Cuisines">
      <h1 className="text-3xl font-bold sm:text-4xl">Explore by Cuisine</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {d.cuisines.map((c) => <Link key={c.slug} to={`/explore?cuisine=${c.slug}`} className="rounded-3xl bg-cream p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift"><span className="block font-display text-xl font-semibold text-burgundy">{c.name}</span><span className="text-xs text-ink/55">{num(c.count)} restaurants</span></Link>)}
      </div>
      <h2 className="mt-10 text-2xl font-semibold">Types of place</h2>
      <div className="mt-4 flex flex-wrap gap-2">{d.kinds.map((c) => <Link key={c.slug} to={`/explore?kind=${c.slug}`} className="chip text-base">{c.name}</Link>)}</div>
    </Page>
  );
}
