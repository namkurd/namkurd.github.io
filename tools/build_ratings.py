#!/usr/bin/env python3
"""data/ratings.json: a Madden-style rating card (0-99) for every skill-position player, {sleeper_id: {spd, acc, agi, btk, str, jmp, src}}, for the pixel replays
(a 4.3 burner really runs away from people, a 235 lb back breaks tackles and bounces off hits, a shifty slot man cuts on a dime).

Madden's and 2K's own ratings are proprietary and not available to this build, so the card is estimated from what is public:
  spd  the 40-yard dash (NFL combine, nflverse)            acc  quickness: the shuttle and the 3-cone, lighter is quicker
  agi  the 3-cone and 20-yd shuttle                         btk  broken tackles per touch (PFR, via nflverse), blended with weight and agility
  str  weight and bench press                               jmp  vertical and broad jump
A player with no combine numbers gets his position's average moved by his weight (src 'est'); one with them is src 'combine'.
Official Madden cards (data/ratings_madden.json, from tools/import_madden.py) replace the estimates. Anything else wins from data/ratings_manual.json as {"<sleeper_id>" or "<Full Name>": {"spd": 96, "acc": 94, "agi": 90, "btk": 85, "str": 70}}
(any subset of the keys) and the next build uses them (src 'manual').

    python3 tools/build_ratings.py [--season 2026]"""
import csv, gzip, io, json, os, re, sys, urllib.request, datetime as dt

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'ratings.json')
MAN = os.path.join(HUB, 'data', 'ratings_manual.json')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
KEEP = {'QB', 'RB', 'WR', 'TE', 'FB'}


