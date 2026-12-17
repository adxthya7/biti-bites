# BITI BITES — Discover. Explore. Dine.

An India-wide restaurant discovery app. The catalog lives in your own PostgreSQL database, loaded from CSV exports
(currently 239,569 restaurants across 12 cities). Booking happens on Swiggy / Zomato; directions open Google Maps.

**Stack:** React + Vite + Tailwind + Framer Motion + Axios + React Router · FastAPI + SQLAlchemy + Pydantic + JWT · PostgreSQL + Alembic.
No paid API keys are required to run it.

## What is real, and what is not

| Feature | Status |
|---|---|
| Search by name, cuisine, locality, city, PIN; filters; sorting; pagination; nearby (GPS) | Works on the imported data (tested) |
| Open now / Open late | Computed from the `hours` column (IST). Restaurants with no listed hours are never shown as open |
| Ratings and reviews | **Community only.** The CSVs contain no ratings, so every restaurant starts unrated. "Top rated" lists only reviewed places |
| Photos | None in the data. Cards show an illustrated tile. Admins can attach images (Cloudinary or URL) per restaurant |
| Phone, website | Not in the data, so not shown |
| Swiggy / Zomato buttons | A direct link is shown **only after an admin has saved it and marked it verified**. Otherwise the button reads "Search on Swiggy/Zomato" and opens a web search. No URL is ever guessed |
| Directions | `https://www.google.com/maps/dir/?api=1&destination=lat,lng`, no key needed |
| Map on details page | OpenStreetMap embed, no key needed |
| Filters dropped (no data behind them) | Outdoor seating, parking, family, non-veg, Google reviews. "Vegetarian" means pure-veg listings |
| BITI AI | Rule-based parser by default; optional LLM parsing with `ANTHROPIC_API_KEY`. It only builds filters and queries the database. Asks it cannot support (e.g. "romantic") are reported, not guessed |
| Swiggy Builders Club (Dineout API) | Invite-based; not integrated. Link storage is modular (`app/services/links.py`) so an approved API can be added |

Restaurants can be closed or have moved since the data was exported. The details page says so.

## Data, licence and attribution

The CSVs are exports from **IndiaRestros (indiarestros.com)**; their downloads page permits personal and commercial use under their terms.
Please keep these obligations:

- Credit "IndiaRestros (indiarestros.com)" and link to the source page when showing a place (the app does both: footer, `/sources`, details page).
- Location/hours fields derive from OpenStreetMap: "© OpenStreetMap contributors, ODbL 1.0". If you publish the database itself,
  ODbL share-alike may apply. Get legal advice before redistributing the data.
- Do not use the data to send unsolicited messages (their terms).
- Check the terms yourself: <https://indiarestros.com>. Brand, name and logo of IndiaRestros are not used here.

## Loading restaurants

```bash
cd backend
python -m app.importer path/to/*.csv --report-dir ../reports
```

It validates every row and is safe to re-run (already imported ids are skipped). It:

- rejects missing id/name/city, coordinates outside India, unknown kinds, names over 150 chars, and rows more than 60 km from their city's centre;
- merges duplicates (same city + name + location within ~100 m), keeping the best row and uniting cuisines;
- fixes obvious mislabels (e.g. a burger chain tagged "sweets"), flags chains (same name ≥ 5 times in a city), scores completeness;
- parses opening hours into queryable day/minute ranges (overnight spans handled).

Reports written to `--report-dir`: `rejected.csv`, `merged.csv`, `import-summary.json`.
Last real run: 260,259 rows read → 239,569 imported, 583 rejected, 20,107 merged. 132,102 have usable hours, 148,572 a cost for two.

## Run locally

```bash
# 1. database
createdb biti   # needs the pg_trgm extension (included with PostgreSQL contrib)

# 2. backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # set DATABASE_URL and JWT_SECRET
alembic upgrade head
python -m app.importer ../data/*.csv --report-dir ../reports
python -m app.cli make-admin you@example.com   # after you sign up in the app
uvicorn app.main:app --reload   # API docs at http://localhost:8000/docs

# 3. frontend
cd ../frontend
npm install
npm run dev                     # http://localhost:5173 (proxies /api to :8000)
```

## Admin

`/admin` (role `admin`): overview, users, review moderation, restaurant search/add/edit/hide, and **booking-link verification**:
paste the Swiggy or Zomato page URL (host is validated), open it yourself, confirm it is the right restaurant, click Verify.
Editing a link resets its verification.

## Tests

```bash
cd backend  && pytest -q                 # 41 tests: importer, hours, search, filters, auth, reviews, favourites, links, admin, AI
cd frontend && npm test                  # 7 React Testing Library tests
cd frontend && npx playwright test       # 14 browser tests (desktop + Pixel 7); builds its own biti_e2e database from a small sample CSV
```

The Playwright run needs databases `biti_e2e` and `biti_test` to exist (user `biti`).

## Deploy

- **Database:** managed PostgreSQL 14+ (Render, Railway, Neon, Supabase). Run `CREATE EXTENSION pg_trgm;` if your provider requires it.
- **Backend (Render):** `render.yaml` is included. Set `CORS_ORIGINS` and `FRONTEND_URL` to your frontend origin. `JWT_SECRET` is generated.
  After the first deploy, run the importer once from a shell with `DATABASE_URL` set (the CSVs are not in the repo).
- **Frontend (Vercel):** root `frontend`, build `npm run build`, output `dist`. Set `VITE_API_URL` to `https://<api-host>` (the app adds `/api`). `vercel.json` handles SPA routes.
- Optional: `SMTP_*` (password-reset emails), `CLOUDINARY_*` (image uploads), `SENTRY_DSN`, `ANTHROPIC_API_KEY`.
- Rate limiting is per process and in-memory; run one worker, or put a shared limiter in front for multiple.

## Environment variables

See `backend/.env.example`. Secrets stay on the server; the frontend never receives a private key.
