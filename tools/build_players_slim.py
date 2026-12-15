#!/usr/bin/env python3
"""Slim copy of Sleeper's player database (~2.5 MB gz) for the apps: only the fields they read (plus the depth-chart slot),
only players who can score. Written to data/players_slim.json (~10x smaller)."""
import json, os, sys, urllib.request

URL = "https://api.sleeper.app/v1/players/nfl"
KEEP = {"QB", "RB", "WR", "TE", "K", "DEF"}
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "players_slim.json")

# Sleeper lists these as DB; this league treats them as WR (Travis Hunter)
POS_FIX = {"12530": "WR"}

def main():
    req = urllib.request.Request(URL, headers={"Accept-Encoding": "identity", "User-Agent": "rumble-hub"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.load(r)
    out = {}
    for pid, m in data.items():
        if not m or not (m.get("team") or m.get("position") in KEEP):
            continue
        out[pid] = {k: m.get(k) or None for k in ("team", "position", "injury_status", "first_name", "last_name", "full_name")}
        if pid in POS_FIX: out[pid]["position"] = POS_FIX[pid]   # dual-eligible players, as this league plays them
        if m.get("team") and m.get("depth_chart_position"):   # NFL depth chart slot (the player card's Team tab); omitted when none
            out[pid]["depth_chart_position"] = m["depth_chart_position"]
            if m.get("depth_chart_order") is not None:
                out[pid]["depth_chart_order"] = m["depth_chart_order"]
    if len(out) < 500:
        sys.exit("too few players; keeping the old file")
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"), sort_keys=True)
    print(len(out), "players")

if __name__ == "__main__":
    main()