def fetch(path):
    try:
        raw = urllib.request.urlopen(urllib.request.Request(REL + path, headers={'User-Agent': 'rumble-hub'}), timeout=180).read()
    except Exception as e:
        print('skip', path, e); return []
    return list(csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8')))


def num(v):
    try: return float(v)
    except Exception: return None


def clamp(v, a, b): return max(a, min(b, v))


def main():
    if '--weekly' in sys.argv and os.path.exists(OUT) and dt.datetime.now().timestamp() - os.path.getmtime(OUT) < 6 * 86400 and not (os.path.exists(MAN) and os.path.getmtime(MAN) > os.path.getmtime(OUT)):
        print('ratings are fresh'); return
    ssn = int(sys.argv[sys.argv.index('--season') + 1]) if '--season' in sys.argv else (dt.date.today().year if dt.date.today().month >= 9 else dt.date.today().year - 1)
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    g2s, pos, names = {}, {}, {}
    for pid, m in sl.items():
        if not m or not m.get('team'): continue
        fp = set([m.get('position')] + list(m.get('fantasy_positions') or []))
        if not fp & KEEP: continue
        pos[pid] = m.get('position') or sorted(fp & KEEP)[0]
        names[re.sub(r'[^a-z]', '', (m.get('full_name') or '').lower())] = pid
        if (m.get('gsis_id') or '').strip(): g2s[m['gsis_id'].strip()] = pid
    p2g = {r['pfr_id']: r['gsis_id'] for r in fetch('players/players.csv') if r.get('pfr_id') and r.get('gsis_id')}
    comb = {r['pfr_id']: r for r in fetch('combine/combine.csv') if r.get('pfr_id')}
    # broken tackles and touches over the last three seasons
    bt, touches = {}, {}
    for s in range(ssn - 2, ssn + 1):
        for r in fetch('pfr_advstats/advstats_week_rush_%d.csv' % s):
            sid = g2s.get(p2g.get(r['pfr_player_id'], ''), '')
            if not sid: continue
            bt[sid] = bt.get(sid, 0) + (num(r.get('rushing_broken_tackles')) or 0) + (num(r.get('receiving_broken_tackles')) or 0)
        try:
            adv = json.load(open(os.path.join(HUB, 'data', 'advw', '%d.json' % s)))['p']
        except Exception:
            adv = {}
        for sid, wk in adv.items():
            for r in wk.values(): touches[sid] = touches.get(sid, 0) + (r.get('ca') or 0) + 0.7 * (r.get('tg') or 0)
    # position averages (for the fallback) from the combine
    avg = {}
    sid2pfr = {g2s[g]: p for p, g in p2g.items() if g in g2s}
    cname = {}   # no pfr id on file (most of the active players): match the combine by name, newest class first
    for r in sorted(comb.values(), key=lambda r: r.get('season') or ''): cname[re.sub(r'(jr|sr|ii|iii|iv)$', '', re.sub(r'[^a-z]', '', (r.get('player_name') or '').lower()))] = r
    def combine_of(sid):
        c = comb.get(sid2pfr.get(sid, ''))
        if c: return c
        c = cname.get(re.sub(r'(jr|sr|ii|iii|iv)$', '', re.sub(r'[^a-z]', '', (sl[sid].get('full_name') or '').lower())))
        return c if c and (c.get('pos') or '')[:1] == (pos[sid] or ' ')[:1] else None
    byp = {}
    for sid, ps in pos.items():
        c = combine_of(sid)
        f, w = (num(c.get('forty')), num(c.get('wt'))) if c else (None, None)
        if f and w: byp.setdefault(ps, []).append((f, w))
    for ps, l in byp.items(): avg[ps] = (sum(x[0] for x in l) / len(l), sum(x[1] for x in l) / len(l))
    man = {}
    try: man = json.load(open(MAN))
    except Exception: pass
    out = {}
    for sid, ps in pos.items():
        m = sl[sid]; c = combine_of(sid)
        wt = num(m.get('weight')) or (num(c.get('wt')) if c else None) or avg.get(ps, (4.6, 210))[1]
        f = num(c.get('forty')) if c else None
        src = 'combine' if f else 'est'
        if not f:
            a = avg.get(ps, (4.6, 210)); f = a[0] + (wt - a[1]) * 0.0035   # heavier than his position's average: slower
        spd = clamp(99 - (f - 4.25) * 52, 50, 99)
        cone, shut = (num(c.get('cone')), num(c.get('shuttle'))) if c else (None, None)
        sc = [clamp(95 - (cone - 6.7) * 130, 40, 99)] if cone else []
        if shut: sc.append(clamp(95 - (shut - 4.0) * 110, 40, 99))
        agi = sum(sc) / len(sc) if sc else clamp(spd * 0.88 + (210 - wt) * 0.08, 45, 96)
        acc = clamp(0.45 * spd + 0.45 * agi + (215 - wt) * 0.06 + 4, 45, 99)
        bench = num(c.get('bench')) if c else None
        st = clamp(40 + (wt - 170) * 0.42 + ((bench or 15) - 15) * 0.5, 35, 95)
        vj, bj = (num(c.get('vertical')), num(c.get('broad_jump'))) if c else (None, None)
        jv = [clamp(55 + (vj - 30) * 3.2, 40, 99)] if vj else []
        if bj: jv.append(clamp(55 + (bj - 112) * 1.1, 40, 99))
        jmp = sum(jv) / len(jv) if jv else clamp(spd * 0.9, 45, 95)
        base_b = clamp(40 + (wt - 170) * 0.22 + (agi - 70) * 0.3 + (spd - 80) * 0.2, 30, 90)   # before any tape: size and quickness
        n = touches.get(sid, 0)
        if n >= 15:
            rate = bt.get(sid, 0) / n; real = clamp(55 + rate * 260, 40, 99); k = n / (n + 60.0)
            btk = base_b * (1 - k) + real * k
        else: btk = base_b
        out[sid] = {'spd': round(spd), 'acc': round(acc), 'agi': round(agi), 'btk': round(btk), 'str': round(st), 'jmp': round(jmp), 'src': src}
    try: mad = json.load(open(os.path.join(HUB, 'data', 'ratings_madden.json')))   # official Madden cards (tools/import_madden.py): they replace the estimates
    except Exception: mad = {}
    for sid, v in mad.items():
        o = out.setdefault(sid, {'spd': 75, 'acc': 75, 'agi': 75, 'btk': 70, 'str': 65, 'jmp': 70})
        o.update(v); o['src'] = 'madden'
    for key, v in man.items():
        sid = key if key in out or key in sl else names.get(re.sub(r'[^a-z]', '', key.lower()))
        if not sid: continue
        o = out.setdefault(sid, {'spd': 75, 'acc': 75, 'agi': 75, 'btk': 70, 'str': 65, 'jmp': 70})
        for k in ('spd', 'acc', 'agi', 'btk', 'str', 'jmp'):
            if isinstance(v.get(k), (int, float)): o[k] = int(v[k])
        o['src'] = 'manual'
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print('ratings: %d players, %d from the combine, %d manual' % (len(out), sum(1 for v in out.values() if v['src'] == 'combine'), sum(1 for v in out.values() if v['src'] == 'manual')))


if __name__ == '__main__':
    main()
