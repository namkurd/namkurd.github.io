#!/usr/bin/env python3
"""data/builds.json: every skill-position player's listed height (inches) and weight (lbs) from Sleeper's player database, as {sleeper_id: [inches, pounds]}.
The pixel replays scale each little player's height and width from it (a 6'5" 240 lb quarterback does not look like a 5'9" 200 lb back)."""
import json, os, re, urllib.request

URL = "https://api.sleeper.app/v1/players/nfl"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "builds.json")
KEEP = {"QB", "RB", "WR", "TE", "FB", "K"}


def inches(h):
    h = str(h or '').strip()
    m = re.match(r"^(\d)'\s*(\d{1,2})", h)
    if m:
        return int(m.group(1)) * 12 + int(m.group(2))
    return int(h) if h.isdigit() and 60 <= int(h) <= 90 else None


def main():
    req = urllib.request.Request(URL, headers={"Accept-Encoding": "identity", "User-Agent": "rumble-hub"})
    with urllib.request.urlopen(req, timeout=90) as r:
        data = json.load(r)
    out = {}
    for pid, m in data.items():
        if not m or not m.get("team"):
            continue
        if m.get("position") not in KEEP and not any(p in KEEP for p in (m.get("fantasy_positions") or [])):
            continue
        h, w = inches(m.get("height")), str(m.get("weight") or '').strip()
        if h and w.isdigit() and 140 <= int(w) <= 380:
            out[pid] = [h, int(w)]
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), sort_keys=True)
    print("builds: %d players" % len(out))


if __name__ == "__main__":
    main()
