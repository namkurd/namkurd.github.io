#!/usr/bin/env python3
"""One-time (re-runnable) backfill of week-by-week injury history: data/inj/<season>.json.

Sleeper keeps no history of past injury designations or IR slots, so this pulls two nflverse feeds:
  * weekly_rosters  - each player's roster status every week: RES = injured reserve / PUP / NFI, INA = inactive on game day, SUS = suspended
  * injuries        - the Wed/Fri injury report: Out / Doubtful / Questionable, with the body part
and merges them per player per week. Output {"p": {sleeper_id: ["<run-length encoded week chars>", ["Body part", ...], "<run-length encoded body index per week: a, b, ... or .>"]}}; "2.3R" = ..RRR.
Week chars: R injured reserve  P PUP/NFI  S suspended  O ruled Out  I inactive on game day  D Doubtful  Q Questionable  . active, no flag
(priority R > P > S > O > I > D > Q). Unnamed out/IR stretches borrow the nearest report within two weeks; data/inj_overrides.json holds hand-checked body parts for the rest. Regular season only. Usage: build_injury_history.py [first_season [last_season]]
       build_injury_history.py --refresh [hours]   # the hourly feed job: rebuild only the current season, and only when its file is older than that (default 20 h)"""
import csv, io, json, os, sys, time, urllib.request, collections

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(HUB, 'data', 'inj')
RW = 'https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_%d.csv'
IJ = 'https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_%d.csv'
FP = {'QB', 'RB', 'WR', 'TE', 'K', 'FB'}
IR_CODES = {'R01', 'R48', '', 'R27', 'R40', 'R06', 'R05_'}   # injured reserve (incl. designated to return)
PUP_CODES = {'R04', 'R05'}                                  # physically unable to perform / non-football injury
PRI = 'RPSOIDQ'

def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=180) as r:
        return list(csv.DictReader(io.TextIOWrapper(io.BytesIO(r.read()), encoding='utf-8')))

def sleeper_gsis():
    try:
        with urllib.request.urlopen(urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub'}), timeout=120) as r:
            return {p['gsis_id']: pid for pid, p in json.load(r).items() if p.get('gsis_id')}
    except Exception as e:
        print('sleeper players list skipped:', e, file=sys.stderr); return {}

OVR = {}   # hand-checked body parts for stretches nflverse leaves unnamed: {sleeper_id: {season: [[from_week, to_week, 'Foot'], ...]}}
try: OVR = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'inj_overrides.json')))
except Exception: pass

def rle(s):   # '..RRRR.' -> '2.4R1.' : a count before each run of 2+ (single chars stay bare)
    out, i = '', 0
    while i < len(s):
        j = i
        while j < len(s) and s[j] == s[i]: j += 1
        out += s[i] if j - i == 1 else '%d%s' % (j - i, s[i]); i = j
    return out

def trle(a):
    out, i = '', 0
    while i < len(a):
        j = i
        while j < len(a) and a[j] == a[i]: j += 1
        out += '%s%d' % (a[i], j - i); i = j
    return out

def noninj(b):
    # a report reason that is not an injury ('Not injury related - resting player', coach's decision, ...) -> '~Label'; the views treat it as a healthy scratch
    l = b.lower()
    if not (l.startswith(('not injury', 'non-injury', 'not-injury')) or 'coach' in l or 'suspension' in l or 'travel' in l or l in ('personal matter', 'personal', 'rest', 'resting player')): return ''
    return '~' + ('Rest' if 'rest' in l else 'Personal' if 'personal' in l else "Coach's decision" if 'coach' in l or 'team decision' in l else 'Suspension' if 'suspension' in l else 'Travel' if 'travel' in l else 'Discipline' if 'disciplin' in l else 'Other')

