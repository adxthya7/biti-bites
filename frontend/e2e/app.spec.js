import { expect, test } from "@playwright/test";

const email = () => `u${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
async function signup(page, name = "Asha Rao") {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email());
  await page.getByLabel("Password").fill("Passw0rd1");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page).toHaveURL("/");
}
const setCity = async (page, city = "Chennai") => {
  await page.addInitScript((c) => localStorage.setItem("biti.place", JSON.stringify({ city: c, source: "manual" })), city);
};

test("home page shows brand, hero, sections and real catalog data", async ({ page }) => {
  await setCity(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Discover the Best Restaurants Around You.");
  for (const l of ["Home", "Explore Restaurants", "Cities", "Cuisines", "Top Rated", "About Us", "Login", "Sign Up"]) await expect(page.getByRole("link", { name: l, exact: true }).first()).toBeVisible();
  const glance = page.getByLabel("Catalog at a glance");
  await expect(glance).toContainText("Restaurants");
  await expect(page.getByRole("heading", { name: "Popular Cities" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Explore by Cuisine" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Budget-Friendly Restaurants" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Restaurants Near You" })).toBeVisible();
  await expect(page.getByText("Share your location to see nearby places")).toBeVisible();
  await expect(page.getByText("No member ratings yet")).toBeVisible();
  await expect(page.getByText("Dosa Corner").first()).toBeVisible();
});

test("explore: search, filters and sorting use real data", async ({ page }) => {
  await setCity(page);
  await page.goto("/explore");
  await expect(page.getByText("34 restaurants")).toBeVisible();
  await page.getByRole("button", { name: "Pure veg" }).click();
  await expect(page.getByText("2 restaurants", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/pure_veg=1/);
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await page.getByRole("button", { name: "Price band ₹₹₹₹" }).click();
  await expect(page.getByRole("heading", { name: "Grand Steakhouse" })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await page.getByRole("button", { name: "Cafés" }).click();
  await expect(page.getByRole("heading", { name: "Bean Brew" })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await page.getByRole("button", { name: "Open now" }).click();
  await expect(page.getByRole("heading", { name: "Bean Brew" })).toBeVisible();   // 24/7, open at any hour
  await expect(page.getByRole("heading", { name: "Plain Eatery" })).toHaveCount(0); // no hours listed, never claimed open
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await page.getByLabel("Sort by").selectOption("price_high");
  await expect(page.locator("article h3").first()).toHaveText("Grand Steakhouse");
  await page.getByLabel("Sort by").selectOption("price_low");
  await expect(page.locator("article h3").first()).not.toHaveText("Grand Steakhouse");
  await page.getByLabel("Search restaurants").fill("biryani");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Biryani House" })).toBeVisible();
});

test("outdoor, parking and non-veg filters are not offered", async ({ page }) => {
  await setCity(page);
  await page.goto("/explore");
  for (const t of ["Outdoor seating", "Parking", "Non-vegetarian"]) await expect(page.getByRole("button", { name: t })).toHaveCount(0);
});

test("autocomplete suggests and opens a restaurant", async ({ page }) => {
  await setCity(page);
  await page.goto("/");
  await page.getByLabel("Search restaurants").fill("Bean");
  await page.getByRole("option", { name: /Bean Brew/ }).click();
  await expect(page).toHaveURL(/\/restaurants\/\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bean Brew");
});

test("cities page lists imported cities with counts", async ({ page }) => {
  await page.goto("/cities");
  await expect(page.getByRole("link", { name: /Chennai/ }).first()).toBeVisible();
  await expect(page.getByText(/34 restaurants/).first()).toBeVisible();
  await page.getByRole("link", { name: /Surat/ }).first().click();
  await expect(page.getByRole("heading", { name: "Surat Dhaba" })).toBeVisible();
});

test("sources page credits IndiaRestros and OpenStreetMap", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByText(/IndiaRestros/).first()).toBeVisible();
  await expect(page.getByText(/OpenStreetMap/).first()).toBeVisible();
});

test("details page: honest booking buttons, directions, source credit", async ({ page, context }) => {
  await setCity(page);
  await page.goto("/explore");
  await page.getByRole("heading", { name: "Dosa Corner" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dosa Corner");
  await expect(page.getByText("Monday")).toBeVisible();
  const sw = page.getByTestId("link-swiggy");
  await expect(sw).toHaveText("SEARCH ON SWIGGY");
  expect(await sw.getAttribute("href")).toContain("google.com/search?q=site%3Aswiggy.com");
  await expect(page.getByTestId("link-zomato")).toHaveText("SEARCH ON ZOMATO");
  await expect(page.getByText("Not verified").first()).toBeVisible();
  const dir = await page.getByTestId("link-directions").getAttribute("href");
  expect(dir).toContain("destination=13.085,80.2101");
  await expect(page.getByRole("link", { name: /view source listing/i })).toHaveAttribute("href", /indiarestros\.com/);
  await expect(page.getByRole("heading", { name: "BITI BITES community reviews" })).toBeVisible();
  await expect(page.getByText(/Google reviews/)).toHaveCount(0);
  await context.route("https://www.google.com/**", (r) => r.fulfill({ body: "ok", contentType: "text/html" }));
  const popup = context.waitForEvent("page");
  await page.getByTestId("link-directions").click();
  expect((await popup).url()).toContain("https://www.google.com/maps/dir/?api=1&destination=13.085,80.2101");
});

test("signup, favourite, review lifecycle, logout", async ({ page }) => {
  await setCity(page);
  await signup(page);
  await page.goto("/explore");
  await page.getByRole("button", { name: "Add to favourites" }).first().click();
  await expect(page.getByText("Saved to favourites")).toBeVisible();
  await page.goto("/favourites");
  await expect(page.locator("article")).toHaveCount(1);
  await page.locator("article h3").click();
  await page.getByRole("radio", { name: "4 stars" }).click();
  await page.getByLabel("Your review").fill("Lovely crisp dosas, quick service");
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Review posted")).toBeVisible();
  await expect(page.getByText("Lovely crisp dosas, quick service")).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Your review").fill("Updated: still lovely dosas");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated: still lovely dosas")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Review deleted")).toBeVisible();
  await page.goto("/profile");
  await page.getByRole("button", { name: "Biryani" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Log out" }).click();
  await page.goto("/favourites");
  await expect(page).toHaveURL(/\/login/);
});

test("protected admin route blocks normal users", async ({ page }) => {
  await signup(page);
  await page.goto("/admin");
  await expect(page).toHaveURL("/");
});

test("geolocation granted shows distance; denied falls back to manual", async ({ browser }) => {
  const ctx = await browser.newContext({ geolocation: { latitude: 13.0855, longitude: 80.2105 }, permissions: ["geolocation"] });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: /Location:/ }).first().click();
  await page.getByRole("button", { name: "Use my current location" }).click();
  await expect(page.getByRole("button", { name: /Location: Near you/ }).first()).toBeVisible();
  await page.goto("/explore?sort=distance");
  await expect(page.locator("article").first()).toContainText(/\d+ m|\d\.\d km/);
  await expect(page.locator("article h3").first()).toHaveText("Dosa Corner");
  await ctx.close();

  const denied = await browser.newContext();
  const p2 = await denied.newPage();
  await p2.goto("/");
  await p2.getByRole("button", { name: /Location:/ }).first().click();
  await p2.getByRole("button", { name: "Use my current location" }).click();
  await p2.getByRole("button", { name: /Location:/ }).first().click();
  await expect(p2.getByText(/permission was denied/)).toBeVisible();
  await p2.getByRole("button", { name: "Chennai" }).click();
  await expect(p2.getByRole("button", { name: /Location: Chennai/ }).first()).toBeVisible();
  await denied.close();
});

test("locality search sets a manual location", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Location:/ }).first().click();
  await page.getByPlaceholder(/Search a locality/).fill("Anna");
  await page.getByRole("option", { name: /Anna Nagar/ }).click();
  await expect(page.getByRole("button", { name: /Location: Anna Nagar, Chennai/ }).first()).toBeVisible();
});

test("BITI AI converts language to filters and returns real results", async ({ page }) => {
  await page.goto("/ai");
  await page.getByLabel("Ask BITI AI").fill("pure veg restaurants in Chennai");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByText("Understood as:")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dosa Corner" })).toBeVisible();
  await expect(page.locator("article").first()).toBeVisible();
});

test("forgot password shows neutral message", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If that email is registered")).toBeVisible();
});

test("@mobile responsive: no horizontal scroll, menu, booking buttons", async ({ page }) => {
  await setCity(page);
  for (const path of ["/", "/explore", "/ai"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
  await page.getByRole("link", { name: "Explore Restaurants" }).last().click();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pure veg", exact: true }).click();
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.locator("article h3").first().click();
  await expect(page.getByTestId("link-swiggy")).toBeVisible();
  await expect(page.getByTestId("link-zomato")).toBeVisible();
  await expect(page.getByTestId("link-directions")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
