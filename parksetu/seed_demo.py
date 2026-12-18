"""Post SAMPLE reports so the map has colours for a demo.  These are not real observations.

Usage: python seed_demo.py http://localhost:8000
"""
import json
import random
import sys

import requests

base = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8000"
spots = requests.get(base + "/api/spots", timeout=20).json()["spots"]
random.seed(7)
mix = ["both", "two", "none"]
ok = 0
for i, s in enumerate(spots):
    if i % 5 == 4:  # leave about one in five grey, like a real quiet lane
        continue
    level = random.choices(mix, weights=[3, 3, 3])[0]
    for d in range(random.randint(1, 3)):
        r = requests.post(
            base + "/api/report",
            json={"spot_id": s["id"], "level": level, "client": f"demo-device-{i}-{d}-xx", "onsite": True},
            timeout=20,
        )
        ok += r.ok
print("posted", ok, "sample reports")
