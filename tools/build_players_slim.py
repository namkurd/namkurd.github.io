#!/usr/bin/env python3
"""Slim copy of Sleeper's player database (~2.5 MB gz) for the apps: only the fields they read (plus the depth-chart slot),
only players who can score. Written to data/players_slim.json (~10x smaller)."""
import json, os, sys, urllib.request

URL = "https://api.sleeper.app/v1/players/nfl"
KEEP = {"QB", "RB", "WR", "TE", "K", "DEF"}
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "players_slim.json")

OFF = ("QB", "RB", "WR", "TE")

def off_pos(m):   # a defender also eligible on offense (Travis Hunter DB/WR) plays offense in this league
    p = m.get("position")
    if p in OFF or p in ("K", "DEF", "FB") or not p: return p
    return next((f for f in (m.get("fantasy_positions") or []) if f in OFF), p)

def main():
    req = urllib.request.Request(URL, headers={"Accept-Encoding": "identity", "User-Agent": "rumble-hub"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.load(r)
    out = {}
    for pid, m in data.items():
        if not m or not (m.get("team") or m.get("position") in KEEP):
            continue
        out[pid] = {k: m.get(k) or None for k in ("team", "position", "injury_status", "first_name", "last_name", "full_name", "number")}
        out[pid]["position"] = off_pos(m) or None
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
