# ParkSetu Nagpur · पार्कसेतु नागपुर

Mobile-first, high-contrast black-and-white web app helping Nagpur drivers find legal side-lane parking near congested main streets in **Sitabuldi, Dharampeth, and Sadar**.

## Tech Stack
- **Vite + Vanilla JS** (zero heavy frameworks)
- **Leaflet.js** + monochrome CartoDB Positron (OpenStreetMap) tiles
- **Supabase** (`@supabase/supabase-js`) using only the public `anon` key

## 1. Supabase Setup

1. Create a project on [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) (if your tables are already created, verify `places` includes `legal_status` and `source`, and that `reports` is added to the `supabase_realtime` publication).
3. Run [`supabase/seed.sql`](supabase/seed.sql) to insert 12 sample places across Sitabuldi, Dharampeth, and Sadar plus **30 sample reports** so green, yellow, red, and grey pins are immediately visible.

## 2. Local Development

```bash
cd parksetu-web
npm install
cp .env.example .env
# Edit .env and add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Open `http://localhost:5173`.

## 3. Deploy (Vercel or Netlify)

### Vercel
1. Push this repo to GitHub.
2. In Vercel, **Add New Project** → import `parksetu-nagpur` → set **Root Directory** to `parksetu-web`.
3. Build Command: `npm run build` · Output Directory: `dist`.
4. Add Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Click **Deploy**.

### Netlify
1. In Netlify, **Add new site** → **Import an existing project** → select `parksetu-nagpur`.
2. Base directory: `parksetu-web` · Build command: `npm run build` · Publish directory: `dist`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Site configuration → Environment variables**.
4. Deploy!

## 4. Test Checklist

- [ ] **360px Mobile Layout**: Open DevTools at `360×800` — header, area filter chips, legend, map, and both bottom CTAs fit with no horizontal overflow.
- [ ] **Map & Legal Filter**: All `notified` and `no_sign_seen` places render; `unverified` places (`Jhansi Rani Sq Unverified Alley`) do **not** appear on the map.
- [ ] **Area Filter**: Tapping `Sitabuldi`, `Dharampeth`, `Sadar`, and `All` filters pins and pans the map.
- [ ] **Place Sheet & Legal Chip**: Tapping a pin opens the bottom sheet showing name, area, main road, status chip, `"Last confirmed X min ago · N reports"`, legal chip (`Police-notified` or `No sign seen, check on site`), `"Legal parking: yes"`, and `"Crowd-reported. Follow signs on site."`.
- [ ] **1-Tap Report & Cooldown**: Tapping any of the 3 report buttons inserts a row into `reports` and updates the map; tapping again within 10 minutes shows the friendly bilingual cooldown message.
- [ ] **Parked Here Banner**: Tapping `"Parked here? Tell others in 1 tap"` opens the nearest lane's report sheet.
- [ ] **Find Free Side Lane Near Me**: Lists the 3 nearest `green`/`yellow` lanes with walking distance in metres and a Google Maps `Navigate` link; denying location shows the area fallback buttons.
- [ ] **Realtime**: Submitting a report in one browser tab updates pin colours in a second open tab without reloading.
- [ ] **Impact & About**: `Impact` shows today's report count + 45-min confirmed lanes; `?` shows the 3-line How it works popup.
