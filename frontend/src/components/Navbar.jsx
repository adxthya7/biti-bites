import { Heart, Menu, Sparkles, User, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import LocationPicker from "./LocationPicker";
import { Logo } from "./ui";

const links = [["/", "Home"], ["/explore", "Explore Restaurants"], ["/cities", "Cities"], ["/cuisines", "Cuisines"], ["/top-rated", "Top Rated"], ["/about", "About Us"]];
const linkCls = ({ isActive }) => `rounded-full px-3 py-2 text-sm font-semibold transition hover:text-burgundy ${isActive ? "text-burgundy" : "text-ink/75"}`;

export default function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-40 border-b border-ink/5 bg-paper/90 backdrop-blur">
      <div className="container-x flex h-16 items-center gap-4">
        <Link to="/" aria-label="BITI BITES home" onClick={close}><Logo /></Link>
        <nav className="ml-4 hidden items-center lg:flex" aria-label="Main">
          {links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"} className={linkCls}>{label}</NavLink>)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LocationPicker className="hidden md:inline-flex" />
          <Link to="/ai" className="btn btn-coral hidden sm:inline-flex"><Sparkles size={16} /> BITI AI</Link>
          {user ? (
            <div className="hidden items-center gap-1 lg:flex">
              <Link to="/favourites" className="rounded-full p-2 hover:bg-cream" aria-label="Favourites"><Heart size={19} /></Link>
              {user.role === "admin" && <Link to="/admin" className="rounded-full px-3 py-2 text-sm font-semibold hover:text-burgundy">Admin</Link>}
              <Link to="/profile" className="flex items-center gap-2 rounded-full bg-cream py-1.5 pl-1.5 pr-3 text-sm font-semibold" aria-label="User profile">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-burgundy text-xs text-cream">{user.full_name[0].toUpperCase()}</span>{user.full_name.split(" ")[0]}
              </Link>
              <button className="btn btn-ghost" onClick={async () => { await logout(); nav("/"); }}>Log out</button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 lg:flex"><Link to="/login" className="btn btn-ghost">Login</Link><Link to="/signup" className="btn btn-primary">Sign Up</Link></div>
          )}
          <button className="rounded-full p-2 lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
      </div>
      {open && (
        <div className="border-t border-ink/5 bg-paper lg:hidden">
          <nav className="container-x flex flex-col gap-1 py-4" aria-label="Mobile">
            <LocationPicker variant="field" className="mb-2 border border-ink/10 md:hidden" />
            {links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"} onClick={close} className={linkCls}>{label}</NavLink>)}
            <NavLink to="/ai" onClick={close} className={linkCls}>BITI AI</NavLink>
            {user ? (<>
              <NavLink to="/favourites" onClick={close} className={linkCls}>Favourites</NavLink>
              <NavLink to="/profile" onClick={close} className={linkCls}><User size={14} className="mr-1 inline" />User Profile</NavLink>
              {user.role === "admin" && <NavLink to="/admin" onClick={close} className={linkCls}>Admin</NavLink>}
              <button className="btn btn-ghost mt-2" onClick={async () => { close(); await logout(); nav("/"); }}>Log out</button>
            </>) : (
              <div className="mt-2 flex gap-2"><Link to="/login" onClick={close} className="btn btn-ghost flex-1">Login</Link><Link to="/signup" onClick={close} className="btn btn-primary flex-1">Sign Up</Link></div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
