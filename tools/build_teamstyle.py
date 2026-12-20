#!/usr/bin/env python3
"""Builds data/teamstyle.json for the pixel replays: each team's four official colours (nflverse teams_colors_logos.csv) and helmet decals
made by shrinking the team's real logo (Sleeper's CDN copy) to a few pixels and snapping it to the team's palette, so the helmet decal is the logo and not a drawing of one.
Run where the network is open (the feed workflow, or locally): python3 tools/build_teamstyle.py"""
import csv, io, json, sys, urllib.request
from PIL import Image

CSV = 'https://raw.githubusercontent.com/nflverse/nflfastR-data/master/teams_colors_logos.csv'
LOGO = 'https://sleepercdn.com/images/team_logos/nfl/%s.png'
SIZES = {'big': (11, 10), 'small': (6, 5)}   # decal bitmaps for the banner helmet and the on-field helmet

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=30).read()

def hex2rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def decal(img, pal, size):
    a = img.split()[3].point(lambda v: 255 if v > 24 else 0)
    box = a.getbbox()
    if not box: return ['.' * size[0]] * size[1]
    img = img.crop(box); w, h = img.size; s = max(w, h)
    sq = Image.new('RGBA', (s, s), (0, 0, 0, 0)); sq.paste(img, ((s - w) // 2, (s - h) // 2))
    tw, th = size; k = min(tw, th)
    small = sq.resize((k, k), Image.BOX)
    canvas = Image.new('RGBA', size, (0, 0, 0, 0)); canvas.paste(small, ((tw - k) // 2, (th - k) // 2))
    rows = []
    for y in range(th):
        row = ''
        for x in range(tw):
            r, g, b, al = canvas.getpixel((x, y))
            if al < 110: row += '.'; continue
            r, g, b = (r * 255 // al, g * 255 // al, b * 255 // al) if al < 255 else (r, g, b)
            best = min(range(len(pal)), key=lambda i: sum((c - d) ** 2 * w for c, d, w in zip((r, g, b), pal[i], (.3, .59, .11))))
            row += 'abcdefgh'[best]
        rows.append(row)
    return rows

def main():
    rows = list(csv.DictReader(io.StringIO(get(CSV).decode())))
    out = {}
    for r in rows:
        t = r['team_abbr']
        if t in ('OAK', 'SD', 'STL'): continue
        if t == 'LA': t = 'LAR'
        cols = [c for c in (r['team_color'], r['team_color2'], r['team_color3'], r['team_color4']) if c and c.startswith('#')]
        pal = [hex2rgb(c) for c in cols] + [(255, 255, 255), (16, 16, 24)]
        try:
            img = Image.open(io.BytesIO(get(LOGO % t.lower()))).convert('RGBA')
        except Exception as e:
            print('no logo', t, e, file=sys.stderr); continue
        out[t] = {'name': r['team_name'], 'colors': cols, 'pal': ['#%02x%02x%02x' % c for c in pal], 'decal': {k: decal(img, pal, sz) for k, sz in SIZES.items()}}
    json.dump(out, open('data/teamstyle.json', 'w'), separators=(',', ':'))
    print('teams', len(out))

if __name__ == '__main__':
    main()
