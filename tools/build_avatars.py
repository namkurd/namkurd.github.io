#!/usr/bin/env python3
"""Small copies of the managers' uploaded team logos. Sleeper serves the originals at up to half a megabyte; the apps only
show them at icon size, so this keeps a 160px WebP of each at data/avatars/<hash>.webp (a few KB)."""
import io, json, os, re, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "data", "avatars")
API = "https://api.sleeper.app/v1"

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "rumble-hub"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def main():
    from PIL import Image
    lid = json.load(open(os.path.join(ROOT, "league.json")))["league_id"]
    os.makedirs(OUT, exist_ok=True)
    urls = set()
    for u in json.loads(get("%s/league/%s/users" % (API, lid))):
        for a in ((u.get("metadata") or {}).get("avatar"),):
            if a:
                urls.add(a)
    for url in sorted(urls):
        m = re.search(r"sleepercdn\.com/uploads/([0-9a-f]+)$", url)
        dest = m and os.path.join(OUT, m.group(1) + ".webp")
        if not m or os.path.exists(dest):
            continue
        try:
            im = Image.open(io.BytesIO(get(url))).convert("RGBA")
            im.thumbnail((160, 160))
            im.save(dest, "WEBP", quality=82, method=6)
            print("saved", dest, os.path.getsize(dest))
        except Exception as e:
            print("skip", url, e)
    write_index()

def write_index():
    names = sorted(f[:-5] for f in os.listdir(OUT) if f.endswith(".webp"))
    with open(os.path.join(OUT, "index.json"), "w") as f:
        json.dump(names, f, separators=(",", ":"))

if __name__ == "__main__":
    main()
