#!/usr/bin/env python3
"""Approximate skin tone of each player, read off their Sleeper headshot (the cheeks), for the pixel replay's little players.
Writes data/skin.json { player_id: 0..5 } (0 lightest, 5 darkest). Incremental: players already in the file are kept, up to --max new ones a run."""
import io, json, os, sys, statistics, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

HUB = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(HUB, "data", "skin.json")
# luminance (0-255) boundaries between the 6 tones
CUTS = [158, 142, 132, 124, 106]

def tone(pid):
    try:
        req = urllib.request.Request("https://sleepercdn.com/content/nfl/players/thumb/%s.jpg" % pid, headers={"User-Agent": "rumble-hub"})
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=20).read())).convert("RGBA")
    except Exception:
        return pid, None
    w, h = im.size
    px = im.load(); ys = []
    for y in range(int(h * .30), int(h * .46)):
        for x in range(int(w * .40), int(w * .60)):
            r, g, b, a = px[x, y]
            if a > 240 and not (r > 235 and g > 235 and b > 235):
                ys.append((0.3 * r + 0.59 * g + 0.11 * b, r, g, b))
    if len(ys) < 40:
        return pid, None
    # the cheeks are lit: the middle of the brightness range is a fair skin sample
    ys.sort(); lum = ys[len(ys) // 2][0]
    return pid, sum(1 for c in CUTS if lum < c)

def main():
    mx = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 500
    slim = json.load(open(os.path.join(HUB, "data", "players_slim.json")))
    have = json.load(open(OUT)) if os.path.exists(OUT) else {}
    want = [p for p, m in slim.items() if m.get("team") and m.get("position") in ("QB", "RB", "WR", "TE", "K") and p not in have]
    want = want[:mx]
    with ThreadPoolExecutor(12) as ex:
        for pid, t in ex.map(tone, want):
            if t is not None: have[pid] = t
    json.dump(have, open(OUT, "w"), separators=(",", ":"), sort_keys=True)
    print(len(have), "tones")

if __name__ == "__main__":
    main()
