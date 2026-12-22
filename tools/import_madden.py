#!/usr/bin/env python3
"""data/ratings_madden.json: official Madden ratings for the skill players, matched to Sleeper ids, from the ratings workbook (one sheet per ratings update, newest first).
The ratings now come straight from EA's site: tools/fetch_madden_ea.py (this workbook importer is kept for an offline file).

    python3 tools/import_madden.py path/to/Madden_Ratings.xlsx

Each player takes his newest sheet's card:
  spd acc agi (speed, acceleration, agility)  cod (change of direction)  btk (break tackle)  trk (trucking)  stf (stiff arm)  juk (juke move)  spn (spin move)
  str jmp car (strength, jumping, carrying)  awr (awareness)  srr mrr drr (short, medium, deep route running)  ovr  arch (archetype)  rs (running style: stride and how the ball is carried)  ab (his abilities and X-Factors)
build_ratings.py merges this over its combine estimates (src 'madden'); data/ratings_manual.json still wins."""
import json, os, re, sys, urllib.request
import openpyxl

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'ratings_madden.json')
POS = {'QB': 'QB', 'HB': 'RB', 'RB': 'RB', 'WR': 'WR', 'TE': 'TE', 'FB': 'FB'}
SUF = re.compile(r'(jr|sr|ii|iii|iv|v)$')


def key(n): return SUF.sub('', re.sub(r'[^a-z]', '', (n or '').lower()))


def main():
    path = sys.argv[1]
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    by = {}
    for pid, m in sl.items():
        if not m: continue
        fp = set([m.get('position')] + list(m.get('fantasy_positions') or []))
        for p in fp & {'QB', 'RB', 'WR', 'TE', 'FB'}: by.setdefault((key(m.get('full_name') or ((m.get('first_name') or '') + (m.get('last_name') or ''))), p), []).append(pid)
    out, seen, miss = {}, set(), []
    for ws in wb.worksheets:   # newest first
        rows = ws.iter_rows(values_only=True); h = next(rows); ix = {c: i for i, c in enumerate(h) if c}
        g = lambda r, k: r[ix[k]] if k in ix else None
        for r in rows:
            mid = g(r, 'id'); pos = POS.get(g(r, 'position/id'))
            if mid is None or not pos or mid in seen: continue
            seen.add(mid)
            nm = ((g(r, 'firstName') or '') + (g(r, 'lastName') or ''))
            c = by.get((key(nm), pos)) or by.get((key(nm), 'RB' if pos == 'FB' else pos)) or []
            if len(c) > 1:   # same name twice: his jersey number
                jn = int(g(r, 'jerseyNum') or -1); c = [p for p in c if sl[p].get('number') == jn] or c
            if not c: miss.append('%s %s (%s)' % (g(r, 'firstName'), g(r, 'lastName'), pos)); continue
            pid = c[0]
            if pid in out: continue
            v = lambda k: int(g(r, 'stats/%s/value' % k)) if isinstance(g(r, 'stats/%s/value' % k), (int, float)) else None
            ab = [g(r, 'playerAbilities/%d/label' % i) for i in range(6) if g(r, 'playerAbilities/%d/label' % i)]
            rs = g(r, 'stats/runningStyle/value')
            out[pid] = {k: x for k, x in {'spd': v('speed'), 'acc': v('acceleration'), 'agi': v('agility'), 'cod': v('changeOfDirection'), 'btk': v('breakTackle'), 'trk': v('trucking'),
                                          'stf': v('stiffArm'), 'juk': v('jukeMove'), 'spn': v('spinMove'), 'str': v('strength'), 'jmp': v('jumping'), 'car': v('carrying'),
                                          'awr': v('awareness'), 'srr': v('shortRouteRunning'), 'mrr': v('mediumRouteRunning'), 'drr': v('deepRouteRunning'),   # Prime Vision's cone and the receivers' cuts
                                          'ovr': int(g(r, 'overallRating') or 0) or None, 'arch': re.sub(r' - \w+$', '', g(r, 'archetype/label') or '') or None,
                                          'rs': rs if isinstance(rs, str) and rs != 'None' else None, 'ab': ab or None}.items() if x is not None}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print('matched %d players; no Sleeper match for %d: %s' % (len(out), len(miss), ', '.join(miss[:30])))


if __name__ == '__main__':
    main()
