import { Link } from "react-router-dom";
import { Logo } from "./ui";

export default function Footer() {
  return (
    <footer className="mt-16 bg-burgundy text-cream">
      <div className="container-x grid gap-8 py-12 md:grid-cols-4">
        <div className="md:col-span-2"><Logo light /><p className="mt-3 max-w-sm text-sm text-cream/75">Discover. Explore. Dine. Find great restaurants across India, then book through Swiggy or Zomato, or get directions.</p></div>
        <nav aria-label="Footer" className="flex flex-col gap-2 text-sm"><Link to="/explore">Explore</Link><Link to="/cities">Cities</Link><Link to="/cuisines">Cuisines</Link><Link to="/top-rated">Top rated</Link><Link to="/ai">BITI AI</Link></nav>
        <nav aria-label="Legal" className="flex flex-col gap-2 text-sm"><Link to="/about">About us</Link><Link to="/sources">Data sources</Link><Link to="/terms">Terms of Use</Link><Link to="/privacy">Privacy Policy</Link></nav>
      </div>
      <div className="border-t border-cream/15 px-4 py-4 text-center text-xs leading-relaxed text-cream/75">
        Restaurant listings: <a className="underline" href="https://indiarestros.com" target="_blank" rel="noopener noreferrer">IndiaRestros (indiarestros.com)</a>, with
        some data © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL 1.0). Details may be out of date; check with the restaurant.
        Swiggy and Zomato are trademarks of their owners; BITI BITES is not affiliated with them. <Link className="underline" to="/sources">Data sources</Link> · © {new Date().getFullYear()} BITI BITES
      </div>
    </footer>
  );
}
