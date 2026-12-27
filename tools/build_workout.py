#!/usr/bin/env python3
"""data/workout.json: what the NFL combine and the draft say about every player on the Players page, {sleeper_id: {...}}:
  rs / ls   rookie season and last season in the NFL (nflverse players), so the history grid skips years he was not in the league
  dp        [draft year, round, overall pick]  (missing for undrafted players)
  dash vj bj cone sh bench   the 40, vertical, broad jump, 3-cone, shuttle, bench press (combine, nflverse)
  spd brs ags   Speed Score = weight x 200 / 40^2, Burst Score = vertical and broad jump weighted equally (each against his position's average, on the broad jump's scale), Agility Score = 3-cone + shuttle (s, lower is better)
  arm hand span   arm length, hand size and wingspan in inches (2007 on, from R. Carpenter's combine and pro day charting); percentiles among his position
  pc        percentiles (0-99, higher = better) among combine players at his position since 2000: dash, spd, brs, ags, vj, bj, cone, sh, bench
            and dp: draft capital, his overall pick against every drafted player at his position since 2000 (a high pick is a high percentile)
            (dash is size-adjusted: his 40 against what his weight predicts for his position)
Arm length, hand size, college dominator and breakout age are not in any free feed this build can reach, so they are not here.

    python3 tools/build_workout.py"""
import csv, io, json, os, re, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'workout.json')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
CPD = 'https://raw.githubusercontent.com/array-carpenter/nfl-draft-data/master/data/combine_pro_day.csv'   # arm length, hand size and wingspan, 2007 on (R. Carpenter's charting of the combine and pro days)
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


