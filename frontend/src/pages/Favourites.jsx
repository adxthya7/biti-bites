import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RestaurantCard from "../components/RestaurantCard";
import { CardSkeleton, Empty, ErrorBox, Grid, Page, Pagination } from "../components/ui";
import { errorMessage, get } from "../lib/api";

export default function Favourites() {
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); get("/users/favourites", { page }).then(setD).catch((e) => setErr(errorMessage(e))); };
  useEffect(load, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page title="Favourites">
      <h1 className="mb-6 text-3xl font-bold sm:text-4xl">Your favourites</h1>
      {err && <ErrorBox message={err} onRetry={load} />}
      {!d && !err && <Grid>{Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />)}</Grid>}
      {d && d.total === 0 && <Empty title="Nothing saved yet" text="Tap the heart on any restaurant to keep it here." action={<Link to="/explore" className="btn btn-primary">Explore restaurants</Link>} />}
      {d?.unavailable.length > 0 && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{d.unavailable.length} saved place(s) could not be loaded right now. They may have closed or moved.</p>}
      {d?.items.length > 0 && <><Grid>{d.items.map((r) => <RestaurantCard key={r.id} r={r} onFavChange={(id, on) => !on && setD((s) => ({ ...s, total: s.total - 1, items: s.items.filter((x) => x.id !== id) }))} />)}</Grid><Pagination page={d.page} pages={d.pages} onChange={setPage} /></>}
    </Page>
  );
}
