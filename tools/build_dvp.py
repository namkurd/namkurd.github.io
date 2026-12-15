#!/usr/bin/env python3
"""Defense-vs-position ranks (QB, RB, WR, TE, and K: kicker points allowed; DEF: points a defense scored against that offense) and weekly position finishes: data/dvp/<season>.json, from Sleeper's weekly stat feed scored with the DTF league's settings.

  {"d": {"RB": {"ARI": [rank, avg_allowed], ...}, "WR": ..., "QB": ..., "TE": ...},   rank 1 = the toughest matchup (fewest points allowed per game to that position)
   "r": {sleeper_id: "r1,r2,...,r18"}}                                               the player's finish among his position that week (0 = did not play)

Used by the player card game log (opponent color, RANK column). Regular season only.
  build_dvp.py [--from 2009] [--to 2026]     # backfill
  build_dvp.py --refresh [hours]              # the hourly feed job: rebuild the current season when its file is older than that (default 20 h)"""
import json, os, sys, time, urllib.request, datetime, collections

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(HUB, 'data', 'dvp')
POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']
DVP_POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']
OFF = ('QB', 'RB', 'WR', 'TE')
def off_pos(pl):   # a defender also eligible on offense (Travis Hunter DB/WR) plays offense in this league
    p = pl.get('position')
    if p in OFF or p in ('K', 'DEF', 'FB') or not p: return p
    return next((f for f in (pl.get('fantasy_positions') or []) if f in OFF), p)
HDR = {'User-Agent': 'rumble-hub'}

def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=90) as r:
                return json.load(r)
        except Exception as e:
            if i == 3: raise
            time.sleep(2 * (i + 1))

def scoring():
    h = get('https://raw.githubusercontent.com/namkurd/SleeperLiveRumbles/main/rumbles_history.json')
    lg = get('https://api.sleeper.app/v1/league/%s' % h['league_id'])
    return {k: v for k, v in (lg.get('scoring_settings') or {}).items() if isinstance(v, (int, float)) and v}

def val(s, k):
    v = s.get(k)
    if isinstance(v, (int, float)): return v
    if k == 'fgmiss':
        return sum(x for kk, x in s.items() if kk.startswith('fgmiss_') and isinstance(x, (int, float)))
    return 0

def score(s, sc):
    return sum(w * val(s, k) for k, w in sc.items() if val(s, k))

def build(season, sc):
    nw = 18 if season >= 2021 else 17
    pts = collections.defaultdict(dict)       # pid -> {week: pts}
    pos_of = {}
    allowed = {p: collections.defaultdict(lambda: collections.defaultdict(float)) for p in DVP_POS}   # pos -> team(opp) -> week -> pts
    weeks_seen = 0
    for w in range(1, nw + 1):
        url = 'https://api.sleeper.app/stats/nfl/%d/%d?season_type=regular' % (season, w) + ''.join('&position[]=' + p for p in POS)
        rows = get(url) or []
        got = False
        for x in rows:
            s = x.get('stats') or {}; pl = x.get('player') or {}
            p = off_pos(pl)
            if p not in POS or not (s.get('gp') or s.get('gms_active')): continue
            if not (s.get('off_snp') or s.get('def_snp') or s.get('st_snp') or s.get('pts_std') or s.get('pts_ppr') or s.get('pts_half_ppr') or p in ('K', 'DEF')):
                pass
            got = True
            v = round(score(s, sc), 2)
            pid = str(x['player_id']); pts[pid][w] = v; pos_of[pid] = p
            if p in DVP_POS and x.get('opponent'):
                allowed[p][x['opponent']][w] += v
        if got: weeks_seen = w
    if not weeks_seen: return None
    # weekly finish among his position
    ranks = {}
    for w in range(1, weeks_seen + 1):
        for p in POS:
            lst = sorted(((v[w], pid) for pid, v in pts.items() if pos_of[pid] == p and w in v), reverse=True)
            last, rk = None, 0
            for i, (v, pid) in enumerate(lst):
                if v != last: rk = i + 1; last = v
                ranks.setdefault(pid, [0] * weeks_seen)[w - 1] = rk
    d = {}
    for p in DVP_POS:
        avg = {t: sum(wv.values()) / len(wv) for t, wv in allowed[p].items() if wv}
        order = sorted(avg, key=lambda t: avg[t])
        d[p] = {t: [i + 1, round(avg[t], 2)] for i, t in enumerate(order)}
    return {'season': season, 'weeks': weeks_seen, 'd': d, 'r': {pid: ','.join(str(x) for x in r) for pid, r in ranks.items()}}

def main():
    a = sys.argv[1:]
    cur = datetime.date.today().year if datetime.date.today().month > 7 else datetime.date.today().year - 1
    os.makedirs(OUT, exist_ok=True)
    if '--refresh' in a:
        i = a.index('--refresh'); hrs = float(a[i + 1]) if i + 1 < len(a) and not a[i + 1].startswith('-') else 20
        f = os.path.join(OUT, '%d.json' % cur)
        if os.path.exists(f) and time.time() - os.path.getmtime(f) < hrs * 3600: print('dvp: fresh'); return
        seasons = [cur]
    else:
        lo = int(a[a.index('--from') + 1]) if '--from' in a else 2009
        hi = int(a[a.index('--to') + 1]) if '--to' in a else cur
        seasons = list(range(lo, hi + 1))
    sc = scoring()
    for y in seasons:
        out = build(y, sc)
        if out is None: print(y, 'no data'); continue
        with open(os.path.join(OUT, '%d.json' % y), 'w') as f: json.dump(out, f, separators=(',', ':'))
        print(y, 'weeks', out['weeks'], 'players', len(out['r']))

if __name__ == '__main__': main()
