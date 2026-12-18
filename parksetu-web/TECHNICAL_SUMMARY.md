# ParkSetu Nagpur — Technical Architecture & Summary

## 1. System Architecture

```text
Driver's Browser (Mobile / Desktop)
  ├── UI & Logic: Vite + Vanilla JS (index.html, src/main.js, src/utils.js, src/i18n.js)
  ├── Map Tiles:  Leaflet.js ──HTTPS──▶ OpenStreetMap (tile.openstreetmap.org, CSS grayscale)
  └── Data & Live Sync: @supabase/supabase-js (anon/publishable key only)
        ├── REST Read:      GET  place_status (view)
        ├── REST Insert:    POST reports (table)
        └── WebSocket:      Realtime channel ('reports-live') on reports INSERT
              │
              ▼
      Supabase PostgreSQL
        ├── places table (verified & unverified side lanes)
        ├── reports table + reports_limit trigger (10-min per-device cooldown)
        └── place_status view (45-min live aggregation → green / yellow / red / grey)
```

---

## 2. Database Layer (Supabase / PostgreSQL)

Defined in `supabase/schema.sql` and seeded by `supabase/seed.sql`:

- **`places` table**: Stores `id` (UUID), `name`, `area` (`Sitabuldi` / `Dharampeth` / `Sadar`), `main_road`, `lat`, `lng`, `lane_type`, `parking_allowed`, `legal_status` (`'notified' | 'no_sign_seen' | 'unverified'`), `source`, `note`.
- **`reports` table**: Stores `id`, `place_id` (FK to `places` with `on delete cascade`), `status` (`'both' | 'two_wheeler' | 'full'`), `device_id`, `created_at`, indexed on `(place_id, created_at desc)`.
- **Anti-spam trigger (`limit_reports()` / `reports_limit`)**: `BEFORE INSERT` trigger on `reports` that rejects any insert if the same `(place_id, device_id)` already has a row within `now() - interval '10 minutes'`, raising `'Please wait before reporting this place again'`.
- **`place_status` view**: Left-joins `places` with `reports` from the last **45 minutes** (`created_at > now() - interval '45 minutes'`) and computes:
  - `report_count`, `last_report_at`
  - `color`: `'grey'` (0 reports), `'red'` (`full` > 50%), `'green'` (`both` > 50%), else `'yellow'`.
- **Row Level Security (RLS) & Realtime**:
  - `places` and `reports` allow `select` for `anon`; `reports` allows `insert` for `anon` with valid status; `place_status` is granted `select` to `anon`.
  - `alter publication supabase_realtime add table reports;` enables live `INSERT` broadcasts.
- **Seed data (`supabase/seed.sql`)**: 12 Nagpur places (11 visible + 1 `unverified` lane hidden by the app) and 30 recent reports across Sitabuldi, Dharampeth, and Sadar.

---

## 3. Frontend Modules (`parksetu-web/`)

- **`index.html` & `src/styles.css`**:
  - Strictly black-and-white, high-contrast mobile-first UI (360px+ compatible). The only colour on the page is the status pins, legend dots, and status chips.
  - Contains the header (`EN | हिं | मरा` switcher, `Impact`, `?` About), area + `4W Car only` filter bar, legend, full-screen `#map`, floating bottom CTAs, `#place-sheet`, `#nearest-sheet`, `#impact-modal`, `#about-modal`, and `#toast`.
- **`src/config.js`**:
  - Reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `import.meta.env` (stored locally in gitignored `.env`).
- **`src/i18n.js`**:
  - Full `TRANSLATIONS` dictionary for English (`en`), Hindi (`hi`), and Marathi (`mr`), persisted in `localStorage` (`parksetu_lang`).
- **`src/utils.js`**:
  - `filterVisiblePlaces(places, area, carOnly)`: Excludes `legal_status === 'unverified'`, filters by area, and optionally filters to `color === 'green'` for `4W Car only`.
  - `haversineMeters()`, `findNearestPlace()`, `findNearestAvailable()`: Computes walking distance in metres and ranks nearest lanes.
  - `getOrCreateDeviceId()`: Generates and persists a random UUID in `localStorage` (`parksetu_device_id`).
  - `friendlyReportError()`, `getLegalChipText()`, `getStatusLabel()`, `formatMinutesAgo()`, `googleMapsDirUrl()`.
- **`src/main.js`**:
  - Initializes Leaflet on `#map` centered on Sitabuldi (`[21.1468, 79.0865]`) with OpenStreetMap tiles + `.bw-fallback` grayscale filter.
  - Loads `place_status` from Supabase, handles `?place=<id>` QR deep-links, binds 1-tap report inserts, geolocation flows, `Impact` stats + 5-item live activity feed, `About` modal, and subscribes to `postgres_changes` `INSERT`s on `reports`.
- **`tests/utils.test.mjs`**:
  - 7 Node unit tests covering visibility filtering, `unverified` exclusion, `4W Car only` filtering, distance calculation, legal chips, cooldown errors across `en`/`hi`/`mr`, and `device_id` persistence.

---

## 4. End-to-End Flows

1. **Map Load / QR Scan**: App queries `place_status` → `filterVisiblePlaces` removes `unverified` rows → renders coloured pins. If `?place=<id>` is in the URL, the map zooms to that lane and opens `#place-sheet`.
2. **1-Tap Report**: User taps a pin (or `"Parked here? Tell others in 1 tap"` via geolocation) → taps `Space for both` / `Only two-wheeler` / `No space` → `supabase.from('reports').insert({ place_id, status, device_id })`. If within 10 minutes on the same device+place, the Postgres trigger rejects it and the UI shows a friendly cooldown message.
3. **Realtime Sync**: Every `INSERT` on `reports` triggers the `reports-live` channel callback → `fetchPlaces()` re-queries `place_status` → all open clients update pin colours and the `Impact` panel without refreshing.

---

## 5. GitHub & Deployment

- **Repository**: `https://github.com/chetanthakre-pixel/parksetu-nagpur` (`main` branch).
- **Security**: `.gitignore` excludes `.env`, `.env.local`, `node_modules/`, and `dist/`. Only the public `VITE_SUPABASE_ANON_KEY` is used in frontend config.
- **Deploy**: Point **Vercel** or **Netlify** to `parksetu-web`, build command `npm run build`, output `dist`, with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set in environment variables.
