# ParkSetu Nagpur

A QR-scannable website that shows where side-lane parking is likely to be free in **Sitabuldi, Dharampeth and Sadar**, using live reports from the people parking there.

- Green: space for two-wheelers and four-wheelers
- Yellow: maybe space (two-wheeler only)
- Red: very hard to find parking
- Grey: no recent report

Built for Junction 2027, Problem 1: *Hidden Parking in Nagpur's Side Lanes*. It builds on the team's research repo (ParkSetu concept, ashshiv123/Nagpur_Parking_Problem).

## How it works

1. A driver scans the QR (or opens the link) and sees a map of candidate side lanes plus the Sitabuldi multi-level parking.
2. At a spot, they tap one of three buttons: **Space for 2W & 4W**, **Space for 2W only**, **No space**.
3. The map colour updates for everyone within seconds (it also refreshes every 30 s).

### Why you can trust the colours (the "do drivers trust it enough" answer)

- **Reports expire.** Only the last 60 minutes count, and newer reports weigh more. A pin goes grey with no reports, and looks faded when its newest report is older than 20 minutes.
- **On-site reports count double.** If the reporter's phone is within 300 m of the spot, the report weighs 1.0, otherwise 0.5.
- **Majority wins.** The colour with the highest weighted total wins; ties go to the newest report.
- **Anti-spam.** One report per device per spot every 5 minutes, plus a flood cap per network.
- **Honest labelling.** The app says it is crowd-reported and tells drivers to follow NMC / Traffic Police signs. It never claims a lane is legal to park in.

## Run locally

```bash
pip install -r requirements.txt
uvicorn main:app --reload
# open http://localhost:8000
```

## Deploy (Render, free tier, about 5 minutes)

1. Push this folder to a GitHub repo.
2. On render.com: **New > Web Service**, pick the repo.
3. Runtime: Python 3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Open the URL Render gives you, then run `python make_qr.py https://your-app.onrender.com` to get the QR image.

Notes:
- The free tier **sleeps after inactivity** (first load can take about 30 s). Open the site once just before the demo.
- SQLite lives on the instance disk, so **reports reset when Render redeploys or restarts**. That is fine for a demo. For persistence, set `DB_PATH` to a persistent disk path or swap in Postgres.

## Fixing the pin positions (important)

The research repo has no verified lane-by-lane list or coordinates, so the pins in `spots.json` are **approximate candidate locations** near the squares and roads named in the research. Before the demo:

1. Open the site with `?edit=1` (for example `http://localhost:8000/?edit=1`).
2. Tap the exact lane on the map. The latitude/longitude is shown and copied to your clipboard.
3. Paste it into that spot's entry in `spots.json`, and rename the spot to the real lane name.

You can also add or remove spots there. Restart the server after editing.

## Demo data

`python seed_demo.py http://localhost:8000` posts sample reports so the map is not all grey. **These are sample reports, not real observations. Say so in your demo**, and remove them (delete `parksetu.db`) before real use.

## API

- `GET /api/spots` : all spots with current colour, report count, last update
- `POST /api/report` : `{spot_id, level: both|two|none, client, onsite}`
- `GET /api/stats` : spots, total reports, reports in the last hour, distinct devices (handy for the "how do we know it works" slide)

## Next steps (not in this version)

- Official legal verification of each lane with NMC / Traffic Police, as described in the research
- Authority dashboard with utilisation by area and hour
- Marshal or shopkeeper accounts whose reports carry higher weight
- WhatsApp and IVR channels for users without smartphones
