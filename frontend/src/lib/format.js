export const rupees = (n) => (n == null ? null : "₹" + Number(n).toLocaleString("en-IN"));
export const km = (d) => (d == null ? null : d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);
export const num = (n) => Number(n || 0).toLocaleString("en-IN");
export const dateShort = (iso) => (iso ? new Date(iso).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" }) : "");
export const openLabel = (open) => (open === true ? { text: "Open now", cls: "text-emerald-700 bg-emerald-50" } : open === false ? { text: "Closed now", cls: "text-red-700 bg-red-50" } : null);
export const shareUrl = (id) => `${window.location.origin}/restaurants/${id}`;
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const EMOJI = { cafe: "☕", bakery: "🥐", sweets: "🍮", bar: "🍸", dhaba: "🍛", "fast-food": "🍔", "cloud-kitchen": "📦", "food-court": "🍽️", restaurant: "🍽️" };
const CUISINE_EMOJI = { biryani: "🍚", pizza: "🍕", chinese: "🥡", "south indian": "🥞", "north indian": "🍛", italian: "🍝", desserts: "🍨", coffee: "☕", tea: "🍵", rolls: "🌯", momos: "🥟", seafood: "🦐", sandwich: "🥪", "street food": "🥘", japanese: "🍣", mexican: "🌮", thai: "🍜" };
export function emojiFor(r) {
  for (const c of r.cuisines || []) if (CUISINE_EMOJI[c.toLowerCase()]) return CUISINE_EMOJI[c.toLowerCase()];
  return EMOJI[r.kind] || "🍽️";
}
const TINTS = ["#FBE9E7", "#FFF1DD", "#FCE4EC", "#F3E5D8", "#FDEBD0", "#F8E1E4"];
export const tintFor = (id) => TINTS[id % TINTS.length];