LOWER = {'dash', 'cone', 'sh', 'ags'}   # lower is better
HIGHER = {'spd', 'brs', 'vj', 'bj', 'bench', 'arm', 'hand', 'span', 'crx'}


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
    try: cpd = list(csv.DictReader(io.TextIOWrapper(io.BytesIO(urllib.request.urlopen(urllib.request.Request(CPD, headers={'User-Agent': 'rumble-hub'}), timeout=180).read()), encoding='utf-8')))
    except Exception as ex: print('skip arm/hand', ex); cpd = []
    cpg = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE'}
    pday = {}
    body, cbody = {}, {}   # arm length, hand size, wingspan by name (newest class first wins) and their populations by position
    for r in sorted(cpd, key=lambda r: r.get('Year') or ''):
        g = cpg.get(r.get('POS_GP') or '')
        if not g: continue
        v = {'arm': num(r.get('Arm Length (in)')), 'hand': num(r.get('Hand Size (in)')), 'span': num(r.get('Wingspan (in)'))}
        v['ht'] = num(r.get('Height (in)'))
        body[(nm(r.get('player')), g)] = v
        pday[(nm(r.get('player')), g)] = {'pos': g, 'wt': r.get('Weight (lbs)'), 'forty': r.get('40 Yard'), 'vertical': r.get('Vert Leap (in)'), 'broad_jump': r.get('Broad Jump (in)'), 'cone': r.get('3Cone'), 'shuttle': r.get('Shuttle'), 'bench': r.get('Bench Press')}   # pro day numbers cover men who skipped the combine drills
        for k, x in v.items():
            if x: cbody.setdefault((g, k), []).append(x)
    g2p = {r['gsis_id']: r for r in pl if r.get('gsis_id')}
    byname = {}
    for r in pl:
        if r.get('rookie_season'): byname.setdefault(nm(r.get('display_name')), []).append(r)
    cpfr = {r['pfr_id']: r for r in comb if r.get('pfr_id')}
    cname = {}
    for r in sorted(comb, key=lambda r: r.get('season') or ''): cname[nm(r.get('player_name'))] = r

    # Burst Score weights the two jumps equally: each is put on the same scale (the broad jump's) by his position's average vertical and broad jump, then the two are averaged
    jm = {}
    for g in set(POS.values()):
        vb = [(num(c['vertical']), num(c['broad_jump'])) for c in comb if POS.get(c.get('pos') or '') == g and (num(c.get('season')) or 0) >= 2000 and num(c.get('vertical')) and num(c.get('broad_jump'))]
        if len(vb) >= 30: jm[g] = (sum(v for v, _ in vb) / len(vb), sum(b for _, b in vb) / len(vb))

    def metrics(c):
        g = POS.get(c.get('pos') or '')
        f, wt, vj, bj, co, sh = [num(c.get(k)) for k in ('forty', 'wt', 'vertical', 'broad_jump', 'cone', 'shuttle')]
        return {'dash': f, 'vj': vj, 'bj': bj, 'cone': co, 'sh': sh, 'bench': num(c.get('bench')),
                'spd': round(wt * 200 / f ** 4, 1) if f and wt else None, 'brs': round(jm[g][1] / 2 * (vj / jm[g][0] + bj / jm[g][1]), 1) if vj and bj and g in jm else None, 'ags': round(co + sh, 2) if co and sh else None}
    # PlayerProfiler ranks a player against those currently on active or futures contracts at his position, so the pool here is every NFL player with a team in Sleeper's file, plus this league's players
    # Catch Radius (PlayerProfiler's definition): height, arm length and vertical jump against the 40, shuttle and 3-cone, all weighted equally: the product of the three reaches over the product of the three times, scaled so the position average is 10
    def cr_raw(ht, arm, vj, d, sh, co):
        return (ht * arm * vj) / (d * sh * co) if ht and arm and vj and d and sh and co else None
    active = {sid for sid, m in sl.items() if m.get('team') and POS.get(m.get('position') or '')}
    def raw(sid):
        m = sl.get(sid) or {}
        p = POS.get(m.get('position') or '')
        if not p: return None, None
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
        pdr = pday.get((nm(m.get('full_name')), p))
        if pdr:
            c = dict(c or {}); c.setdefault('pos', pdr['pos'])
            for k, x in pdr.items():
                if not num(c.get(k)) and num(x): c[k] = round(num(x) + 0.05, 2) if k == 'forty' else x   # a pro day 40 is hand-timed, about .05 s faster than the combine's laser time, so PlayerProfiler adds .05
        if c: e.update({k: v for k, v in metrics(c).items() if v is not None})
        b = body.get((nm(m.get('full_name')), p))
        if b:
            for k, x in b.items():
                if x and k != 'ht': e[k] = round(x, 2)
            x = cr_raw(b.get('ht'), b.get('arm'), e.get('vj'), e.get('dash'), e.get('sh'), e.get('cone'))
            if x: e['crx'] = x
        return p, e
    RAW = {}
    for sid in ids | active:
        p, e = raw(sid)
        if p: RAW[sid] = (p, e)
    pool = {}
    for sid in active:
        if sid not in RAW: continue
        p, e = RAW[sid]
        for k, v in e.items():
            if k in LOWER or k in HIGHER: pool.setdefault((p, k), []).append(v)
        if e.get('dp') and e['dp'][2]: pool.setdefault((p, 'dp'), []).append(e['dp'][2])
    crmean = {p: sum(v) / len(v) for (p, k), v in pool.items() if k == 'crx' and len(v) >= 30}
    # drafted rookies the league has never owned are not in the Players index: carry their name, team and school so the Combine view can list them
    lastdraft = max([e['dp'][0] for sid, (p_, e) in RAW.items() if sid in active and e.get('dp')] or [0])
    extra = {sid for sid in active if sid in RAW and sid not in ids and (RAW[sid][1].get('dp') or [0])[0] == lastdraft}
    out = {}
    for sid in ids | extra:
        if sid not in RAW: continue
        p, e = RAW[sid]; e = dict(e); pc = {}
        for k in (LOWER | HIGHER) - {'crx'}:
            if k in e and len(pool.get((p, k), [])) >= 20: pc[k] = pct(pool[(p, k)], e[k], k in LOWER)
        if e.get('dp') and e['dp'][2] and len(pool.get((p, 'dp'), [])) >= 20: pc['dp'] = pct(pool[(p, 'dp')], e['dp'][2], True)
        if 'crx' in e:
            x = e.pop('crx')
            if p in crmean and p != 'QB':   # a quarterback does not win contested catches
                e['cr'] = round(10 * x / crmean[p], 2); pc['cr'] = pct(pool[(p, 'crx')], x, False)
        if pc: e['pc'] = pc
        if sid in extra: m = sl[sid]; e['x'] = [m.get('full_name') or '', p, m.get('team') or '', m.get('college') or '']
        if e: out[sid] = e
    with open(OUT, 'w') as f: json.dump(out, f, separators=(',', ':'), sort_keys=True)
    # the player card's bio line says "Undrafted" for a man nflverse has no draft slot for yet (this year's class): fill it from the pick found here
    try:
        bp = os.path.join(HUB, 'data', 'player_bios.json'); bios = json.load(open(bp)); n = 0
        for k, v in out.items():
            b = bios.get(k)
            if b and len(b) > 6 and not b[6] and v.get('dp'): b[6] = list(v['dp']); n += 1
        if n:
            with open(bp, 'w') as f: json.dump(bios, f, separators=(',', ':'), sort_keys=True)
            print('bios: draft slot filled for', n)
    except Exception as e: print('bios draft fill skipped:', e)
    print('workout: %d players, %d with combine numbers' % (len(out), sum(1 for v in out.values() if 'pc' in v)))


if __name__ == '__main__': main()