def build(season, g2s):
    nw = 17 if season < 2021 else 18
    code = {}      # (gsis, week) -> char
    wbody = {}     # (gsis, week) -> body part from that week's report
    ids = {}
    team = {}      # (gsis, week) -> NFL team that week
    for r in fetch(RW % season):
        if r['game_type'] != 'REG' or r['position'] not in FP: continue
        w = int(r['week'] or 0)
        if not 1 <= w <= nw: continue
        g = r['gsis_id']; ids[g] = r['sleeper_id'] or ids.get(g, '')
        if r.get('team'): team[(g, w)] = r['team']
        st, ab = r['status'], r['status_description_abbr']
        c = 'R' if st == 'RES' and ab in IR_CODES else 'P' if (st == 'RES' and ab in PUP_CODES) or st == 'PUP' else 'S' if st == 'SUS' else 'I' if st == 'INA' else ''
        if c: code[(g, w)] = c
        else: code.setdefault((g, w), '.')
    for r in fetch(IJ % season):
        if r['game_type'] != 'REG' or r['position'] not in FP: continue
        w = int(r['week'] or 0); g = r['gsis_id']
        if not 1 <= w <= nw: continue
        c = {'Out': 'O', 'Doubtful': 'D', 'Questionable': 'Q'}.get(r['report_status'], '')
        if c:
            cur = code.get((g, w), '.')
            if cur == '.' or PRI.index(c) < PRI.index(cur): code[(g, w)] = c
        b = (r['report_primary_injury'] or r['practice_primary_injury'] or '').strip()
        if b and len(b) < 60:
            b = noninj(b) or b
            if (g, w) not in wbody or wbody[(g, w)].startswith('~'): wbody[(g, w)] = b
    out = {}
    tm = {}        # sleeper id -> run-length encoded team per week ('KC9BUF9'; '.' = none), every player on the weekly rosters
    for g in {g for g, _ in code}:
        sid0 = ids.get(g) or g2s.get(g, '')
        if sid0 and any((g, w) in team for w in range(1, nw + 1)): tm[sid0] = trle([team.get((g, w), '.') for w in range(1, nw + 1)])

        s = ''.join(code.get((g, w), '.') for w in range(1, nw + 1))
        if not any(c in s for c in 'RPSOID'): continue   # Questionable-only players are left out to keep the files small
        sid = ids.get(g) or g2s.get(g, '')
        if not sid: continue
        bl, bs, prev, hold = [], '', '', ''   # hold: the injury named before a single active week (a bye) inside one stretch
        fill = {}   # an out / IR stretch with no injury named anywhere borrows the nearest report within two weeks either side
        w = 1
        while w <= nw:
            if s[w - 1] in 'RPSO':
                e = w
                while e < nw and (s[e] in 'RPSO' or (s[e] == '.' and e + 1 < nw and s[e + 1] in 'RPSO')): e += 1      # weeks w..e flagged (one active / bye week inside a stretch bridges it)
                nm = [k for k in range(w, e + 1) if wbody.get((g, k)) and not wbody[(g, k)].startswith('~')]
                if not nm:
                    near = [wbody.get((g, k)) for k in (w - 1, w - 2, e + 1, e + 2) if wbody.get((g, k)) and not wbody[(g, k)].startswith('~')]
                    if near:
                        for k in range(w, e + 1): fill[k] = near[0]
                else:   # weeks at the front of the stretch, before the first report that names it, take that name
                    for k in range(w, nm[0]): fill[k] = wbody[(g, nm[0])]
                w = e + 1
            else: w += 1
        ov = OVR.get(sid, {}).get(str(season), [])
        for w in range(1, nw + 1):
            b = wbody.get((g, w), '') or fill.get(w, '')
            for a, z, name in ov:
                if a <= w <= z and s[w - 1] in 'RPSO' and not b.startswith('~'): b = name
            if not b and s[w - 1] in 'RPSOI' and prev: b = prev   # an IR / out stretch keeps the injury named in the week before
            if not b and s[w - 1] in 'RPSO' and not prev and hold: b = hold   # ...and across one bye / active week in between
            if b and s[w - 1] != '.':
                if b not in bl: bl.append(b)
                bs += chr(97 + bl.index(b))
            else: bs += '.'
            hold = prev if s[w - 1] == '.' else ''   # an active week keeps the injury for the next week only
            prev = b if s[w - 1] != '.' and not b.startswith('~') else ''
        out[sid] = [rle(s), bl, rle(bs)]
    return out, tm

def current_season():
    import datetime; d = datetime.date.today(); return d.year if d.month >= 9 else d.year - 1

def refresh(hours):
    y = current_season(); path = os.path.join(OUT, '%d.json' % y)
    try:
        if time.time() - json.load(open(path)).get('t', 0) < hours * 3600:
            return print('injury history %d is fresh' % y)
    except Exception:
        pass
    g2s = sleeper_gsis(); o, tm = build(y, g2s)
    os.makedirs(OUT, exist_ok=True)
    with open(path, 'w') as f:
        json.dump({'t': int(time.time()), 'p': o, 'tm': tm}, f, separators=(',', ':'), sort_keys=True)
    print(y, len(o), 'players (refreshed)')

def main():
    if len(sys.argv) > 1 and sys.argv[1] == '--refresh':
        return refresh(float(sys.argv[2]) if len(sys.argv) > 2 else 20)
    a = [int(x) for x in sys.argv[1:3]]
    first = a[0] if a else 2016; last = a[1] if len(a) > 1 else None
    if last is None:
        last = current_season()
    g2s = sleeper_gsis()
    os.makedirs(OUT, exist_ok=True)
    for y in range(first, last + 1):
        try: o, tm = build(y, g2s)
        except Exception as e: print(y, 'skipped:', e, file=sys.stderr); continue
        with open(os.path.join(OUT, '%d.json' % y), 'w') as f:
            json.dump({'p': o, 'tm': tm}, f, separators=(',', ':'), sort_keys=True)
        print(y, len(o), 'players')

main()
