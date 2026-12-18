"""ParkSetu Nagpur - crowd-reported side-lane parking map.

Run:  uvicorn main:app --reload
Deploy start command (Render): uvicorn main:app --host 0.0.0.0 --port $PORT
"""
import json
import os
import sqlite3
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE = Path(__file__).parent
DB_PATH = os.environ.get("DB_PATH", str(BASE / "parksetu.db"))
SPOTS = json.loads((BASE / "spots.json").read_text(encoding="utf-8"))
SPOT_IDS = {s["id"] for s in SPOTS}

WINDOW_MIN = 60          # reports older than this are ignored
FRESH_MIN = 20           # reports newer than this count as "fresh"
COOLDOWN_SEC = 300       # same device, same spot: one report per 5 minutes
IP_CAP_5MIN = 40         # max reports per IP per 5 minutes (shared networks allowed)
NEAR_METRES = 300        # reporter within this distance = verified on-site
LEVELS = {"both": "green", "two": "yellow", "none": "red"}

app = FastAPI(title="ParkSetu Nagpur")


def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with db() as con:
        con.execute(
            """CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                spot_id TEXT NOT NULL,
                level TEXT NOT NULL,
                ts REAL NOT NULL,
                client TEXT NOT NULL,
                onsite INTEGER NOT NULL DEFAULT 0
            )"""
        )
        con.execute("CREATE INDEX IF NOT EXISTS idx_spot_ts ON reports(spot_id, ts)")
        con.execute(
            """CREATE TABLE IF NOT EXISTS cooldown (
                spot_id TEXT NOT NULL, key TEXT NOT NULL, ts REAL NOT NULL,
                PRIMARY KEY (spot_id, key)
            )"""
        )


init_db()


class ReportIn(BaseModel):
    spot_id: str
    level: str = Field(pattern="^(both|two|none)$")
    client: str = Field(min_length=8, max_length=64)
    onsite: bool = False  # browser says the reporter is within NEAR_METRES of the spot


def compute_status(rows, now):
    """Weighted vote over recent reports.

    Each report weighs more when it is recent (linear decay across WINDOW_MIN)
    and when the reporter was physically near the spot (1.0 vs 0.5).
    The colour with the highest total weight wins; ties go to the newest report.
    """
    if not rows:
        return {"color": "grey", "reports": 0, "updated": None, "fresh": False}
    score = {"green": 0.0, "yellow": 0.0, "red": 0.0}
    newest = rows[0]
    for r in rows:
        age_min = (now - r["ts"]) / 60
        w = max(0.1, 1 - age_min / WINDOW_MIN) * (1.0 if r["onsite"] else 0.5)
        score[LEVELS[r["level"]]] += w
        if r["ts"] > newest["ts"]:
            newest = r
    top = max(score.values())
    leaders = [c for c, v in score.items() if abs(v - top) < 1e-9]
    color = LEVELS[newest["level"]] if len(leaders) > 1 else leaders[0]
    age = (now - newest["ts"]) / 60
    return {
        "color": color,
        "reports": len(rows),
        "updated": newest["ts"],
        "fresh": age <= FRESH_MIN,
        "onsite_reports": sum(1 for r in rows if r["onsite"]),
    }


@app.get("/api/spots")
def get_spots():
    now = time.time()
    with db() as con:
        rows = con.execute(
            "SELECT spot_id, level, ts, onsite FROM reports WHERE ts >= ? ORDER BY ts DESC",
            (now - WINDOW_MIN * 60,),
        ).fetchall()
    by_spot = {}
    for r in rows:
        by_spot.setdefault(r["spot_id"], []).append(r)
    out = []
    for s in SPOTS:
        st = compute_status(by_spot.get(s["id"], []), now)
        out.append({**s, **st})
    return {"now": now, "spots": out}


@app.post("/api/report")
def post_report(body: ReportIn, request: Request):
    if body.spot_id not in SPOT_IDS:
        raise HTTPException(404, "Unknown spot")
    now = time.time()
    ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "?")
    ip = ip.split(",")[0].strip()
    # Per-device cooldown per spot. IPs are shared on Indian mobile networks and campus Wi-Fi,
    # so the IP only gets a generous overall cap (flood protection), not a per-spot cooldown.
    with db() as con:
        last = con.execute(
            "SELECT ts FROM cooldown WHERE spot_id=? AND key=?", (body.spot_id, body.client)
        ).fetchone()
        if last and now - last["ts"] < COOLDOWN_SEC:
            wait = int(COOLDOWN_SEC - (now - last["ts"]))
            raise HTTPException(429, f"Already reported here recently. Try again in {wait // 60 + 1} min.")
        recent_ip = con.execute(
            "SELECT COUNT(*) c FROM cooldown WHERE key=? AND ts >= ?", ("ip:" + ip, now - 300)
        ).fetchone()["c"]
        if recent_ip >= IP_CAP_5MIN:
            raise HTTPException(429, "Too many reports from this network. Try again in a few minutes.")
        con.execute(
            "INSERT INTO reports(spot_id, level, ts, client, onsite) VALUES (?,?,?,?,?)",
            (body.spot_id, body.level, now, body.client, int(body.onsite)),
        )
        con.execute("INSERT OR REPLACE INTO cooldown(spot_id, key, ts) VALUES (?,?,?)", (body.spot_id, body.client, now))
        # one row per report for the IP cap (spot_id suffixed with the timestamp so rows stay unique)
        con.execute(
            "INSERT OR REPLACE INTO cooldown(spot_id, key, ts) VALUES (?,?,?)", (f"{body.spot_id}@{now}", "ip:" + ip, now)
        )
    return {"ok": True}


@app.get("/api/stats")
def stats():
    now = time.time()
    with db() as con:
        total = con.execute("SELECT COUNT(*) c FROM reports").fetchone()["c"]
        last_hour = con.execute("SELECT COUNT(*) c FROM reports WHERE ts >= ?", (now - 3600,)).fetchone()["c"]
        devices = con.execute("SELECT COUNT(DISTINCT client) c FROM reports").fetchone()["c"]
    return {"spots": len(SPOTS), "reports_total": total, "reports_last_hour": last_hour, "devices": devices}


@app.get("/")
def index():
    return FileResponse(BASE / "static" / "index.html")


app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")
