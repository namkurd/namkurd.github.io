#!/usr/bin/env python3
"""Madden ratings straight from EA's ratings site (www.ea.com/games/madden-nfl/ratings), every position, offense and defense.

    python3 tools/fetch_madden_ea.py            then  python3 tools/build_ratings.py  and  python3 tools/build_replay_cast.py

Writes:
  data/madden_ea.json      the snapshot: every player's card (name, team, position, number, overall, archetype, abilities, every rating)
  data/ratings_madden.json the skill players' cards, matched to Sleeper ids, in the keys build_ratings.py merges (as tools/import_madden.py did
                           from the workbook): spd acc agi cod btk trk stf juk spn str jmp car awr srr mrr drr ovr arch rs ab
  data/def_players.json    every defense's players, best first by group (dl lb db sf): number, overall, speed, acceleration, agility, pursuit, tackle, hit power, height, weight, name,
                           block shedding, power and finesse moves, play recognition, man and zone coverage, strength, jumping, press
  data/team_ratings.json   each team's units for the replay engine: rush (its best four pass rushers' moves and block shedding), cov (its
                           best five cover men), pblk (its five best pass blockers), qbawr (its starter's awareness); rushP covP pblkP place each unit in the league, 0 the worst to 1 the best
EA updates the site through the season; run this again to pick the new ratings up."""
import json, os, re, sys, time, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://www.ea.com/games/madden-nfl/ratings?page=%d'
SKILL = {'QB': 'QB', 'HB': 'RB', 'RB': 'RB', 'WR': 'WR', 'TE': 'TE', 'FB': 'FB'}
SUF = re.compile(r'(jr|sr|ii|iii|iv|v)$')
TEAMS = {'Arizona Cardinals': 'ARI', 'Atlanta Falcons': 'ATL', 'Baltimore Ravens': 'BAL', 'Buffalo Bills': 'BUF', 'Carolina Panthers': 'CAR', 'Chicago Bears': 'CHI', 'Cincinnati Bengals': 'CIN', 'Cleveland Browns': 'CLE', 'Dallas Cowboys': 'DAL', 'Denver Broncos': 'DEN', 'Detroit Lions': 'DET', 'Green Bay Packers': 'GB', 'Houston Texans': 'HOU', 'Indianapolis Colts': 'IND', 'Jacksonville Jaguars': 'JAX', 'Kansas City Chiefs': 'KC', 'Las Vegas Raiders': 'LV', 'Los Angeles Chargers': 'LAC', 'Los Angeles Rams': 'LAR', 'Miami Dolphins': 'MIA', 'Minnesota Vikings': 'MIN', 'New England Patriots': 'NE', 'New Orleans Saints': 'NO', 'New York Giants': 'NYG', 'New York Jets': 'NYJ', 'NY Giants': 'NYG', 'NY Jets': 'NYJ', 'Philadelphia Eagles': 'PHI', 'Pittsburgh Steelers': 'PIT', 'San Francisco 49ers': 'SF', 'Seattle Seahawks': 'SEA', 'Tampa Bay Buccaneers': 'TB', 'Tennessee Titans': 'TEN', 'Washington Commanders': 'WAS'}


def key(n): return SUF.sub('', re.sub(r'[^a-z]', '', (n or '').lower()))


