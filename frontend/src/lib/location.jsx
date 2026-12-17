import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { get } from "./api";
import { useAuth } from "./auth";

const Ctx = createContext(null);
export const useLocationCtx = () => useContext(Ctx);
const KEY = "biti.place";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } };

/** place = { city, locality?, coords?: {lat,lng}, source: "gps" | "manual" } */
export function LocationProvider({ children }) {
  const { user } = useAuth();
  const [place, setPlaceState] = useState(read);
  const [status, setStatus] = useState("idle"); // idle | asking | denied | unsupported
  const [cities, setCities] = useState([]);

  useEffect(() => { get("/location/cities").then(setCities).catch(() => {}); }, []);
  useEffect(() => {
    if (place.city || place.coords) return;
    const pref = user?.preferred_city && cities.find((c) => c.name === user.preferred_city);
    const pick = pref || cities[0];
    if (pick) setPlaceState({ city: pick.name, source: "manual" });
  }, [user, place, cities]);

  const setPlace = useCallback((p) => { setPlaceState(p); write(p); }, []);

  const detect = useCallback(() => {
    if (!navigator.geolocation) { setStatus("unsupported"); return; }
    setStatus("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setPlace({ coords: { lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) }, source: "gps" }); setStatus("idle"); },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }, [setPlace]);

  const value = useMemo(() => ({
    place, setPlace, detect, status, cities,
    label: place.source === "gps" ? "Near you" : [place.locality, place.city].filter(Boolean).join(", ") || "Select location",
    // Params for the API. Manual places send the city (and locality); coordinates only add distances.
    params: place.source === "gps" ? { lat: place.coords.lat, lng: place.coords.lng }
      : { city: place.city, locality: place.locality, ...(place.coords ? { lat: place.coords.lat, lng: place.coords.lng } : {}) },
  }), [place, setPlace, detect, status, cities]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
