#!/usr/bin/env python3
"""Builds data/fbkits.json for the Fantasy Bowl: each manager's uniform, taken from his team logo.
The logo is shrunk to a handful of colours; the strongest becomes the jersey and helmet, the next one that reads apart from it
the stripe and trim, and the logo itself (its background cut away) is shrunk to the two helmet decal sizes the pixel replays use
(the same format as data/teamstyle.json, so a fantasy helmet is drawn exactly like an NFL one).
Run where the network is open: python3 tools/build_fbkits.py"""
import colorsys, io, json, os, re, sys, urllib.request
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(__file__))
from build_teamstyle import decal, SIZES   # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..')
API = 'https://api.sleeper.app/v1'
# how each logo is painted on the field, by the logo image (a new upload gets the default again): 'cut' lifts a designed logo off its background;
# everything else is a round badge (a photo, or a round picture on a square, which loses its corners)
FIELD = {'5118733ebe982fec72d4e5f6e6353584': 'cut'}   # 12 Teams 1 Cup: a splat logo on white


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=60).read()


def hx(c):
    return '#%02x%02x%02x' % tuple(int(v) for v in c[:3])


def lum(c):
    return (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255


def sat(c):
    return colorsys.rgb_to_hsv(*(v / 255 for v in c[:3]))[1]


def dist(a, b):
    return sum((x - y) ** 2 * w for x, y, w in zip(a, b, (.3, .59, .11))) ** .5


def cutout(img):
    """The logo without its square background: pixels like the corners' colour, reached from the edge, go clear."""
    img = img.convert('RGBA').resize((96, 96), Image.LANCZOS)
    px = img.load(); w, h = img.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if all(c[3] < 40 for c in corners):
        return img   # already transparent
    bg = max(corners, key=corners.count)
    seen, stack = set(), [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h):
            continue
        seen.add((x, y))
        if dist(px[x, y], bg) > 42:
            continue
        px[x, y] = (0, 0, 0, 0)
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return img


def palette(img):
    """The logo's colours by weight: (rgb, share), strongest first."""
    rgb = Image.new('RGB', img.size, (0, 0, 0)); rgb.paste(img, mask=img.split()[3])
    a = img.split()[3]
    q = rgb.quantize(colors=8, method=Image.MEDIANCUT)
    pal = q.getpalette()[:24]; cnt = {}
    for i, al in zip(list(q.getdata()), list(a.getdata())):
        if al > 128:
            cnt[i] = cnt.get(i, 0) + 1
    tot = sum(cnt.values()) or 1
    return sorted(((tuple(pal[i * 3:i * 3 + 3]), n / tot) for i, n in cnt.items()), key=lambda z: -z[1])


FALLBACK = [('#1d3f8f', '#f2c230'), ('#0f5c3a', '#f2f2f2'), ('#7a1f2b', '#c9a24b'), ('#16324f', '#ff7a1a'), ('#4b2a7a', '#f0c419'), ('#0b6e78', '#f2f2f2'),
            ('#b3261e', '#1a1a1a'), ('#2b2b2b', '#d4af37'), ('#e35205', '#1c2a48'), ('#3d7a2a', '#f2f2f2'), ('#c8102e', '#0b1f4a'), ('#3a6fb0', '#f4f4f4')]


def skin(c):
    h, s0, v = colorsys.rgb_to_hsv(*(x / 255 for x in c[:3]))
    return h * 360 < 45 and .15 < s0 < .65 and .25 < v < .95


def kit(img, seed):
    logo = cutout(img)
    cols = palette(logo) or palette(img.convert('RGBA'))
    # a logo is a few flat colours; a photo spreads over many
    clear = sum(1 for v in logo.split()[3].getdata() if v < 40) / float(logo.size[0] * logo.size[1])   # how much plain background came away
    logoish = sum(z[1] for z in cols[:3]) >= .7 and clear > .45
    neutral = lambda c: (lum(c) > .9 and sat(c) < .15) or lum(c) < .07
    strong = [z for z in cols if not neutral(z[0]) and z[1] > .03 and sat(z[0]) > .3 and lum(z[0]) > .1 and not (skin(z[0]) and not logoish)]
    if strong:
        c1 = max(strong, key=lambda z: z[1] * (.35 + sat(z[0])))[0]
        rest = [z for z in cols if dist(z[0], c1) > 70 and z[1] > .02 and not (skin(z[0]) and not logoish)]
        c2 = max(rest, key=lambda z: z[1] * (.5 + sat(z[0])))[0] if rest else ((16, 16, 24) if lum(c1) > .5 else (255, 255, 255))
    else:   # nothing in the picture that would make a jersey (a face, a grey suit): a classic pair, the same one for him every time
        f = FALLBACK[seed % len(FALLBACK)]; c1, c2 = (tuple(int(f[0][i:i + 2], 16) for i in (1, 3, 5)), tuple(int(f[1][i:i + 2], 16) for i in (1, 3, 5)))
    colors = [hx(c1), hx(c2)]
    pal = [c1, c2, (255, 255, 255), (16, 16, 24)]
    out = {'colors': colors, 'pal': [hx(c) for c in pal]}
    if logoish and strong:
        pal = [c1, c2] + [z[0] for z in cols[:3] if dist(z[0], c1) > 40 and dist(z[0], c2) > 40][:1] + [(255, 255, 255), (16, 16, 24)]
        out['pal'] = [hx(c) for c in pal]; out['decal'] = {k: decal(logo, pal, sz) for k, sz in SIZES.items()}
    return out


def field_logo(img, path, how):
    """The logo as it is painted on the grass: cut off its background (a designed logo) or a round badge (anything else);
    sharpened, then pixelated to a small palette with hard edges so it reads as paint, not a photo."""
    if how == 'cut':
        cut = cutout(img); a = cut.split()[3]
        art = cut.crop(a.point(lambda v: 255 if v > 40 else 0).getbbox() or (0, 0) + cut.size)
    else:
        src = img.convert('RGBA'); w, h = src.size; k = min(w, h)
        art = src.crop(((w - k) // 2, (h - k) // 2, (w - k) // 2 + k, (h - k) // 2 + k)).resize((96, 96), Image.LANCZOS)
        m = Image.new('L', (96, 96), 0); ImageDraw.Draw(m).ellipse((3, 3, 92, 92), fill=255); art.putalpha(m)
    w, h = art.size; s0 = max(w, h); sq = Image.new('RGBA', (s0, s0), (0, 0, 0, 0)); sq.paste(art, ((s0 - w) // 2, (s0 - h) // 2)); art = sq
    art = art.filter(ImageFilter.UnsharpMask(radius=2, percent=160, threshold=2)).resize((44, 44), Image.LANCZOS)
    al = art.split()[3].point(lambda v: 255 if v > 120 else 0)
    rgb = Image.new('RGB', art.size, (0, 0, 0)); rgb.paste(art, mask=art.split()[3])
    out = rgb.quantize(colors=14, method=Image.MEDIANCUT).convert('RGBA'); out.putalpha(al)
    out.save(path)
    return how


def build(lid, sub):
    """One season's kits: data/fbkits.json for the current league, data/fbkits_YYYY.json (logos in data/fbkits/YYYY/) for a past one,
    from the logos the managers had that season."""
    out = {}
    for u in json.loads(get('%s/league/%s/users' % (API, lid))):
        url = (u.get('metadata') or {}).get('avatar') or (u.get('avatar') and 'https://sleepercdn.com/avatars/' + u['avatar'])
        if not url:
            continue
        m = re.search(r'uploads/([0-9a-f]+)', url); local = m and os.path.join(ROOT, 'data', 'avatars', m.group(1) + '.webp')
        try:
            img = Image.open(local) if local and os.path.exists(local) else Image.open(io.BytesIO(get(url)))
            d = 'data/fbkits' + ('/' + sub if sub else ''); fp = '%s/%s.png' % (d, u['user_id']); os.makedirs(os.path.join(ROOT, d), exist_ok=True)
            how = field_logo(img, os.path.join(ROOT, fp), FIELD.get(m.group(1) if m else '', 'badge'))
            out[u['user_id']] = dict(kit(img, int(u['user_id']) % 9973), field=fp, fieldHow=how, name=(u.get('metadata') or {}).get('team_name') or u.get('display_name') or '')
        except Exception as e:
            print('no kit', sub, u.get('display_name'), e, file=sys.stderr)
    json.dump(out, open(os.path.join(ROOT, 'data', 'fbkits%s.json' % ('_' + sub if sub else '')), 'w'), separators=(',', ':'))
    print('kits', sub or 'current', len(out))


def main():
    lg = json.load(open(os.path.join(ROOT, 'league.json')))
    build(lg['league_id'], '')
    if '--past' in sys.argv:   # past seasons too: python3 tools/build_fbkits.py --past [path/to/sleeperliverumbles/seasons/index.json]
        seen, lid = {}, lg['league_id']
        while lid and lid not in seen:   # back through the league's own history
            seen[lid] = 1; info = json.loads(get('%s/league/%s' % (API, lid)))
            if str(info.get('season')) != str(lg.get('season')): build(lid, str(info['season']))
            lid = info.get('previous_league_id')
        ix = [a for a in sys.argv[1:] if a.endswith('.json')]
        for s in (json.load(open(ix[0])).get('seasons', []) if ix else []):   # (seasons the chain does not reach)
            if s.get('league_id') and s['league_id'] not in seen and str(s.get('season')) != str(lg.get('season')):
                build(s['league_id'], str(s['season']))


if __name__ == '__main__':
    main()
