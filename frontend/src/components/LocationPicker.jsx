import * as Dialog from "@radix-ui/react-dialog";
import { LocateFixed, MapPin, X } from "lucide-react";
import { useState } from "react";
import { useLocationCtx } from "../lib/location";
import { num } from "../lib/format";
import Suggest from "./Suggest";

export default function LocationPicker({ className = "", variant = "pill" }) {
  const { label, place, setPlace, detect, status, cities } = useLocationCtx();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  const pickLocality = (s) => { setPlace({ city: s.city, locality: s.text, coords: { lat: s.latitude, lng: s.longitude }, source: "manual" }); setOpen(false); setText(""); };
  const choose = (c) => { setPlace({ city: c.name, source: "manual" }); setOpen(false); };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={`${variant === "pill" ? "btn btn-ghost" : "flex w-full items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-left text-sm"} ${className}`} aria-label={`Location: ${label}. Change location`}>
        <MapPin size={16} className="shrink-0 text-coral" aria-hidden /><span className="line-clamp-1 max-w-[12rem] font-medium">{label}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-4xl bg-paper p-6 shadow-lift">
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="font-display text-2xl font-semibold">Choose your location</Dialog.Title>
            <Dialog.Close aria-label="Close" className="rounded-full p-2 hover:bg-cream"><X size={18} /></Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Use your current location, search for a locality, or pick a city.</Dialog.Description>
          <button className="btn btn-primary w-full" onClick={() => { detect(); setOpen(false); }}><LocateFixed size={16} /> Use my current location</button>
          {status === "denied" && <p role="alert" className="mt-2 text-sm text-red-700">Location permission was denied. Pick a city or locality below.</p>}
          <div className="mt-5">
            <Suggest value={text} onChange={setText} kind="locality" onPick={pickLocality} placeholder="Search a locality or area" />
          </div>
          <p className="mb-2 mt-6 text-sm font-semibold text-ink/60">Cities</p>
          <div className="flex flex-wrap gap-2">
            {cities.map((c) => <button key={c.name} className="chip" aria-pressed={place.city === c.name && !place.locality && place.source === "manual"} onClick={() => choose(c)}>{c.name} <span className="ml-1.5 text-xs opacity-60">{num(c.count)}</span></button>)}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
