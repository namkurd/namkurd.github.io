#!/usr/bin/env python3
"""Slim copy of Sleeper's player database (~2.5 MB gz) for the apps: only the fields they read (plus the depth-chart slot),
only players who can score. Written to data/players_slim.json (~10x smaller)."""
import csv, io, json, os, sys, urllib.request

URL = "https://api.sleeper.app/v1/players/nfl"
KEEP = {"QB", "RB", "WR", "TE", "K", "DEF"}
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "players_slim.json")
BIOS = os.path.join(os.path.dirname(__file__), "..", "data", "player_bios.json")

OFF = ("QB", "RB", "WR", "TE")

def off_pos(m):   # a defender also eligible on offense (Travis Hunter DB/WR) plays offense in this league
    p = m.get("position")
    if p in OFF or p in ("K", "DEF", "FB") or not p: return p
    return next((f for f in (m.get("fantasy_positions") or []) if f in OFF), p)

def inches(h):   # Sleeper gives a height as "70" (inches) for most and 6'3" for some
    h = str(h or "").strip()
    if h.isdigit(): return int(h)
    if "'" in h:
        f, _, i = h.replace('"', "").partition("'")
        try: return int(f) * 12 + int(i or 0)
        except ValueError: return None
    return None

def nk(x): return "".join(c for c in (x or "").lower() if c.isalpha())

def drafts():   # {gsis_id or (name, position): [year, round, pick]} from nflverse's player list (Sleeper lacks a gsis id for many players); empty if it can't be fetched
    try:
        raw = urllib.request.urlopen(urllib.request.Request("https://github.com/nflverse/nflverse-data/releases/download/players/players.csv", headers={"User-Agent": "rumble-hub"}), timeout=120).read()
        out = {}
        for r in csv.DictReader(io.StringIO(raw.decode("utf-8"))):
            try: d = [int(r["draft_year"]), int(r["draft_round"]), int(r["draft_pick"])]
            except (ValueError, KeyError, TypeError): continue
            if r.get("gsis_id"): out[r["gsis_id"]] = d
            out[(nk(r.get("display_name")), r.get("position"))] = d
        return out
    except Exception as e:
        print("no draft info:", e); return {}

def bios(data, keep):
    """The player card's bio line (age, height, weight, college, experience, number) as a fallback for when Sleeper's live answer is empty or late:
    { id: [birth_date, height in, weight lb, college, years_exp, number, [draft year, round, pick] or null] } for every player in the slim file that has any of it."""
    out, dr = {}, drafts()
    for pid in keep:
        m = data.get(pid) or {}
        row = [m.get("birth_date") or "", inches(m.get("height")), int(m["weight"]) if str(m.get("weight") or "").isdigit() else None, m.get("college") or "", m.get("years_exp"), m.get("number") or None, dr.get(m.get("gsis_id")) or dr.get((nk(m.get("full_name")), m.get("position")))]
        if row[0] or row[1] or row[2] or row[3]: out[pid] = row
    return out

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
    b = bios(data, out)
    with open(BIOS, "w") as f:
        json.dump(b, f, separators=(",", ":"), sort_keys=True)
    print(len(b), "bios")

if __name__ == "__main__":
    main()
