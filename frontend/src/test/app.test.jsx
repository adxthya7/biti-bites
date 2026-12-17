import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FilterPanel from "../components/FilterPanel";
import RestaurantCard from "../components/RestaurantCard";
import { ToastProvider } from "../components/Toast";
import { km, openLabel, rupees } from "../lib/format";

vi.mock("../lib/api", async (orig) => {
  const real = await orig();
  return { ...real, get: vi.fn(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});
import { api, get } from "../lib/api";
import { AuthProvider } from "../lib/auth";
import { LocationProvider } from "../lib/location";
import Detail from "../pages/Detail";
import { Login } from "../pages/Auth";

const wrap = (ui, path = "/") => render(
  <MemoryRouter initialEntries={[path]}><ToastProvider><AuthProvider><LocationProvider>{ui}</LocationProvider></AuthProvider></ToastProvider></MemoryRouter>);

const R = { id: 7, name: "Dosa Corner", kind: "restaurant", kind_label: "Restaurant", cuisines: ["South Indian"], rating: null, rating_count: 0, cost_for_two: 600, price_symbol: "₹₹", menu_count: 12, locality: "Indiranagar", city: "Bengaluru", distance_km: 0.4, open_now: true, pure_veg: true, images: [], is_favourite: false };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); get.mockResolvedValue([]); });

describe("format", () => {
  it("formats money, distance, status", () => {
    expect(rupees(1500)).toBe("₹1,500");
    expect(km(0.4)).toBe("400 m"); expect(km(2.345)).toBe("2.3 km");
    expect(openLabel(true).text).toBe("Open now"); expect(openLabel(false).text).toBe("Closed now"); expect(openLabel(null)).toBeNull();
  });
});

describe("RestaurantCard", () => {
  it("shows the catalog fields and links to details", () => {
    wrap(<RestaurantCard r={R} />);
    expect(screen.getByText("Dosa Corner")).toBeInTheDocument();
    expect(screen.getByText("South Indian")).toBeInTheDocument();
    expect(screen.getByText(/≈ ₹600 for two/)).toBeInTheDocument();
    expect(screen.getByText(/Indiranagar, Bengaluru/)).toBeInTheDocument();
    expect(screen.getByText("400 m")).toBeInTheDocument();
    expect(screen.getByText("Open now")).toBeInTheDocument();
    expect(screen.getByText("Pure veg")).toBeInTheDocument();
    expect(screen.getByText(/12 menu items/)).toBeInTheDocument();
    expect(screen.queryByText(/★|ratings/)).toBeNull();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/restaurants/7");
    expect(screen.getByRole("button", { name: /add to favourites/i })).toBeInTheDocument();
  });
  it("sends logged-out users to login when favouriting", async () => {
    wrap(<Routes><Route path="/" element={<RestaurantCard r={R} />} /><Route path="/login" element={<p>login page</p>} /></Routes>);
    await userEvent.click(screen.getByRole("button", { name: /add to favourites/i }));
    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("FilterPanel", () => {
  const kinds = [{ slug: "cafe", name: "Cafés" }];
  const base = { cuisines: [{ slug: "biryani", name: "Biryani" }], kinds, onChange: vi.fn(), onReset: vi.fn() };
  it("every filter control reports a change", async () => {
    const onChange = vi.fn();
    render(<FilterPanel {...base} onChange={onChange} values={{}} hasCoords />);
    const aside = screen.getByRole("complementary", { name: /filters/i });
    const click = async (t) => userEvent.click(Array.from(aside.querySelectorAll("button")).find((b) => b.textContent === t));
    for (const [name, patch] of [["Biryani", { cuisine: "biryani" }], ["Cafés", { kind: ["cafe"] }], ["4.0+", { min_rating: "4" }], ["Open now", { open_now: "1" }], ["Pure veg", { pure_veg: "1" }], ["Within 3 km", { max_distance: "3" }], ["Independent (not a chain)", { independent: "1" }]]) {
      await click(name);
      expect(onChange).toHaveBeenLastCalledWith(patch);
    }
    await userEvent.click(within(aside).getByRole("button", { name: "Price band ₹₹" }));
    expect(onChange).toHaveBeenLastCalledWith({ price_band: ["2"] });
    await click("₹600 – ₹1,000");
    expect(onChange).toHaveBeenLastCalledWith({ min_cost: "600", max_cost: "1000" });
  });
  it("does not offer filters the data cannot support", () => {
    render(<FilterPanel {...base} values={{}} hasCoords={false} />);
    for (const t of [/outdoor/i, /parking/i, /non-veg/i, /family/i]) expect(screen.queryByText(t)).toBeNull();
    expect(screen.getByText(/share your location/i)).toBeInTheDocument();
  });
});

describe("Detail external links", () => {
  const detail = { ...R, address: "1 MG Rd", hours: [], map_bbox: [77.59, 12.89, 77.61, 12.91], source_url: "https://indiarestros.com/restaurant/x", latitude: 12.9, longitude: 77.6,
    links: { directions: "https://www.google.com/maps/dir/?api=1&destination=12.9,77.6", booking: [
      { platform: "swiggy", url: "https://www.swiggy.com/restaurants/dosa-1", verified: true, supports_booking: true, label: "Book on Swiggy" },
      { platform: "zomato", url: "https://www.google.com/search?q=x", verified: false, supports_booking: false, label: "Search on Zomato" }] } };
  it("renders the three buttons, honest about verification, opening in new tabs", async () => {
    get.mockImplementation((url) => Promise.resolve(url.startsWith("/restaurants/7/reviews") ? { items: [], total: 0, pages: 1, page: 1, distribution: {}, mine: null } : url.startsWith("/restaurants/") ? detail : []));
    wrap(<Routes><Route path="/restaurants/:id" element={<Detail />} /></Routes>, "/restaurants/7");
    const sw = await screen.findByTestId("link-swiggy");
    expect(sw).toHaveTextContent("BOOK ON SWIGGY");
    expect(sw).toHaveAttribute("href", "https://www.swiggy.com/restaurants/dosa-1");
    expect(sw).toHaveAttribute("target", "_blank"); expect(sw).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByTestId("link-zomato")).toHaveTextContent("SEARCH ON ZOMATO");
    expect(screen.getByText(/Not verified/)).toBeInTheDocument();
    expect(screen.getByTestId("link-directions")).toHaveAttribute("href", expect.stringContaining("destination=12.9,77.6"));
    expect(screen.getByRole("link", { name: /view source listing/i })).toHaveAttribute("href", "https://indiarestros.com/restaurant/x");
    expect(screen.getByText(/Opening hours aren’t listed/)).toBeInTheDocument();
  });
});

describe("Login", () => {
  it("shows server error", async () => {
    api.post.mockRejectedValue({ response: { status: 401, data: { detail: "Incorrect email or password" } } });
    wrap(<Login />);
    await userEvent.type(screen.getByLabelText("Email"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Incorrect email or password"));
  });
});
