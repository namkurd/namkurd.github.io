#!/usr/bin/env python3
"""How teams and players really play, for the recap's pixel replay: shotgun rates, play action, screens, run gaps, route mixes, slot rates, blitz and
man/zone coverage. From nflverse (play-by-play, FTN charting, participation), the current season plus last, weighted toward the current one.
Writes data/tendencies.json keyed by NFL team and by Sleeper player id (nflverse's gsis ids mapped through Sleeper's player list).

    python3 tools/build_tendencies.py [--seasons 2026 2025]

Any file nflverse hasn't published yet (participation lags a season) is skipped. If nothing loads, the old file is kept."""
import csv, collections, gzip, io, json, os, sys, urllib.request, datetime as dt

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'tendencies.json')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
ROUTE = {'QUICK OUT': 'out', 'DEEP OUT': 'out', 'HITCH/CURL': 'curl', 'SCREEN': 'screen', 'IN/DIG': 'dig', 'GO': 'go', 'SHALLOW CROSS/DRAG': 'cross',
         'SLANT': 'slant', 'CORNER': 'corner', 'SWING': 'flat', 'POST': 'post', 'WHEEL': 'wheel', 'TEXAS/ANGLE': 'angle'}
FIX = {'LA': 'LAR', 'STL': 'LAR', 'SD': 'LAC', 'OAK': 'LV', 'WSH': 'WAS', 'JAC': 'JAX'}


def fetch(path, gz=False):
    try:
        req = urllib.request.Request(REL + path, headers={'User-Agent': 'rumble-hub'})
        raw = urllib.request.urlopen(req, timeout=180).read()
    except Exception as e:
        print('skip', path, e); return None
    return csv.DictReader(io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(raw)) if gz else io.BytesIO(raw), encoding='utf-8'))


def team(t):
    return FIX.get(t, t)


def add(d, k, w=1.0):
    d[k] = d.get(k, 0) + w


def norm(d, nd=3):
    tot = sum(d.values()) or 1
    return {k: round(v / tot, nd) for k, v in sorted(d.items(), key=lambda kv: -kv[1]) if v / tot >= 0.01}


