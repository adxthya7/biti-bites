import { Link } from "react-router-dom";
import { Page } from "../components/ui";
import { num } from "../lib/format";
import { useLocationCtx } from "../lib/location";

export default function Cities() {
  const { cities } = useLocationCtx();
  return (
    <Page title="Cities">
      <h1 className="text-3xl font-bold sm:text-4xl">Restaurants by city</h1>
      <p className="mt-2 text-ink/65">We list {num(cities.reduce((a, c) => a + c.count, 0))} restaurants across {cities.length} cities.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((c) => (
          <Link key={c.name} to={`/explore?city=${encodeURIComponent(c.name)}`} className="rounded-3xl bg-white p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
            <h2 className="font-display text-2xl font-semibold text-burgundy">{c.name}</h2>
            <p className="text-sm text-ink/60">{c.state}</p>
            <p className="mt-3 text-sm font-semibold">{num(c.count)} restaurants</p>
          </Link>
        ))}
      </div>
    </Page>
  );
}
