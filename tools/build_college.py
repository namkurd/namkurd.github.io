#!/usr/bin/env python3
"""data/college.json: college production for the Players page's Profile tab, {sleeper_id: {...}} for the WR, TE and RB on that page:
  dom  College Dominator: his share of his team's yards and touchdowns, averaged, in his best college season (WR/TE: receiving; RB: rushing + receiving)
  ba   Breakout Age: his age in the first college season he reached a 20% dominator (age on Sept 1 of that season)
  cy   the college season behind dom (his best)
  pc   percentiles (0-99, higher = better; breakout age: younger is better) among every WR/TE/RB drafted 2005 or later whose college line was found
Source: College Football Data (collegefootballdata.com, free key in CFBD_API_KEY), FBS players only; matched to the NFL by name and draft year.
Target share is not here: college football data has catches, not targets.

    CFBD_API_KEY=... python3 tools/build_college.py"""
import csv, io, json, os, re, sys, time, datetime as dt, urllib.request, urllib.parse

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'college.json')
CACHE = os.environ.get('CFBD_CACHE', '/tmp/cfbd_cache')
KEY = os.environ.get('CFBD_API_KEY', '')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
POS = {'QB': None, 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE'}
FIRST = 2003
THRESH = 0.20


def get(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub', 'Authorization': 'Bearer ' + KEY}), timeout=180).read()
        except Exception as e:
            print('retry', url[-60:], e); time.sleep(3 * (i + 1))
    return b'[]'


def cfbd(year, cat):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, '%d_%s.json' % (year, cat))
    if os.path.exists(p) and (year < dt.date.today().year - 1): return json.load(open(p))
    raw = get('https://api.collegefootballdata.com/stats/player/season?year=%d&category=%s' % (year, cat))
    open(p, 'wb').write(raw); return json.loads(raw)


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
    try:   # the free key allows 1,000 calls a month and a full build is about 50: once every four weeks is plenty (a new draft class is the only news)
        if '--force' not in sys.argv and (dt.date.today() - dt.date.fromisoformat(json.load(open(OUT)).get('_built', '2000-01-01'))).days < 28: print('college is fresh'); return
    except Exception: pass
    # lines[season][playerId] = {n, team, pos, ry, rt, uy, ut} (receiving, rushing); team totals per season
    L, T = {}, {}
    for y in range(FIRST, last + 1):
        S = L[y] = {}; TT = T[y] = {}
        for cat, ky, kt in (('receiving', 'ry', 'rt'), ('rushing', 'uy', 'ut')):
            for r in cfbd(y, cat):
                if r['statType'] not in ('YDS', 'TD'): continue
                d = S.setdefault(r['playerId'], {'n': r['player'], 'team': r['team'], 'pos': r['position'], 'ry': 0, 'rt': 0, 'uy': 0, 'ut': 0})
                k = ky if r['statType'] == 'YDS' else kt; d[k] += num(r['stat'])
                t = TT.setdefault(r['team'], {'ry': 0, 'rt': 0, 'uy': 0, 'ut': 0}); t[k] += num(r['stat'])
        print(y, len(S), 'players', len(TT), 'teams')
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
    rows = []
    for r in pl:
        grp = POS.get(r.get('position') or '')
        yr = r.get('draft_year') or r.get('rookie_season')
        if not grp or not yr or int(yr) < 2005: continue
        fy = int(yr) - 1
        if fy > last: continue
        cands = byname.get((nm(r.get('display_name')), fy), [])
        if not cands:
            cands = byname.get((nm(r.get('display_name')), fy - 1), []); fy -= 1 if cands else 0   # a player who sat out his last year before the draft
        if not cands:   # same surname, same school, same season: a nickname or a spelling difference
            for yy in (fy, fy - 1):
                cands = [c for c in bylast.get((nm((r.get('display_name') or ' ').split()[-1]), yy), []) if sch(c[1]['team']) & sch(r.get('college_name'))]
                if cands: fy = yy; break
        if not cands: continue
        pid, d = max(cands, key=lambda c: len(sch(c[1]['team']) & sch(r.get('college_name'))) * 1000 + c[1]['ry'] + c[1]['uy'])
        sh, yds = share(d, T[fy][d['team']], grp)
        best, bcy, ba, ymax = sh, fy, None, yds   # an injured last year (Jaxon Smith-Njigba) is judged by his best season, not the final one
        try: bd = dt.date.fromisoformat(r['birth_date'])
        except Exception: bd = None
        for y in range(FIRST, fy + 1):
            e = L[y].get(pid)
            if not e: continue
            s2, y2 = share(e, T[y][e['team']], grp); ymax = max(ymax, y2)
            if s2 > best: best, bcy = s2, y
            if s2 >= THRESH and bd and ba is None: ba = round((dt.date(y, 9, 1) - bd).days / 365.25, 1)
        if ymax < 100: continue
        rows.append({'g': r.get('gsis_id'), 'nm': nm(r.get('display_name')), 'grp': grp, 'dom': best, 'ba': ba, 'cy': bcy})
    pops = {}
    for r in rows: pops.setdefault(r['grp'], {'dom': [], 'ba': []})['dom'].append(r['dom']); (pops[r['grp']]['ba'].append(r['ba']) if r['ba'] else None)

    def pct(pop, v, low):
        worse = sum(1 for x in pop if (x > v if low else x < v)) + 0.5 * sum(1 for x in pop if x == v)
        return min(99, int(round(100 * worse / len(pop))))
    out = {}
    for r in rows:
        sid = g2s.get(r['g']) or nmap.get((r['nm'], r['grp']))
        if sid not in ids: continue
        e = {'dom': round(100 * r['dom'], 1), 'cy': r['cy'], 'pc': {'dom': pct(pops[r['grp']]['dom'], r['dom'], False)}}
        if r['ba']: e['ba'] = r['ba']; e['pc']['ba'] = pct(pops[r['grp']]['ba'], r['ba'], True)
        out[sid] = e
    out['_built'] = dt.date.today().isoformat()
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print('college: %d in the population, %d players written' % (len(rows), len(out) - 1))


if __name__ == '__main__': main()
