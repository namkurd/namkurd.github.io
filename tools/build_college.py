#!/usr/bin/env python3
"""data/college.json: the Players page's Profile tab, {sleeper_id: {...}} for the QB, RB, WR and TE on that page:
  dom  College Dominator: his share of his team's yards and touchdowns, averaged, in his best college season (WR/TE: receiving; RB: rushing + receiving)
  ba   Breakout Age: his age in the first college season he reached a 20% dominator (age on Sept 1 of that season)
  cy   his best college season (QB: most passing yards; others: highest Dominator)
  rc   [stars, national rank, rating, class year]: his high school recruiting profile
  sr   the rank (1 = toughest) of his team's strength of schedule that season (the average rating of the FBS teams it played)
  ga   [games he recorded a stat in, his team's games] across his college seasons from 2015 on (CFBD box scores; college injury reports don't exist, so a missed game is a game with no stat)
  tr   [number of transfers, school1, school2, ...]: from the teams on his college lines plus College Football Data's transfer portal (2021 on)
  ty   the seasons he spent at each school in tr, as text ("2021-22"), same order
  m    that season's line: QB cmp ypa tdr intr rsh; WR/TE ryd ypr rtd; RB uyd ypc utd ryd; all: ppa (points added per play, College Football Data) usg (share of team plays) sos (his schedule's strength)
  pc   (prod is the average of his production percentiles, ranked again among his position)  percentiles (0-99, higher = better; breakout age and interception rate: lower is better) among every player of his position drafted 2005 or later whose line was found
Source: College Football Data (collegefootballdata.com, free key in CFBD_API_KEY), FBS players only; matched to the NFL by name and draft year.
Target share is not here: college football data has catches, not targets.

    CFBD_API_KEY=... python3 tools/build_college.py"""
import csv, io, json, os, re, sys, time, datetime as dt, urllib.request, urllib.parse

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'college.json')
CACHE = os.environ.get('CFBD_CACHE', '/tmp/cfbd_cache')
KEY = os.environ.get('CFBD_API_KEY', '')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
POS = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE'}
FIRST = 2003
THRESH = 0.20


def get(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub', 'Authorization': 'Bearer ' + KEY}), timeout=180).read()
        except Exception as e:
            print('retry', url[-60:], e); time.sleep(3 * (i + 1))
    return b'[]'


def cfbd(year, cat, path=None):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, '%d_%s.json' % (year, cat))
    if os.path.exists(p) and (year < dt.date.today().year - 1): return json.load(open(p))
    raw = get('https://api.collegefootballdata.com/' + (path or 'stats/player/season?year=%d&category=%s') % ((year, cat) if not path else (year,)))
    open(p, 'wb').write(raw); return json.loads(raw)


def boxes(year):
    """[(team, set of athlete ids with a stat)] for every FBS game side that season, from College Football Data's weekly box scores; cached in a compact form."""
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, '%d_box.json' % year)
    if os.path.exists(p) and year < dt.date.today().year - 1: return [(t, set(i)) for t, i in json.load(open(p))]
    out = []
    for stype, weeks in (('regular', range(1, 16)), ('postseason', (1,))):
        for w in weeks:
            for g in json.loads(get('https://api.collegefootballdata.com/games/players?year=%d&seasonType=%s&week=%d' % (year, stype, w))):
                for side in g.get('teams') or []:
                    ids = {a['id'] for c in side.get('categories') or [] for t in c.get('types') or [] for a in t.get('athletes') or [] if a.get('id')}
                    out.append((side['team'], ids))
    json.dump([[t, sorted(i)] for t, i in out], open(p, 'w'), separators=(',', ':'))
    return out


def nm(s): return re.sub(r'(jr|sr|ii|iii|iv|v)$', '', re.sub(r'[^a-z]', '', (s or '').lower()))
def num(v):
    try: return float(v)
    except Exception: return 0.0