def main():
    if '--daily' in sys.argv and os.path.exists(OUT) and json.load(open(OUT)).get('built') == dt.date.today().isoformat():
        print('already built today'); return
    seasons = [int(x) for x in sys.argv[sys.argv.index('--seasons') + 1:]] if '--seasons' in sys.argv else None
    if not seasons:
        y = dt.date.today().year
        seasons = [y, y - 1] if dt.date.today().month >= 9 else [y - 1, y - 2]
    T = collections.defaultdict(lambda: collections.defaultdict(float))     # team -> counters
    TD = collections.defaultdict(lambda: collections.defaultdict(float))    # defense team -> counters
    P = collections.defaultdict(lambda: collections.defaultdict(float))     # gsis -> counters
    PR = collections.defaultdict(lambda: collections.defaultdict(float))    # gsis -> route counts
    PG = collections.defaultdict(lambda: collections.defaultdict(float))    # gsis -> run gap counts
    PL = collections.defaultdict(lambda: collections.defaultdict(float))    # gsis -> side of the field he is targeted on (left, middle, right)
    PLR = collections.defaultdict(lambda: collections.defaultdict(float))   # gsis -> side he runs to
    loaded = 0
    gname, gteam = {}, {}
    for i, ssn in enumerate(seasons):
        w = 1.0 if i == 0 else 0.6
        pbp = fetch('pbp/play_by_play_%d.csv.gz' % ssn, True)
        if pbp is None: continue
        part, ftn = {}, {}
        rows = fetch('pbp_participation/pbp_participation_%d.csv' % ssn)
        if rows:
            for r in rows: part[(r['nflverse_game_id'], r['play_id'])] = r
        rows = fetch('ftn_charting/ftn_charting_%d.csv' % ssn)
        if rows:
            for r in rows: ftn[(r['nflverse_game_id'], r['nflverse_play_id'])] = r
        n = 0
        for r in pbp:
            if r['season_type'] != 'REG' or r['play_type'] not in ('pass', 'run') or not r['posteam']: continue
            n += 1
            o, d = team(r['posteam']), team(r['defteam']); k = (r['game_id'], r['play_id'])
            pa, fr = part.get(k), ftn.get(k)
            sg = r['shotgun'] == '1' or (pa and pa['offense_formation'] in ('SHOTGUN', 'EMPTY', 'PISTOL'))
            ispass = r['play_type'] == 'pass' and r['qb_scramble'] != '1'
            to = T[o]; add(to, 'n', w); add(to, 'sg', w * bool(sg))
            if pa and pa['offense_personnel']:
                pers = pa['offense_personnel']; add(to, 'pn', w)
                add(to, 'p11', w * ('1 RB' in pers and '1 TE' in pers and '3 WR' in pers)); add(to, 'p12', w * ('1 RB' in pers and '2 TE' in pers and '2 WR' in pers)); add(to, 'p21', w * ('2 RB' in pers and '1 TE' in pers and '2 WR' in pers))
            if ispass:
                add(to, 'pass', w); add(to, 'sgp', w * bool(sg))
                if fr:
                    add(to, 'fn', w); add(to, 'pa', w * (fr['is_play_action'] == 'TRUE')); add(to, 'scr', w * (fr['is_screen_pass'] == 'TRUE')); add(to, 'mot', w * (fr['is_motion'] == 'TRUE')); add(to, 'nh', w * (fr['is_no_huddle'] == 'TRUE'))
                    td = TD[d]; add(td, 'fn', w); add(td, 'blz', w * (int(fr['n_blitzers'] or 0) > 0))
                if pa and pa['defense_man_zone_type']:
                    td = TD[d]; add(td, 'mz', w); add(td, 'man', w * (pa['defense_man_zone_type'] == 'MAN_COVERAGE'))
                if pa and pa['defense_coverage_type']:
                    add(TD[d], 'cov_' + pa['defense_coverage_type'], w)
                if pa and pa['was_pressure'] in ('TRUE', 'FALSE'):
                    td = TD[d]; add(td, 'pn', w); add(td, 'press', w * (pa['was_pressure'] == 'TRUE'))
                q = r['passer_player_id']
                if q: gname[q] = r['passer_player_name']; gteam[q] = o
                if q:
                    pq = P[q]; add(pq, 'db', w); add(pq, 'sgp', w * bool(sg))
                    if fr: add(pq, 'fn', w); add(pq, 'pa', w * (fr['is_play_action'] == 'TRUE')); add(pq, 'scr', w * (fr['is_screen_pass'] == 'TRUE'))
                    if r['air_yards']: add(pq, 'ay', w * float(r['air_yards'])); add(pq, 'ayn', w)
                g = r['receiver_player_id']
                if g: gname[g] = r['receiver_player_name']; gteam[g] = o
                if g:
                    pg = P[g]; add(pg, 'tg', w)
                    if r['air_yards']: add(pg, 'ay', w * float(r['air_yards'])); add(pg, 'ayn', w)
                    if pa and pa['route'] in ROUTE: add(PR[g], ROUTE[pa['route']], w)
                    add(pg, 'sgt', w * bool(sg))
                    if r['pass_location'] in ('left', 'middle', 'right'): add(PL[g], r['pass_location'], w)
                    if r['complete_pass'] == '1' and r['yards_gained'] and float(r['yards_gained']) > 0: add(pg, 'yg', w * float(r['yards_gained'])); add(pg, 'yac', w * float(r['yards_after_catch'] or 0))
            else:
                add(to, 'run', w); add(to, 'sgr', w * bool(sg))
                g = r['rusher_player_id']
                if g: gname[g] = r['rusher_player_name']; gteam[g] = o
                if g:
                    pg = P[g]; add(pg, 'ru', w); add(pg, 'sgr', w * bool(sg)); add(pg, 'sc', w * (r['qb_scramble'] == '1'))
                    if r['run_location'] in ('left', 'middle', 'right'): add(PLR[g], r['run_location'], w)
                    if r['run_gap']: add(PG[g], r['run_gap'], w)
                    elif r['qb_scramble'] != '1' and r['run_location'] == 'middle': add(PG[g], 'middle', w)
                if r['run_gap'] and r['qb_scramble'] != '1': add(to, 'gap_' + r['run_gap'], w)
                elif r['qb_scramble'] != '1' and r['run_location'] == 'middle': add(to, 'gap_middle', w)
        print(ssn, n, 'plays')
        loaded += 1
    if not loaded:
        sys.exit('nothing loaded; keeping the old file')
    # gsis -> sleeper ids and positions
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    g2s = {m['gsis_id'].strip(): (pid, m.get('position')) for pid, m in sl.items() if m and (m.get('gsis_id') or '').strip()}
    def nk(n, t): return ''.join(ch for ch in (n or '').lower() if ch.isalnum()) + '|' + (t or '')
    byname = {}
    for pid, m in sl.items():
        if m and m.get('team') and m.get('last_name') and m.get('first_name'):
            byname.setdefault(nk(m['first_name'][0] + m['last_name'], m['team']), (pid, m.get('position')))
    for g in P:   # the rest by initial, surname and team
        if g not in g2s and g in gname:
            hit = byname.get(nk(gname[g].replace('.', ''), team(gteam[g])))
            if hit: g2s[g] = hit
    teams = {}
    for t, c in T.items():
        n = c['n'] or 1; ps = c['pass'] or 1; rs = c['run'] or 1; fn = c['fn'] or 1
        gaps = {k[4:]: v for k, v in c.items() if k.startswith('gap_')}
        e = {'sg': round(c['sg'] / n, 3), 'sgp': round(c['sgp'] / ps, 3), 'sgr': round(c['sgr'] / rs, 3), 'pass': round(c['pass'] / n, 3), 'pa': round(c['pa'] / fn, 3), 'scr': round(c['scr'] / fn, 3), 'mot': round(c['mot'] / fn, 3), 'gap': norm(gaps)}
        if c['pn']: e['p11'] = round(c['p11'] / c['pn'], 3); e['p12'] = round(c['p12'] / c['pn'], 3); e['p21'] = round(c['p21'] / c['pn'], 3)
        d = TD.get(t)
        if d:
            if d['fn']: e['blz'] = round(d['blz'] / d['fn'], 3)
            if d['mz']: e['man'] = round(d['man'] / d['mz'], 3)
            if d['pn']: e['press'] = round(d['press'] / d['pn'], 3)
            cov = {k[4:]: v for k, v in d.items() if k.startswith('cov_')}
            if cov: e['cov'] = norm(cov)
        teams[t] = e
    players = {}
    for g, c in P.items():
        if g not in g2s: continue
        pid, pos = g2s[g]; e = {}
        if c['tg'] >= 20:
            e['tg'] = round(c['tg']); e['adot'] = round(c['ay'] / (c['ayn'] or 1), 1)
            rt = norm(PR[g]) if PR.get(g) else None
            if rt: e['rt'] = rt
            e['sgt'] = round(c['sgt'] / c['tg'], 2)
            if c['yg'] >= 100: e['yac'] = round(min(1, c['yac'] / c['yg']), 2)
            if PL.get(g): e['loc'] = norm(PL[g], 2)
        if c['ru'] >= 25:
            e['ru'] = round(c['ru']); e['sgr'] = round(c['sgr'] / c['ru'], 2); e['gap'] = norm(PG[g])
            if PLR.get(g): e['rloc'] = norm(PLR[g], 2)
            if c['sc']: e['sc'] = round(c['sc'] / c['ru'], 2)
        if c['db'] >= 80:
            e['db'] = round(c['db']); e['sgp'] = round(c['sgp'] / c['db'], 2); e['adot'] = round(c['ay'] / (c['ayn'] or 1), 1)
            if c['fn']: e['pa'] = round(c['pa'] / c['fn'], 2); e['scr'] = round(c['scr'] / c['fn'], 2)
        if e: e['pos'] = pos; players[pid] = e
    out = {'built': dt.date.today().isoformat(), 'seasons': seasons, 'teams': teams, 'players': players}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print(len(teams), 'teams', len(players), 'players', os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
