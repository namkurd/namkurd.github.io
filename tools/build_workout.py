#!/usr/bin/env python3
"""data/workout.json: what the NFL combine and the draft say about every player on the Players page, {sleeper_id: {...}}:
  rs / ls   rookie season and last season in the NFL (nflverse players), so the history grid skips years he was not in the league
  dp        [draft year, round, overall pick]  (missing for undrafted players)
  dash vj bj cone sh bench   the 40, vertical, broad jump, 3-cone, shuttle, bench press (combine, nflverse)
  spd brs ags   Speed Score = weight x 200 / 40^2, Burst Score = vertical + broad jump (in), Agility Score = 3-cone + shuttle (s, lower is better)
  pc        percentiles (0-99, higher = better) among combine players at his position since 2000: dash, spd, brs, ags, vj, bj, cone, sh, bench
            and dp: draft capital, his overall pick against every drafted player at his position since 2000 (a high pick is a high percentile)
Arm length, hand size, college dominator and breakout age are not in any free feed this build can reach, so they are not here.

    python3 tools/build_workout.py"""
import csv, io, json, os, re, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'workout.json')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
POS = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE'}


def fetch(path):
    try:
        raw = urllib.request.urlopen(urllib.request.Request(REL + path, headers={'User-Agent': 'rumble-hub'}), timeout=180).read()
    except Exception as e:
        print('skip', path, e); return []
    return list(csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8')))


def num(v):
    try: return float(v)
    except Exception: return None


def inches(v):
    m = re.match(r'^(\d+)-(\d+)$', v or '')
    return int(m.group(1)) * 12 + int(m.group(2)) if m else None


def nm(s): return re.sub(r'(jr|sr|ii|iii|iv)$', '', re.sub(r'[^a-z]', '', (s or '').lower()))


def pct(pop, v, low_better):
    if v is None or not pop: return None
    worse = sum(1 for x in pop if (x > v if low_better else x < v)) + 0.5 * sum(1 for x in pop if x == v)
    return min(99, int(round(100 * worse / len(pop))))


def main():
    ix = json.load(open(os.path.join(HUB, 'data', 'players', 'index.json')))
    ids = {r[0] for r in ix['rows']}
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    pl = fetch('players/players.csv'); comb = fetch('combine/combine.csv')
    g2p = {r['gsis_id']: r for r in pl if r.get('gsis_id')}
    byname = {}
    for r in pl:
        if r.get('rookie_season'): byname.setdefault(nm(r.get('display_name')), []).append(r)
    cpfr = {r['pfr_id']: r for r in comb if r.get('pfr_id')}
    cname = {}
    for r in sorted(comb, key=lambda r: r.get('season') or ''): cname[nm(r.get('player_name'))] = r

    def metrics(c):
        f, wt, vj, bj, co, sh = [num(c.get(k)) for k in ('forty', 'wt', 'vertical', 'broad_jump', 'cone', 'shuttle')]
        return {'dash': f, 'vj': vj, 'bj': bj, 'cone': co, 'sh': sh, 'bench': num(c.get('bench')),
                'spd': round(wt * 200 / f ** 4, 1) if f and wt else None, 'brs': round(vj + bj, 1) if vj and bj else None, 'ags': round(co + sh, 2) if co and sh else None}
    pops = {}
    for c in comb:
        p = POS.get(c.get('pos') or '')
        if not p or (num(c.get('season')) or 0) < 2000: continue
        for k, v in metrics(c).items(): 
            if v is not None: pops.setdefault((p, k), []).append(v)
    dpop = {}   # overall draft picks by position, for draft capital
    for r in pl:
        g = POS.get(r.get('position') or ''); y = num(r.get('draft_year')); k = num(r.get('draft_pick'))
        if g and y and y >= 2000 and k: dpop.setdefault(g, []).append(k)
    out = {}
    for sid in ids:
        m = sl.get(sid) or {}
        p = POS.get(m.get('position') or '')
        if not p: continue
        pr = g2p.get((m.get('gsis_id') or '').strip())
        if not pr:
            cand = [r for r in byname.get(nm(m.get('full_name')), []) if (r.get('position') or '')[:1] == p[:1]]
            pr = sorted(cand, key=lambda r: r.get('rookie_season') or '')[-1] if cand else None
        e = {}
        if pr:
            if pr.get('rookie_season'): e['rs'] = int(pr['rookie_season'])
            if pr.get('last_season'): e['ls'] = int(pr['last_season'])
            if pr.get('draft_year') and pr.get('draft_round'): e['dp'] = [int(pr['draft_year']), int(pr['draft_round']), int(pr.get('draft_pick') or 0)]
        c = cpfr.get(pr.get('pfr_id')) if pr else None
        if not c:
            c = cname.get(nm(m.get('full_name')))
            if c and POS.get(c.get('pos') or '', '')[:1] != p[:1]: c = None
        if e.get('dp') and e['dp'][2] and dpop.get(p):
            e['pc'] = {'dp': pct(dpop[p], e['dp'][2], True)}
        if c:
            mt = metrics(c); e.update({k: v for k, v in mt.items() if v is not None})
            e['pc'] = dict(e.get('pc') or {}, **{k: pct(pops.get((p, k)), mt[k], k in ('dash', 'ags', 'cone', 'sh')) for k in ('dash', 'spd', 'brs', 'ags', 'vj', 'bj', 'cone', 'sh', 'bench') if mt[k] is not None})
        if e: out[sid] = e
    with open(OUT, 'w') as f: json.dump(out, f, separators=(',', ':'), sort_keys=True)
    print('workout: %d players, %d with combine numbers' % (len(out), sum(1 for v in out.values() if 'pc' in v)))


if __name__ == '__main__': main()