def fetch_csv(path):
    raw = urllib.request.urlopen(urllib.request.Request(REL + path, headers={'User-Agent': 'rumble-hub'}), timeout=180).read()
    return list(csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8')))


def main():
    last = dt.date.today().year
    if not KEY: print('college: no CFBD_API_KEY, nothing to do'); return
    try:   # the free key allows 1,000 calls a month and a full build is about 120: once every four weeks is plenty (a new draft class is the only news)
        if '--force' not in sys.argv and (dt.date.today() - dt.date.fromisoformat(json.load(open(OUT)).get('_built', '2000-01-01'))).days < 28: print('college is fresh'); return
    except Exception: pass
    # L[season][playerId] = {n, team, pos, ry rc rt (receiving yards, catches, TDs), uy uc ut (rushing), py pa pc pt pi (passing yards, attempts, completions, TDs, INTs)}; team totals per season
    L, T, PP, US = {}, {}, {}, {}
    K = {('receiving', 'YDS'): 'ry', ('receiving', 'REC'): 'rc', ('receiving', 'TD'): 'rt', ('rushing', 'YDS'): 'uy', ('rushing', 'CAR'): 'uc', ('rushing', 'TD'): 'ut',
         ('passing', 'YDS'): 'py', ('passing', 'ATT'): 'pa', ('passing', 'COMPLETIONS'): 'pc', ('passing', 'TD'): 'pt', ('passing', 'INT'): 'pi'}
    ZERO = dict.fromkeys(K.values(), 0)
    for y in range(FIRST, last + 1):
        S = L[y] = {}; TT = T[y] = {}
        for cat in ('receiving', 'rushing', 'passing'):
            for r in cfbd(y, cat):
                k = K.get((cat, r['statType']))
                if not k: continue
                d = S.setdefault(r['playerId'], dict(ZERO, n=r['player'], team=r['team'], pos=r['position']))
                d[k] += num(r['stat'])
                t = TT.setdefault(r['team'], dict(ZERO)); t[k] += num(r['stat'])
        PP[y] = {r['id']: r['averagePPA']['all'] for r in cfbd(y, 'ppa', 'ppa/players/season?year=%d') if (r.get('averagePPA') or {}).get('all') is not None}
        US[y] = {r['id']: r['usage'] for r in cfbd(y, 'usage', 'player/usage?year=%d') if (r.get('usage') or {}).get('overall') is not None}
        print(y, len(S), 'players', len(TT), 'teams', len(PP[y]), 'ppa')
    GFROM = 2015
    A, TG = {}, {}   # A[id][season] = games with a stat; TG[season][team] = games the team played
    for y in range(GFROM, last + 1):
        for team, ids in boxes(y):
            TG.setdefault(y, {}); TG[y][team] = TG[y].get(team, 0) + 1
            for i in ids: A.setdefault(i, {}); A[i][y] = A[i].get(y, 0) + 1
        print(y, 'box scores', sum(TG[y].values()), 'team games')
    SOS = {}   # SOS[season][team] = average rating (College Football Data's SRS) of the FBS opponents it played
    for y in range(FIRST, last + 1):
        srs = {r['team']: r['rating'] for r in cfbd(y, 'srs', 'ratings/srs?year=%d') if r.get('rating') is not None}
        opp = {}
        for g in cfbd(y, 'games', 'games?year=%d&seasonType=regular'):
            a, b = g.get('homeTeam'), g.get('awayTeam')
            if g.get('completed') and a in srs and b in srs: opp.setdefault(a, []).append(srs[b]); opp.setdefault(b, []).append(srs[a])
        SOS[y] = {t: sum(v) / len(v) for t, v in opp.items() if len(v) >= 6}
    SRK = {y: {t: i + 1 for i, (t, _) in enumerate(sorted(S.items(), key=lambda kv: -kv[1]))} for y, S in SOS.items()}
    PORTAL = {}   # name -> [(origin, destination)] since 2021
    for y in range(2021, last + 1):
        for r in cfbd(y, 'portal', 'player/portal?year=%d'):
            PORTAL.setdefault(nm(r.get('lastName') or ''), []).append((r.get('origin'), r.get('destination'), r.get('transferDate') or '', nm(r.get('firstName') or '')[:3]))
    REC = {}   # high school recruiting classes: by CFBD athlete id, and by (name, class)
    RN = {}
    for y in range(2002, last + 1):
        for r in cfbd(y, 'recruits', 'recruiting/players?year=%d&classification=HighSchool'):
            if r.get('rating') is None: continue
            e = (r['stars'], r['ranking'], r['rating'], y, r.get('committedTo'), r.get('position'))
            if r.get('athleteId'): REC[str(r['athleteId'])] = e
            RN.setdefault((nm(r['name']), y), []).append(e)
    byname, bylast = {}, {}
    for y, S in L.items():
        for pid, d in S.items():
            byname.setdefault((nm(d['n']), y), []).append((pid, d))
            bylast.setdefault((nm((d['n'] or ' ').split()[-1]), y), []).append((pid, d))   # for men the NFL knows by a nickname (Bucky Irving was Mar'Keise Irving at Oregon)
    pl = fetch_csv('players/players.csv')
    idx = json.load(open(os.path.join(HUB, 'data', 'players', 'index.json'))); ids = {r[0] for r in idx['rows']}
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90)); g2s = {m['gsis_id']: s for s, m in sl.items() if m and m.get('gsis_id')}
    nmap = {}   # most players have no gsis id on Sleeper: match the rest by name and position
    for sid in ids:
        m = sl.get(sid) or {}
        if POS.get(m.get('position') or ''): nmap[(nm(m.get('full_name')), POS[m['position']])] = sid
    sch = lambda s: set(re.findall(r'[a-z]+', re.sub(r'\b(state|st)\b', 'st', (s or '').lower()))) - {'of', 'the', 'university'}

    def share(d, tm, grp):
        if grp == 'RB': y, t, ty, tt = d['ry'] + d['uy'], d['rt'] + d['ut'], tm['ry'] + tm['uy'], tm['rt'] + tm['ut']
        else: y, t, ty, tt = d['ry'], d['rt'], tm['ry'], tm['rt']
        return (0.5 * (y / ty if ty else 0) + 0.5 * (t / tt if tt else 0)), y
    OKPOS = {'QB': {'QB', 'ATH'}, 'RB': {'RB', 'APB', 'ATH', 'FB'}, 'WR': {'WR', 'ATH'}, 'TE': {'TE', 'ATH', 'WR'}}
    rows = []
    for r in pl:
        grp = POS.get(r.get('position') or '')
        yr = r.get('draft_year') or r.get('rookie_season')
        if not grp or not yr or int(yr) < 2005: continue
        fy = int(yr) - 1
        if fy > last: continue
        row = {'g': r.get('gsis_id'), 'nm': nm(r.get('display_name')), 'grp': grp}
        cands = byname.get((nm(r.get('display_name')), fy), [])
        if not cands:
            cands = byname.get((nm(r.get('display_name')), fy - 1), []); fy -= 1 if cands else 0   # a player who sat out his last year before the draft
        if not cands:   # same surname, same school, same season: a nickname or a spelling difference
            for yy in (fy, fy - 1):
                cands = [c for c in bylast.get((nm((r.get('display_name') or ' ').split()[-1]), yy), []) if sch(c[1]['team']) & sch(r.get('college_name'))]
                if cands: fy = yy; break
        pid = None
        if cands:
            pid, d = max(cands, key=lambda c: len(sch(c[1]['team']) & sch(r.get('college_name'))) * 1000 + c[1]['ry'] + c[1]['uy'] + c[1]['py'])
            try: bd = dt.date.fromisoformat(r['birth_date'])
            except Exception: bd = None
            if grp == 'QB':
                best, bcy, ymax = d['py'], fy, d['py']
                for y in range(FIRST, fy + 1):
                    e = L[y].get(pid)
                    if e and e['py'] > best: best, bcy = e['py'], y
                ok = best >= 300
                if ok: row.update(cy=bcy, line=L[bcy][pid], ykey=(bcy, pid))
            else:
                sh, yds = share(d, T[fy][d['team']], grp)
                best, bcy, ba, ymax = sh, fy, None, yds   # an injured last year (Jaxon Smith-Njigba) is judged by his best season, not the final one
                for y in range(FIRST, fy + 1):
                    e = L[y].get(pid)
                    if not e: continue
                    s2, y2 = share(e, T[y][e['team']], grp); ymax = max(ymax, y2)
                    if s2 > best: best, bcy = s2, y
                    if s2 >= THRESH and bd and ba is None: ba = round((dt.date(y, 9, 1) - bd).days / 365.25, 1)
                ok = ymax >= 100
                if ok: row.update(dom=best, ba=ba, cy=bcy, line=L[bcy][pid], team=T[bcy][L[bcy][pid]['team']], ykey=(bcy, pid))
            # schools he played for, in order, plus the portal's account (it also knows the FCS or junior college he left)
            seq, ys = [], {}
            for y in range(FIRST, fy + 1):
                if pid in L[y]:
                    t = L[y][pid]['team']; ys.setdefault(t, []).append(y)
                    if not seq or seq[-1] != t: seq.append(t)
            fi = nm(r.get('display_name'))[:3]
            pt = sorted((e for e in PORTAL.get(nm((r.get('display_name') or ' ').split()[-1]), []) if e[1] and e[3] == fi and any(sch(e[1]) & sch(t) or sch(e[0]) & sch(t) for t in seq + [r.get('college_name')])), key=lambda e: e[2])
            if len(pt) > len(seq) + 1: pt = []   # a common surname matched other men
            route = [pt[0][0]] + [e[1] for e in pt] if len(pt) >= len(seq) - 1 and pt else list(seq)
            route = [t for i, t in enumerate(route) if i == 0 or not (sch(t) == sch(route[i - 1]))]
            def span(a, b): return '' if not a and not b else str(a or b) if (not a or not b or a == b) else '%d-%s' % (a, str(b)[2:] if str(a)[:2] == str(b)[:2] else b)
            yrs = []
            for i, t in enumerate(route):
                m = [k for k in ys if sch(k) & sch(t)]
                if m: yrs.append(span(min(ys[m[0]]), max(ys[m[0]])))
                elif i == 0 and pt: yrs.append(span((r.get('rc') or [0] * 4)[3] if False else None, int(pt[0][2][:4]) - 1 if pt[0][2][:4].isdigit() else None))
                else: yrs.append('')
            row['tr'] = [len(route) - 1] + route; row['ty'] = yrs
            # games with a stat out of his team's games, from his first season on the stat lines (2015 on) to his last
            ap = A.get(pid, {})
            if ap and min(ap) >= GFROM and fy >= GFROM:
                played = possible = 0; tm = None
                for y in range(min(ap), fy + 1):
                    if pid in L[y]: tm = L[y][pid]['team']
                    played += ap.get(y, 0); possible += TG.get(y, {}).get(tm, 0)
                if possible >= 8: row['ga'] = [played, possible]
        # high school profile: by the CFBD athlete id, else the one recruit of that name in the five classes before his last season at his position
        rc = REC.get(pid) if pid else None
        if not rc:
            cs = [e for y in range(fy - 5, fy) for e in RN.get((nm(r.get('display_name')), y), []) if (e[5] or '') in OKPOS[grp] or sch(e[4]) & sch(r.get('college_name'))]
            if len(cs) == 1 or (cs and len({c[:4] for c in cs}) == 1): rc = cs[0]
        if rc: row['rc'] = rc
        if row.get('line') or rc: rows.append(row)
    def metrics(row):
        d, grp, m = row['line'], row['grp'], {}
        y, pid = row['ykey']
        if grp == 'QB':
            if d['pa'] >= 100:
                m['cmp'] = 100 * d['pc'] / d['pa']; m['ypa'] = d['py'] / d['pa']; m['tdr'] = 100 * d['pt'] / d['pa']; m['intr'] = 100 * d['pi'] / d['pa']
            m['rsh'] = d['uy']
        elif grp == 'RB':
            m['uyd'] = d['uy']; m['utd'] = d['ut']; m['ryd'] = d['ry']
            if d['uc'] >= 50: m['ypc'] = d['uy'] / d['uc']
        else:
            m['ryd'] = d['ry']; m['rtd'] = d['rt']
            if d['rc'] >= 20: m['ypr'] = d['ry'] / d['rc']
        t = d['team']
        if t in SOS.get(y, {}): m['sos'] = SOS[y][t]; row['sr'] = SRK[y][t]
        if pid in PP[y]: m['ppa'] = PP[y][pid]
        if pid in US[y]:   # a quarterback's share of ALL plays says how run-heavy his team was (Indiana's Heisman winner read 43%): for him it is his share of the team's passes instead
            u = US[y][pid]; m['usg'] = 100 * (u.get('pass') if grp == 'QB' and u.get('pass') is not None else u['overall'])
        return m
    for r in rows:
        r['m'] = metrics(r) if r.get('line') else {}
    PROD = {'QB': ('cmp', 'ypa', 'tdr', 'intr', 'rsh', 'ppa'), 'RB': ('uyd', 'ypc', 'utd', 'ryd', 'ppa'), 'WR': ('ryd', 'ypr', 'rtd', 'ppa'), 'TE': ('ryd', 'ypr', 'rtd', 'ppa')}
    pops = {}
    def add(grp, k, v):
        if v is not None: pops.setdefault(grp, {}).setdefault(k, []).append(v)
    for r in rows:
        add(r['grp'], 'dom', r.get('dom')); add(r['grp'], 'ba', r.get('ba'))
        if r.get('rc'): add(r['grp'], 'rc', r['rc'][2])
        for k, v in r['m'].items(): add(r['grp'], k, v)
        if r.get('ga'): add(r['grp'], 'ca', r['ga'][0] / r['ga'][1])

    def pct(pop, v, low):
        worse = sum(1 for x in pop if (x > v if low else x < v)) + 0.5 * sum(1 for x in pop if x == v)
        return min(99, int(round(100 * worse / len(pop))))
    LOW = {'ba', 'intr'}
    PROD = {'QB': ('cmp', 'ypa', 'tdr', 'intr', 'rsh', 'ppa'), 'RB': ('uyd', 'ypc', 'utd', 'ryd', 'ppa'), 'WR': ('ryd', 'ypr', 'rtd', 'ppa'), 'TE': ('ryd', 'ypr', 'rtd', 'ppa')}
    for r in rows:   # one production score: the average of his percentiles on the measures for his position (at least three), ranked again among his position
        ps = [pct(pops[r['grp']][k], r['m'][k], k in LOW) for k in PROD[r['grp']] if k in r['m']]
        if len(ps) >= 3: r['prod'] = sum(ps) / len(ps); add(r['grp'], 'prod', r['prod'])
    out = {}
    for r in rows:
        sid = g2s.get(r['g']) or nmap.get((r['nm'], r['grp']))
        if sid not in ids: continue
        e = {'pc': {}}
        def put(k, v):
            e['pc'][k] = pct(pops[r['grp']][k], v, k in LOW)
        if r.get('line'):
            e['cy'] = r['cy']
            if r.get('dom') is not None: e['dom'] = round(100 * r['dom'], 1); put('dom', r['dom'])
            if r.get('ba'): e['ba'] = r['ba']; put('ba', r['ba'])
            e['m'] = {k: round(v, 3 if k == 'ppa' else 1) for k, v in r['m'].items()}
            for k, v in r['m'].items(): put(k, v)
            if r.get('prod') is not None: put('prod', r['prod'])
            if r.get('sr'): e['sr'] = r['sr']
            e['tm'] = r['line']['team']
        if r.get('tr'): e['tr'] = r['tr']; e['ty'] = r['ty']
        if r.get('ga'): e['ga'] = r['ga']; put('ca', r['ga'][0] / r['ga'][1])
        if r.get('rc'): e['rc'] = [r['rc'][0], r['rc'][1], round(r['rc'][2], 4), r['rc'][3]]; put('rc', r['rc'][2])
        out[sid] = e
    out['_built'] = dt.date.today().isoformat()
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print('college: %d in the population, %d players written (%d recruits)' % (len(rows), len(out) - 1, sum(1 for v in out.values() if isinstance(v, dict) and 'rc' in v)))


if __name__ == '__main__': main()
