# ParkSetu Nagpur · पार्कसेतु नागपुर

**Live Demo:** `<YOUR_VERCEL_OR_NETLIFY_URL>`  
**Research Repo:** https://github.com/ashshiv123/Nagpur_Parking_Problem

## What the App Does
ParkSetu helps drivers in **Nagpur (Sitabuldi, Dharampeth, Sadar)** find legal side-lane parking near congested main streets using live, 45-minute crowd-reported availability:
- **Green:** Space for 2W & 4W · **Yellow:** 2W only / limited · **Red:** Full · **Grey:** No recent reports
- **Zero-friction & Multilingual:** No login/install, 1-tap reporting, **EN | हिं | मरा** switcher, `4W Car only` filter, `"Find free side lane near me"` with walking directions, WhatsApp share, `?place=<id>` QR deep-links, `"Suggest a missing lane"`, and offline/failure retry.
- **Trust & Anti-Spam:** Hides `unverified` places, shows legal status (`Police-notified` vs `No sign seen, check on site`), enforces a 10-minute per-device cooldown in PostgreSQL, and expires reports after 45 minutes.

> **Note:** The 30 reports in `supabase/seed.sql` are **SAMPLE DATA** for demonstration so live status colours are visible immediately.

## 1. Supabase Setup
1. Create a project on [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) (or run [`supabase/suggestions.sql`](supabase/suggestions.sql) if `places` and `reports` already exist).
3. Run [`supabase/seed.sql`](supabase/seed.sql) to insert sample places and **30 sample reports** (SAMPLE DATA).

## 2. Run Locally
```bash
cd parksetu-web
npm install
cp .env.example .env
# Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (public anon key only) in .env
npm run dev
```
Open `http://localhost:5173`.

## 3. Deploy (Vercel or Netlify)
- **Vercel:** Import `chetanthakre-pixel/parksetu-nagpur` → Root Directory `parksetu-web` → Build `npm run build` → Output `dist` → set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **Netlify:** Import repo → Base directory `parksetu-web` → Build `npm run build` → Publish `dist` → set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
