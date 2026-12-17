import { createContext, useCallback, useContext, useState } from "react";

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, tone = "ok") => {
    const id = Math.random();
    setItems((l) => [...l, { id, text, tone }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lift ${t.tone === "error" ? "bg-red-700" : "bg-ink"}`}>{t.text}</div>)}
      </div>
    </Ctx.Provider>
  );
}