def page(n):
    for tries in range(4):
        try:
            req = urllib.request.Request(URL % n, headers={'User-Agent': 'Mozilla/5.0 (rumble-hub ratings)', 'Accept-Encoding': 'identity'})
            s = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
            d = json.loads(re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', s, re.S).group(1))
            return d['props']['pageProps']['ratingDetails']
        except Exception as e:
            print('page %d: %s (retrying)' % (n, e)); time.sleep(2 + tries * 3)
    raise SystemExit('could not read page %d' % n)


def main():
    if '--snapshot' in sys.argv:   # rebuild the derived files from the saved snapshot, no fetch
        snap = json.load(open(os.path.join(HUB, 'data', 'madden_ea.json')))['players']; derive(snap); return
    first = page(1); items = list(first['items']); pages = (first.get('totalItems', 0) + 99) // 100
    for n in range(2, pages + 1): items += page(n)['items']; time.sleep(0.4)
    snap = []
    for it in items:
        st = {k: v.get('value') for k, v in (it.get('stats') or {}).items() if isinstance(v, dict)}
        tm = it.get('team') or {}; pos = it.get('position') or {}
        snap.append({'id': it.get('id'), 'fn': it.get('firstName'), 'ln': it.get('lastName'), 'team': TEAMS.get(tm.get('label'), tm.get('label')), 'pos': pos.get('id'), 'side': (pos.get('positionType') or {}).get('id'),
                     'no': it.get('jerseyNum'), 'ovr': it.get('overallRating'), 'ht': it.get('height'), 'wt': it.get('weight'), 'arch': re.sub(r' - \w+$', '', (it.get('archetype') or {}).get('label') or '') or None,
                     'ab': [a.get('label') for a in (it.get('playerAbilities') or []) if a.get('label')] or None, 'st': st})
    json.dump({'source': 'www.ea.com/games/madden-nfl/ratings', 'fetched': time.strftime('%Y-%m-%d'), 'players': snap}, open(os.path.join(HUB, 'data', 'madden_ea.json'), 'w'), separators=(',', ':'))
    print('EA ratings: %d players' % len(snap))
    derive(snap)


def derive(snap):

    # the skill players, matched to Sleeper ids (by name and position; the jersey number or team when a name is shared)
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90)); by = {}
    for pid, m in sl.items():
        if not m: continue
        for p in set([m.get('position')] + list(m.get('fantasy_positions') or [])) & {'QB', 'RB', 'WR', 'TE', 'FB'}:
            by.setdefault((key(m.get('full_name') or ((m.get('first_name') or '') + (m.get('last_name') or ''))), p), []).append(pid)
    out, miss = {}, []
    for p in snap:
        pos = SKILL.get(p['pos'])
        if not pos: continue
        c = by.get((key((p['fn'] or '') + (p['ln'] or '')), pos)) or by.get((key((p['fn'] or '') + (p['ln'] or '')), 'RB' if pos == 'FB' else pos)) or []
        if len(c) > 1: c = [x for x in c if sl[x].get('number') == p['no']] or [x for x in c if sl[x].get('team') == p['team']] or c
        if not c: miss.append('%s %s (%s)' % (p['fn'], p['ln'], p['pos'])); continue
        s = p['st']; rs = s.get('runningStyle')
        card = {'spd': s.get('speed'), 'acc': s.get('acceleration'), 'agi': s.get('agility'), 'cod': s.get('changeOfDirection'), 'btk': s.get('breakTackle'), 'trk': s.get('trucking'), 'stf': s.get('stiffArm'),
                'juk': s.get('jukeMove'), 'spn': s.get('spinMove'), 'str': s.get('strength'), 'jmp': s.get('jumping'), 'car': s.get('carrying'), 'awr': s.get('awareness'), 'srr': s.get('shortRouteRunning'),
                'mrr': s.get('mediumRouteRunning'), 'drr': s.get('deepRouteRunning'), 'rls': s.get('release'),   # off the line against a press corner
                'cth': s.get('catching'), 'cit': s.get('catchInTraffic'), 'spc': s.get('spectacularCatch'),   # how he catches: hands, in a crowd, the highlight grab
                'ovr': p['ovr'], 'arch': p['arch'], 'rs': rs if isinstance(rs, str) and rs != 'None' else None, 'ab': p['ab']}
        if pos == 'QB': card.update({'thp': s.get('throwPower'), 'tas': s.get('throwAccuracyShort'), 'tam': s.get('throwAccuracyMid'), 'tad': s.get('throwAccuracyDeep'),   # the passer: arm, touch at each depth,
                                     'tor': s.get('throwOnTheRun'), 'tup': s.get('throwUnderPressure'), 'pac': s.get('playAction'), 'bsk': s.get('breakSack')})   # on the move, with a man in his face, the fake, shedding a sack
        out.setdefault(c[0], {k: v for k, v in card.items() if v is not None})
    keep = os.path.join(HUB, 'data', 'ratings_madden.json')   # a player EA no longer lists (retired, released) keeps his last card
    if os.path.exists(keep):
        for pid, c in json.load(open(keep)).items(): out.setdefault(pid, c)
    json.dump(out, open(os.path.join(HUB, 'data', 'ratings_madden.json'), 'w'), separators=(',', ':'), sort_keys=True)
    print('skill players matched to Sleeper: %d; no match for %d: %s' % (len(out), len(miss), ', '.join(miss[:20])))

    # each team's units
    tm = {}
    for p in snap:
        if p['team'] in TEAMS.values(): tm.setdefault(p['team'], []).append(p)
    avg = lambda xs: round(sum(xs) / len(xs), 1) if xs else None
    teams = {}
    for t, ps in tm.items():
        st = lambda q, k: q['st'].get(k) or 0
        rush = sorted([max(st(q, 'powerMoves'), st(q, 'finesseMoves')) * .6 + st(q, 'blockShedding') * .4 for q in ps if q['pos'] in ('LEDG', 'REDG', 'LEDGE', 'REDGE', 'DT', 'LE', 'RE', 'SAM', 'WILL')], reverse=True)[:4]
        cov = sorted([max(st(q, 'manCoverage'), st(q, 'zoneCoverage')) for q in ps if q['pos'] in ('CB', 'FS', 'SS')], reverse=True)[:5]
        pblk = sorted([st(q, 'passBlock') for q in ps if q['pos'] in ('LT', 'LG', 'C', 'RG', 'RT')], reverse=True)[:5]
        qb = sorted([q for q in ps if q['pos'] == 'QB'], key=lambda q: -(q['ovr'] or 0))[:1]
        teams[t] = {'rush': avg(rush), 'cov': avg(cov), 'pblk': avg(pblk), 'qbawr': qb[0]['st'].get('awareness') if qb else None}
    for k in ('rush', 'cov', 'pblk'):   # and where each unit stands in the league: 0 the worst, 1 the best
        vs = sorted(v[k] for v in teams.values() if v[k] is not None)
        for v in teams.values(): v[k + 'P'] = round(vs.index(v[k]) / max(1, len(vs) - 1), 2) if v[k] is not None else None
    json.dump(teams, open(os.path.join(HUB, 'data', 'team_ratings.json'), 'w'), separators=(',', ':'), sort_keys=True)
    print('team units: %d teams' % len(teams))

    # each defense, best first by position group, for the replays: the men who line up, with their number, build and the ratings that move them
    GRP = {'DT': 'dl', 'LEDG': 'dl', 'REDG': 'dl', 'LE': 'dl', 'RE': 'dl', 'MIKE': 'lb', 'WILL': 'lb', 'SAM': 'lb', 'MLB': 'lb', 'LOLB': 'lb', 'ROLB': 'lb', 'CB': 'db', 'FS': 'sf', 'SS': 'sf'}
    dp = {}
    for p in sorted(snap, key=lambda q: -(q['ovr'] or 0)):
        g = GRP.get(p['pos'])
        if not g or p['team'] not in TEAMS.values(): continue
        st = p['st']
        dp.setdefault(p['team'], []).append([((p['fn'] or '')[:1] + '.' + (p['ln'] or '')), g, p['no'], p['ovr'], st.get('speed'), st.get('acceleration'), st.get('agility'), st.get('pursuit'), st.get('tackle'), st.get('hitPower'), p['ht'], p['wt'], (p['fn'] or '') + ' ' + (p['ln'] or ''),
                                              st.get('blockShedding'), st.get('powerMoves'), st.get('finesseMoves'), st.get('playRecognition'), st.get('manCoverage'), st.get('zoneCoverage'), st.get('strength'), st.get('jumping'), st.get('press')])   # after 'full', so older readers keep their columns
    json.dump({'k': ['n', 'g', 'no', 'ovr', 'spd', 'acc', 'agi', 'pur', 'tak', 'hit', 'ht', 'wt', 'full', 'bsh', 'pmv', 'fmv', 'prc', 'mcv', 'zcv', 'str', 'jmp', 'prs'], 't': dp}, open(os.path.join(HUB, 'data', 'def_players.json'), 'w'), separators=(',', ':'))
    print('defenders: %d teams' % len(dp))


if __name__ == '__main__':
    main()
