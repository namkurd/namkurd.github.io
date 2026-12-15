#!/usr/bin/env python3
"""Builds the Managers page's data: one JSON file per manager (data/managers/<id>.json) and data/managers/index.json, from every league tool.

    python3 tools/build_managers.py --rb /path/to/Recordbook        # the Record Book checkout: its engine loads and normalizes the league's data
    RB_SRC=/path/with/lowercase/repo/symlinks python3 ...           # dev: read the sibling checkouts instead of raw GitHub

Sources (all through the Record Book's loader, plus this repo's own data):
  * Lifetime (sleepersheet): every season's table, 2013 on, and the career ranks   * Rumble Central: every game, lineup and starter, 2021 on
  * Head-to-Head / playoff brackets: the playoff games   * Trade Network: trades and PAR   * FAB & Sit/Start: pickups, drops, lineup calls
  * Auction Archive: every pick with price, NFL team and college   * Record Book: current records, leaderboards, the change log
  * the Hub: top plays, Shotguns   * Sleeper + nflverse: each starter's college and the NFL team he played for
Players only exist from 2021 (Rumble Central's weekly archive) and auction picks from 2012; everything else is season totals from 2013.
Every manager who has ever been in the league gets a page, former managers included."""
import argparse, collections, csv, datetime as dt, io, json, math, os, re, statistics, sys, time, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'managers')
CACHE = os.path.join(HUB, 'data', 'cache')
POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']
CODE = {'LAR': 'LA', 'JAC': 'JAX', 'WSH': 'WAS'}
STATS_URL = 'https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_%d.csv'
PLAYERS_URL = 'https://api.sleeper.app/v1/players/nfl'


def slug(n):
    return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')


def mgr_of(h):
    """'Aidan over Alex' / 'Joe — Love' / 'Ben' -> the first manager."""
    return re.split(r'\s+(?:—|over|vs)\s+', str(h or ''))[0].strip()


def http(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'dtf-managers'}), timeout=120).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def jload(path, default=None):
    try:
        return json.load(open(path, encoding='utf-8'))
    except Exception:
        return default


def r1(x, n=1):
    return None if x is None else round(x, n)


def pct(sorted_vals, v):
    """percentile (0-100) of v among sorted_vals (the share of values it is above, ties split)"""
    if not sorted_vals or v is None:
        return None
    lo = sum(1 for x in sorted_vals if x < v); eq = sum(1 for x in sorted_vals if x == v)
    return round(100 * (lo + eq / 2) / len(sorted_vals))


# ------------------------------------------------------------------ player facts: college and the NFL team a player played for each season
def player_facts(seasons, cur):
    """-> (gsis by sleeper id, college by sleeper id, {season: {gsis: team}}, name index) from Sleeper's player database and nflverse's weekly stats.
    The per-season team map of a finished season is kept in data/cache/player_teams.json, so only the current season is downloaded again."""
    try:
        players = json.loads(http(PLAYERS_URL))
    except Exception as e:
        print('players: %s' % e, file=sys.stderr)
        return {}, {}, {}, {}
    gsis = {pid: v.get('gsis_id') for pid, v in players.items() if v.get('gsis_id')}
    college = {pid: v.get('college') for pid, v in players.items() if v.get('college')}
    cache = jload(os.path.join(CACHE, 'player_teams.json'), {}) or {}
    teams = {}
    for y in seasons:
        if str(y) in cache and y != cur and isinstance(cache[str(y)], dict) and 'g' in cache[str(y)]:
            teams[y] = cache[str(y)]; continue
        try:
            by = collections.defaultdict(collections.Counter); byn = collections.defaultdict(collections.Counter)
            for r in csv.DictReader(io.StringIO(http(STATS_URL % y).decode('utf-8'))):
                if r['season_type'] == 'REG' and r['team']:
                    by[r['player_id']][r['team']] += 1
                    byn['%s|%s' % (re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', r['player_display_name'].lower())), r['position'])][r['team']] += 1
            teams[y] = {'g': {g: c.most_common(1)[0][0] for g, c in by.items()}, 'n': {k: c.most_common(1)[0][0] for k, c in byn.items()}}
            cache[str(y)] = teams[y]
        except Exception as e:
            print('nflverse %d: %s' % (y, e), file=sys.stderr)
            if str(y) in cache:
                teams[y] = cache[str(y)]
    try:
        os.makedirs(CACHE, exist_ok=True)
        json.dump(cache, open(os.path.join(CACHE, 'player_teams.json'), 'w'), separators=(',', ':'))
    except Exception:
        pass
    return gsis, college, teams, players


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rb', default=os.environ.get('RB_REPO') or os.path.join(os.path.dirname(HUB), 'Recordbook'), help='the Record Book checkout')
    ap.add_argument('--only', help='build just this manager (testing)')
    ap.add_argument('--no-players', action='store_true', help='skip the Sleeper / nflverse downloads (college and NFL teams)')
    args = ap.parse_args()
    sys.path.insert(0, os.path.join(args.rb, 'engine'))
    from load import load, fetch
    import metrics as M
    import seasons as SE

    raw = load(); d = M.Data(raw); cur = int(raw['current']); L = SE.build(d)
    norm = M.norm
    std = fetch('sleepersheet', 'data/standings.json')
    teamnames = jload(os.path.join(args.rb, 'data', 'cache', 'teams.json'), {}) or {}
    facts = (jload(os.path.join(args.rb, 'data', 'cache', 'facts.json'), {}) or {}).get('weeks', {})
    rb = jload(os.path.join(args.rb, 'data', 'records.json'), {}) or {}
    changelog = []
    try:
        changelog = [json.loads(x) for x in open(os.path.join(args.rb, 'data', 'changelog.jsonl'), encoding='utf-8') if x.strip()]
    except Exception:
        pass
    shots_all = jload(os.path.join(HUB, 'shotguns_all.json'), {}) or {}
    topplays = {}
    for y in range(2021, cur + 1):
        t = jload(os.path.join(HUB, 'data', 'topplays.json' if y == cur and not os.path.exists(os.path.join(HUB, 'data', 'topplays_%d.json' % y)) else 'topplays_%d.json' % y))
        if t:
            topplays[y] = t

    # ---------------------------------------------------------------- who has ever played
    seasons_rows = {}   # season -> [(rank, row)]
    for s in std['seasons']:
        y = int(s['season'])
        if s.get('rows'):
            seasons_rows[y] = {'order': s.get('order'), 'complete': bool(s.get('complete')), 'rows': [dict(r, name=norm(r['name'], y), rank=i + 1) for i, r in enumerate(s['rows'])]}
    names = sorted({r['name'] for v in seasons_rows.values() for r in v['rows']} | {g['m'] for g in d.games})
    active = {r['name'] for r in seasons_rows.get(cur, {'rows': []})['rows']}
    alltime = {norm(r['name']): r for r in std['all_time']['rows']}
    playoffs = [dict(p, winner=norm(p['winner'], p['season']), loser=norm(p['loser'], p['season'])) for p in raw['playoffs']]
    rosters = {int(y): {int(rid): norm(m, int(y)) for rid, m in v.items()} for y, v in raw['rosters'].items()}
    nodes_stand = (raw.get('nodes') or {}).get('standings') or {}
    fab = raw.get('fab') or {}
    fab_team = {(s['s'], norm(t['m'], s['s'])): t for s in fab.get('seasons', []) for t in s.get('teams', [])}

    # ---------------------------------------------------------------- starters, 2021 on
    starts = collections.defaultdict(lambda: collections.defaultdict(lambda: {'n': 0, 'pts': 0.0, 'by': collections.Counter(), 'byp': collections.defaultdict(float), 'name': '', 'pos': '', 'pid': '', 'g': []}))
    for y, epa in sorted(raw['epa'].items()):
        nm = epa.get('names') or {}
        for wk, ros in (epa.get('lineups') or {}).items():
            for rid, st in ros.items():
                m = rosters.get(int(y), {}).get(int(rid))
                if not m or int(wk) > 17:
                    continue
                for pid, pts in st:
                    if str(pid).isdigit():
                        pname, pos = (nm.get(pid) or ['?', '?'])[:2]; key = pid
                    else:
                        pos, key = 'DEF', CODE.get(pid, pid); pname = (nm.get(pid) or [pid])[0]
                    if pos not in POS:
                        continue
                    t = starts[m][(pos, key)]
                    t['n'] += 1; t['pts'] += pts; t['by'][int(y)] += 1; t['byp'][int(y)] += pts; t['g'].append((pts, int(y), int(wk))); t['name'] = pname; t['pos'] = pos; t['pid'] = key

    # NFL team results by season/week (nflverse games.csv), kept in the cache so a finished season is not fetched again
    nres = jload(os.path.join(CACHE, 'nfl_results.json'), {}) or {}
    try:
        need = {str(y) for y in raw['epa'].keys()}
        if not need <= set(nres) or str(cur) in need:
            fresh = {}
            for r in csv.DictReader(io.StringIO(http('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv').decode('utf-8'))):
                if r['game_type'] != 'REG' or not r['home_score'] or not r['away_score'] or r['season'] not in need:
                    continue
                hs, as_ = float(r['home_score']), float(r['away_score'])
                for tm, a, b in ((r['home_team'], hs, as_), (r['away_team'], as_, hs)):
                    fresh.setdefault(r['season'], {}).setdefault(CODE.get(tm, tm), {})[r['week']] = 'W' if a > b else 'L' if a < b else 'T'
            nres.update(fresh); json.dump(nres, open(os.path.join(CACHE, 'nfl_results.json'), 'w'), separators=(',', ':'))
    except Exception as e:
        print('nfl results: %s' % e, file=sys.stderr)

    # 2010-2012 are playoff-only seasons in Lifetime (no regular season, so no season rows); their finals still count toward titles and runner-up finishes
    early = {}
    try:
        eg = json.loads(http('https://raw.githubusercontent.com/namkurd/sleepersheet/main/data/playoffs_early.json').decode('utf-8')).get('games', [])
        json.dump(eg, open(os.path.join(CACHE, 'playoffs_early.json'), 'w'), separators=(',', ':'))
    except Exception as e:
        print('playoffs_early: %s' % e, file=sys.stderr); eg = jload(os.path.join(CACHE, 'playoffs_early.json'), []) or []
    for y in sorted({g['season'] for g in eg}):
        last = max(g['week'] for g in eg if g['season'] == y)
        for g in eg:
            if g['season'] == y and g['week'] == last:
                early.setdefault(g['winner'], {'titles': [], 'runnerUps': []})['titles'].append(y)
                early.setdefault(g['loser'], {'titles': [], 'runnerUps': []})['runnerUps'].append(y)

    gsis, college, pteams, pdb = ({}, {}, {}, {}) if args.no_players else player_facts(sorted(raw['epa'].keys()), cur)
    byname_college = collections.defaultdict(str)
    for r in raw.get('picks') or []:
        if r.get('college') and r.get('player'):
            byname_college[re.sub(r'[^a-z]', '', r['player'].lower())] = r['college']

    def team_of(pos, key, y, name=''):
        if pos == 'DEF':
            return CODE.get(key, key)
        t = pteams.get(y) or {}
        g = gsis.get(key)
        return (t.get('g') or {}).get(g) if g and (t.get('g') or {}).get(g) else (t.get('n') or {}).get('%s|%s' % (re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', name.lower())), pos))

    def college_of(pos, key, name):
        if pos == 'DEF':
            return None
        return college.get(key) or byname_college.get(re.sub(r'[^a-z]', '', name.lower())) or None

    # ---------------------------------------------------------------- league-wide numbers for the style bars
    games_by = collections.defaultdict(list)
    for g in d.games:
        games_by[g['m']].append(g)
    style_vals = collections.defaultdict(dict)   # metric -> manager -> value
    picks = [dict(p, season=int(p['season']), price=float(p['price'] or 0), pts=float(p['pts'] or 0), pos_rank=int(p['pos_rank'] or 0) if p.get('pos_rank') else 0,
                  pos_n=int(p['pos_n'] or 0) if p.get('pos_n') else 0, games=int(p['games'] or 0) if p.get('games') else 0, manager=norm(p['manager'], int(p['season']))) for p in (raw.get('picks') or [])]
    picks_by = collections.defaultdict(list)
    for p in picks:
        picks_by[p['manager']].append(p)

    def style_numbers(m):
        out = {}
        gs = [g for g in games_by.get(m, [])]
        pts = [g['pts'] for g in gs]
        if len(pts) >= 10:
            wk_avg = {}
            for gg in d.games:
                wk_avg.setdefault((gg['season'], gg['week']), []).append(gg['pts'])
            rel = [g['pts'] / (sum(wk_avg[(g['season'], g['week'])]) / len(wk_avg[(g['season'], g['week'])])) for g in gs]
            out['consistency'] = statistics.pstdev(rel)   # lower = steadier
            out['boom'] = sum(1 for x in rel if x >= 1.2) / len(rel)
            out['bust'] = sum(1 for x in rel if x <= .8) / len(rel)
            out['avg_rel'] = sum(rel) / len(rel)
        tot = sum(v['pts'] for (p, k), v in starts.get(m, {}).items())
        if tot:
            for pos in POS:
                out['share_' + pos] = sum(v['pts'] for (p, k), v in starts[m].items() if p == pos) / tot
        pk = picks_by.get(m) or []
        if len(pk) >= 20:
            bys = collections.defaultdict(list)
            for p in pk:
                bys[p['season']].append(p['price'])
            tops = [sum(sorted(v, reverse=True)[:3]) / max(1, sum(v)) for v in bys.values() if sum(v) > 0]
            out['top3_share'] = sum(tops) / len(tops) if tops else None
            out['pts_per_dollar'] = sum(p['pts'] for p in pk) / max(1, sum(p['price'] for p in pk))
        fs = [s for s in (fab.get('summary') or {}).items()]
        ad = [(v.get(m) or {}) for _, v in fs]
        ad = [x for x in ad if x.get('all')]
        if ad:
            out['adds_pg'] = sum(x['all']['adds'] for x in ad) / len(ad)
            out['fab_par'] = sum(x['all']['par'] for x in ad) / len(ad)
            lm = [x['lineup']['lostWk'] for x in ad if x.get('lineup')]
            if lm:
                out['lineup_lost'] = sum(lm) / len(lm)
        tr = [t for t in (raw.get('nodes') or {}).get('trades', []) if m in (t['a'], t['b'])]
        if tr:
            nseas = len({t['s'] for t in tr}) or 1
            out['trades_pg'] = len(tr) / max(1, len([s for s in seasons_rows if s >= 2021 and any(r['name'] == m for r in seasons_rows[s]['rows'])]))
            par = [(t['lga'] if t['a'] == m else t['lgb']) for t in tr if t.get('lga') is not None]
            if par:
                out['trade_par'] = sum(par)
        return out

    for m in names:
        for k, v in style_numbers(m).items():
            if v is not None:
                style_vals[k][m] = v
    # Thursday / Monday points share and bench points, from the Record Book's per-week facts
    thumon = collections.defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    g_by_key = {(g['season'], g['week'], g['rid']): g for g in d.games}
    for k, w in facts.items():
        y, wk = map(int, k.split('-'))
        for rid, t in (w.get('teams') or {}).items():
            g = g_by_key.get((y, wk, int(rid)))
            if not g:
                continue
            a = thumon[g['m']]
            a[0] += t.get('thu') or 0; a[1] += t.get('mon') or 0; a[2] += g['pts']; a[3] += t.get('bench') or 0
    for m, a in thumon.items():
        if a[2] > 500:
            style_vals['thursday'][m] = a[0] / a[2]; style_vals['monday'][m] = a[1] / a[2]; style_vals['bench'][m] = a[3] / a[2]

    league_pctiles = {k: sorted(v.values()) for k, v in style_vals.items()}

    # ---------------------------------------------------------------- a manager
    SHORT = {}
    for rec in rb.get('records', []):
        SHORT[rec['id']] = rec.get('short') or rec['name']
    rec_by_mgr = collections.defaultdict(list)
    lb_count = collections.Counter()
    for rec in rb.get('records', []):
        for h in rec.get('holders') or []:
            rec_by_mgr[mgr_of(h)].append(rec)
        for t in rec.get('ties') or []:
            rec_by_mgr[mgr_of(t.get('holder'))].append(rec)
        for e in rec.get('leaderboard') or []:
            lb_count[mgr_of(e.get('holder'))] += 1
    broken = collections.defaultdict(list)
    for e in changelog:
        if e.get('cause') == 'auto:break':
            broken[mgr_of((e.get('new') or {}).get('holder'))].append(e)

    shot_by = collections.defaultdict(list)
    for y, sv in (shots_all.get('seasons') or {}).items():
        for rid, lst in (sv.get('rosters') or {}).items():
            m = rosters.get(int(y), {}).get(int(rid))
            for s in lst:
                if m:
                    shot_by[m].append(dict(s, season=int(y)))

    def replay(g):
        return 'https://namkurd.github.io/SleeperLiveRumbles/rumbles.html?wp=%d.%d.%d&season=%d' % (g['week'], g['rid'], g['opp_rid'], g['season']) if g.get('opp_rid') else None

    def gview(g, facts_t=None):
        return {'s': g['season'], 'w': g['week'], 'opp': g['opp'], 'pts': r1(g['pts'], 2), 'oppPts': r1(g['opp_pts'], 2), 'win': bool(g['win']), 'rumbles': g.get('rumbles'),
                'out': g.get('outscored'), 'n': g.get('n'), 'reg': bool(g.get('reg')), 'replay': replay(g)}

    out_index = []
    os.makedirs(OUT, exist_ok=True)
    for m in names:
        if args.only and slug(m) != slug(args.only):
            continue
        res = {'name': m, 'id': slug(m), 'active': m in active, 'generated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}
        # ---- seasons
        seas = []
        for y in sorted(seasons_rows, reverse=True):
            row = next((r for r in seasons_rows[y]['rows'] if r['name'] == m), None)
            if not row:
                continue
            fl = L.get(y, {}).get(m, set()) if y in L else set()
            ft = fab_team.get((y, m)) or {}
            fin = ft.get('finish')
            if y == cur and not seasons_rows[y]['complete']:
                label = 'In progress'
            elif 'champ' in fl:
                label = 'Champion'
            elif 'runner' in fl:
                label = 'Runner-up'
            elif (nodes_stand.get(str(y), {}).get(m) or {}).get('p') == 't' or fin == '3rd place':
                label = 'Third place'
            elif 'sacko' in fl or fin == 'Sacko':
                label = 'Sacko'
            elif 'playoff' in fl or ft.get('inPO'):
                label = 'Made playoffs'
            else:
                label = 'Missed playoffs'
            g_ = row['w'] + row['l']
            seas.append({'s': y, 'team': (teamnames.get(str(y)) or {}).get(m) or '', 'w': row['w'], 'l': row['l'], 'pf': r1(row['pf'], 1), 'pa': r1(row['pa'], 1), 'rank': row['rank'], 'of': len(seasons_rows[y]['rows']),
                         'fieldPct': round(row['fw'] / max(1, row['fw'] + row['fl']), 3), 'rumbles': row.get('rumbles'), 'rumblePct': r1((row.get('rumble_pct') or 0) * 100, 1) if row.get('rumble_pct') is not None else None,
                         'luck': r1((row.get('luck') or 0) * 100, 1) if row.get('luck') is not None else None, 'seed': ft.get('seed'), 'result': label, 'sacko': 'sacko' in fl or fin == 'Sacko',
                         'seed1': 'seed1' in fl, 'topPf': 'top_pf' in fl, 'bottomPf': 'bottom_pf' in fl, 'gp': g_})
        res['seasons'] = seas
        done = [s for s in seas if s['result'] != 'In progress']
        res['years'] = [min(s['s'] for s in seas), max(s['s'] for s in seas)] if seas else None
        # ---- career
        at = alltime.get(m) or {}
        tw = sum(s['w'] for s in seas); tl = sum(s['l'] for s in seas)
        res['career'] = {'w': tw, 'l': tl, 'pf': r1(sum(s['pf'] for s in seas), 1), 'pa': r1(sum(s['pa'] for s in seas), 1), 'seasons': len(seas),
                         'titles': sorted([s['s'] for s in seas if s['result'] == 'Champion'] + (early.get(m) or {}).get('titles', []), reverse=True), 'runnerUps': sorted([s['s'] for s in seas if s['result'] == 'Runner-up'] + (early.get(m) or {}).get('runnerUps', []), reverse=True),
                         'thirds': [s['s'] for s in seas if s['result'] == 'Third place'], 'playoffs': sum(1 for s in done if s['result'] in ('Champion', 'Runner-up', 'Third place', 'Made playoffs', 'Sacko') and s['result'] != 'Sacko'),
                         'sackos': [s['s'] for s in seas if s['sacko']], 'seed1': [s['s'] for s in seas if s['seed1']], 'topPf': [s['s'] for s in seas if s['topPf']],
                         'ranks': {k: at.get(k) for k in ('rumble_rank', 'pf_rank', 'pa_rank', 'h2h_w_rank', 'field_pct_rank')}, 'rumbles': at.get('rumbles'), 'rumblePct': r1((at.get('rumble_pct') or 0) * 100, 1) if at.get('rumble_pct') is not None else None,
                         'h2hPct': r1((at.get('h2h_pct') or 0) * 100, 1) if at.get('h2h_pct') is not None else None, 'fieldPct': r1((at.get('field_pct') or 0) * 100, 1) if at.get('field_pct') is not None else None,
                         'luck': r1((at.get('luck') or 0) * 100, 1) if at.get('luck') is not None else None, 'ownersRanked': len(alltime)}
        bestseas = max(done or seas, key=lambda s: (s['fieldPct'], s['pf'] or 0), default=None) if seas else None
        res['bestSeason'] = bestseas['s'] if bestseas else None
        # ---- games (2021 on)
        gs = games_by.get(m, [])
        gs.sort(key=lambda g: (g['season'], g['week']))
        if gs:
            lg = lambda lst, key, rev, n=5: [gview(g) for g in sorted(lst, key=key, reverse=rev)[:n]]
            wins = [g for g in gs if g['win']]; losses = [g for g in gs if not g['win']]
            ft = lambda g: (facts.get('%d-%d' % (g['season'], g['week'])) or {}).get('teams', {}).get(str(g['rid'])) or {}
            comeb = sorted([g for g in wins if (ft(g).get('lead_min') or 0) < 0], key=lambda g: ft(g)['lead_min'])[:3]
            blown = sorted([g for g in losses if (ft(g).get('lead_max') or 0) > 0], key=lambda g: -ft(g)['lead_max'])[:3]
            # streaks across games, in order
            best_w = best_l = cur_w = cur_l = 0; w_end = l_end = None
            for g in gs:
                if not g.get('reg'):
                    continue
                if g['win']:
                    cur_w += 1; cur_l = 0
                    if cur_w > best_w:
                        best_w, w_end = cur_w, (g['season'], g['week'])
                else:
                    cur_l += 1; cur_w = 0
                    if cur_l > best_l:
                        best_l, l_end = cur_l, (g['season'], g['week'])
            reg = [g for g in gs if g.get('reg')]; po = [g for g in gs if not g.get('reg')]
            res['games'] = {
                'n': len(gs), 'avg': r1(sum(g['pts'] for g in gs) / len(gs), 2), 'high': lg(gs, lambda g: g['pts'], True, 6), 'low': lg(gs, lambda g: g['pts'], False, 4),
                'bigWins': lg(wins, lambda g: g['pts'] - g['opp_pts'], True), 'worstLosses': lg(losses, lambda g: g['pts'] - g['opp_pts'], False),
                'unlucky': lg(losses, lambda g: g['pts'], True, 4), 'lucky': lg(wins, lambda g: g['pts'], False, 4),
                'closest': lg(gs, lambda g: abs(g['pts'] - g['opp_pts']), False, 5),
                'comebacks': [dict(gview(g), deficit=r1(-ft(g)['lead_min'], 1)) for g in comeb], 'blown': [dict(gview(g), lead=r1(ft(g)['lead_max'], 1)) for g in blown],
                'winStreak': {'n': best_w, 'end': w_end}, 'loseStreak': {'n': best_l, 'end': l_end},
                'regAvg': r1(sum(g['pts'] for g in reg) / len(reg), 2) if reg else None, 'poAvg': r1(sum(g['pts'] for g in po) / len(po), 2) if po else None,
                'zeros': None,
            }
        # ---- rivalries
        riv = []
        for opp in sorted({g['opp'] for g in gs if g['opp']} | {p['winner'] if p['loser'] == m else p['loser'] for p in playoffs if m in (p['winner'], p['loser'])}):
            if opp == m:
                continue
            og = [g for g in gs if g['opp'] == opp and g.get('reg')]
            pg = [p for p in playoffs if {p['winner'], p['loser']} == {m, opp}]
            w = sum(1 for g in og if g['win']); l = len(og) - w
            pw = sum(1 for p in pg if p['winner'] == m); pl = len(pg) - pw
            if not og and not pg:
                continue
            seq = ''.join('W' if g['win'] else 'L' for g in sorted(og, key=lambda g: (g['season'], g['week']))[-5:])
            streak = 0
            for g in reversed(sorted(og, key=lambda g: (g['season'], g['week']))):
                if streak == 0:
                    streak = 1 if g['win'] else -1
                elif (streak > 0) == bool(g['win']):
                    streak += 1 if streak > 0 else -1
                else:
                    break
            riv.append({'opp': opp, 'g': len(og), 'w': w, 'l': l, 'pf': r1(sum(g['pts'] for g in og) / len(og), 1) if og else None, 'pa': r1(sum(g['opp_pts'] for g in og) / len(og), 1) if og else None, 'last5': seq, 'streak': streak,
                        'po': {'w': pw, 'l': pl, 'games': [{'s': p['season'], 'w': p['week'], 'win': p['winner'] == m, 'pts': p['winner_score'] if p['winner'] == m else p['loser_score'], 'oppPts': p['loser_score'] if p['winner'] == m else p['winner_score']} for p in sorted(pg, key=lambda p: (p['season'], p['week']))]} if pg else None,
                        'bigWin': (lambda x: gview(x) if x else None)(max((g for g in og if g['win']), key=lambda g: g['pts'] - g['opp_pts'], default=None)),
                        'bigLoss': (lambda x: gview(x) if x else None)(min((g for g in og if not g['win']), key=lambda g: g['pts'] - g['opp_pts'], default=None))})
        riv.sort(key=lambda r: (-r['g'], r['opp']))
        rated = [r for r in riv if r['g'] >= 6]
        pick = lambda lst, key: (min(lst, key=key)['opp'] if lst else None)
        res['rivals'] = {'list': riv, 'nemesis': pick(rated, lambda r: (r['w'] / r['g'], -r['g'])), 'victim': pick(rated, lambda r: (-r['w'] / r['g'], -r['g'])),
                         'closest': pick([r for r in riv if r['g'] >= 8], lambda r: (abs(r['w'] - r['l']), -r['g'])), 'mostPlayed': riv[0]['opp'] if riv else None,
                         'since': 2021}
        # ---- playoffs
        pgs = [p for p in playoffs if m in (p['winner'], p['loser'])]
        byseason = collections.defaultdict(list)
        for p in pgs:
            byseason[p['season']].append(p)
        pw = sum(1 for p in pgs if p['winner'] == m)
        paths = []
        for y in sorted(byseason):
            weeks = sorted({q['week'] for q in playoffs if q['season'] == y})
            fl = L.get(y, {}).get(m, set()) if y in L else set()
            games = []
            for p in sorted(byseason[y], key=lambda p: p['week']):
                rnd = 'Final' if p['week'] == weeks[-1] and len(weeks) > 1 else 'Semifinal' if len(weeks) > 1 and p['week'] == weeks[0] else 'Playoff'
                if p['week'] == weeks[-1] and 'champ' not in fl and 'runner' not in fl and len(weeks) > 1:
                    rnd = 'Third-place game'
                won = p['winner'] == m
                games.append({'round': rnd, 'w': p['week'], 'win': won, 'opp': p['loser'] if won else p['winner'], 'pts': p['winner_score'] if won else p['loser_score'], 'oppPts': p['loser_score'] if won else p['winner_score']})
            paths.append({'s': y, 'games': games})
        heart = sorted([g for pa in paths for g in [dict(x, s=pa['s']) for x in pa['games'] if not x['win'] and x['pts'] is not None and x['oppPts'] is not None]], key=lambda g: g['oppPts'] - g['pts'])[:3]
        res['playoffs'] = {'apps': res['career']['playoffs'], 'w': pw, 'l': len(pgs) - pw, 'titles': res['career']['titles'], 'finals': sorted(res['career']['titles'] + res['career']['runnerUps']), 'paths': paths, 'heartbreaks': heart,
                           'avgPts': r1(statistics.mean([p['winner_score'] if p['winner'] == m else p['loser_score'] for p in pgs if (p['winner_score'] if p['winner'] == m else p['loser_score'])]), 1) if any((p['winner_score'] if p['winner'] == m else p['loser_score']) for p in pgs) else None,
                           'seasonsPlayed': len(done), 'missed': len(done) - res['career']['playoffs']}
        # ---- players, 2021 on
        sm = starts.get(m, {})
        plist = []
        for (pos, key), v in sm.items():
            ys = sorted(v['by'])
            plist.append({'name': v['name'], 'pos': pos, 'id': key, 'n': v['n'], 'pts': r1(v['pts'], 1), 'seasons': len(ys), 'from': ys[0], 'to': ys[-1], 'ppg': r1(v['pts'] / v['n'], 1),
                          'team': team_of(pos, key, ys[-1], v['name']), 'college': college_of(pos, key, v['name'])})
        if plist:
            def pl_view(p):
                return {k: p[k] for k in ('id', 'name', 'pos', 'n', 'pts', 'seasons', 'from', 'to', 'ppg', 'team', 'college')}
            per_pos = {pos: [pl_view(p) for p in sorted([x for x in plist if x['pos'] == pos], key=lambda x: (-x['n'], -x['pts']))[:5]] for pos in POS}
            gm_by = {(g['season'], g['week']): g for g in games_by.get(m, [])}
            top_games = {}
            for pos in POS:
                allg = [(pt, y, wk, v['name'], key) for (ps, key), v in sm.items() if ps == pos for (pt, y, wk) in v['g']]
                allg.sort(key=lambda x: -x[0])
                top_games[pos] = [{'id': key, 'name': nme, 'pts': r1(pt, 1), 's': y, 'w': wk, 'opp': (gm_by.get((y, wk)) or {}).get('opp'), 'win': (gm_by.get((y, wk)) or {}).get('win'), 'team': team_of(pos, key, y, nme), 'replay': replay(gm_by[(y, wk)]) if (y, wk) in gm_by else None} for pt, y, wk, nme, key in allg[:5]]
            bests = []
            for (pos, key), v in sm.items():
                for y, pts in v['byp'].items():
                    bests.append({'name': v['name'], 'pos': pos, 's': y, 'pts': r1(pts, 1), 'n': v['by'][y], 'team': team_of(pos, key, y, v['name'])})
            bests.sort(key=lambda x: -x['pts'])
            # his best team: the players who scored the most as his starters in his best season, and an all-time lineup by position
            bs = res['bestSeason']
            roster = []
            if bs and bs >= 2021:
                for (pos, key), v in sm.items():
                    if v['by'].get(bs):
                        roster.append({'name': v['name'], 'pos': pos, 'n': v['by'][bs], 'pts': r1(v['byp'][bs], 1), 'team': team_of(pos, key, bs, v['name'])})
                roster.sort(key=lambda x: -x['pts'])
            take = {'QB': 1, 'RB': 2, 'WR': 3, 'TE': 1, 'K': 1, 'DEF': 1}
            lineup = []
            for pos, k in take.items():
                for p in sorted([x for x in plist if x['pos'] == pos], key=lambda x: -x['pts'])[:k]:
                    lineup.append(pl_view(p))
            res['players'] = {'topPoints': [pl_view(p) for p in sorted(plist, key=lambda x: (-x['pts']))[:10]], 'mostStarted': per_pos, 'topGames': top_games, 'bestSeasons': bests[:6], 'bestRoster': roster[:14], 'allTime': lineup,
                              'distinct': len(plist), 'starts': sum(p['n'] for p in plist)}
            # NFL teams and colleges
            nfl = collections.defaultdict(lambda: {'n': 0, 'pts': 0.0, 'W': 0, 'L': 0, 'T': 0}); allrec = {'W': 0, 'L': 0, 'T': 0}; col = collections.defaultdict(lambda: {'n': 0, 'pts': 0.0, 'players': collections.Counter()})
            for (pos, key), v in sm.items():
                for y in v['by']:
                    t = team_of(pos, key, y, v['name'])
                    if t:
                        nfl[t]['n'] += v['by'][y]; nfl[t]['pts'] += v['byp'][y]
                        for (_pt, gy, gw) in v['g']:   # his NFL team's result in each week he started the player (none on a bye)
                            if gy == y:
                                rs = ((nres.get(str(y)) or {}).get(CODE.get(t, t)) or {}).get(str(gw))
                                if rs:
                                    nfl[t][rs] += 1; allrec[rs] += 1
                c = college_of(pos, key, v['name'])
                if c:
                    col[c]['n'] += v['n']; col[c]['pts'] += v['pts']; col[c]['players'][v['name']] += v['n']
            covered = sum(x['n'] for x in nfl.values()); tot = sum(v['n'] for v in sm.values())
            res['nfl'] = {'teams': [{'team': t, 'n': x['n'], 'pts': r1(x['pts'], 1), 'w': x['W'], 'l': x['L'], 't': x['T']} for t, x in sorted(nfl.items(), key=lambda kv: -kv[1]['n'])[:10]], 'rec': [allrec['W'], allrec['L'], allrec['T']], 'coverage': round(covered / tot, 2) if tot else 0}
            ctot = sum(x['n'] for x in col.values())
            res['college'] = {'schools': [{'school': c, 'n': x['n'], 'pts': r1(x['pts'], 1), 'players': [p for p, _ in x['players'].most_common(3)]} for c, x in sorted(col.items(), key=lambda kv: -kv[1]['n'])[:10]],
                              'coverage': round(ctot / sum(v['n'] for (pos, key), v in sm.items() if pos != 'DEF'), 2) if any(pos != 'DEF' for (pos, key) in sm) else 0}
        # ---- FAB, trades, draft
        adds = [a for a in fab.get('adds', []) if norm(a['m'], a['s']) == m]
        drops = [a for a in fab.get('drops', []) if norm(a['m'], a['s']) == m]
        pick_ = lambda a: {'s': a['s'], 'w': a['w'], 'name': a['pl'], 'pos': a['pos'], 'par': r1(a.get('par'), 1), 'bid': a.get('b'), 'type': 'FAB' if a.get('ty') == 'W' else 'free agent'}
        res['moves'] = {
            'bestPickups': [pick_(a) for a in sorted(adds, key=lambda a: -(a.get('par') or 0))[:5]],
            'regrets': [{'s': a['s'], 'w': a['w'], 'name': a['pl'], 'pos': a['pos'], 'par': r1(a.get('sbp'), 1)} for a in sorted(drops, key=lambda a: -(a.get('sbp') or 0))[:4] if (a.get('sbp') or 0) > 0],
            'adds': len(adds), 'fabSpent': sum(a.get('b') or 0 for a in adds if a.get('ty') == 'W')}
        tr = []
        for t in (raw.get('nodes') or {}).get('trades', []):
            if m not in (t['a'], t['b']):
                continue
            mine_a = t['a'] == m
            par = t.get('lga') if mine_a else t.get('lgb')
            got = t.get('bg') if mine_a else t.get('ag'); gave = t.get('ag') if mine_a else t.get('bg')
            short = lambda lst: [re.sub(r'^(QB|RB|WR|TE|K|DEF)\s+', '', x['n']).split(' - ')[0] for x in (lst or [])]
            tr.append({'s': t['s'], 'w': t['w'], 'with': norm(t['b'] if mine_a else t['a'], t['s']), 'got': short(got), 'gave': short(gave), 'par': r1(par, 1), 'net': r1((t.get('lgNet') if mine_a else -t.get('lgNet')) if t.get('lgNet') is not None else None, 1)})
        scored = [t for t in tr if t['par'] is not None]
        res['trades'] = {'n': len(tr), 'par': r1(sum(t['par'] for t in scored), 1) if scored else None, 'best': sorted(scored, key=lambda t: -t['par'])[:3], 'worst': sorted(scored, key=lambda t: t['par'])[:3],
                         'partners': collections.Counter(t['with'] for t in tr).most_common(3)}
        pk = picks_by.get(m) or []
        if pk:
            bysp = collections.defaultdict(float)
            for p in pk:
                bysp[p['position']] += p['price']
            steals = sorted([p for p in pk if p['pos_rank'] and p['pos_rank'] <= 3], key=lambda p: (p['price'], -p['pts']))[:3]
            busts = sorted([p for p in pk if p['games'] >= 8 and p['pos_n'] and p['pos_rank'] > p['pos_n'] / 2], key=lambda p: -p['price'])[:3]
            pv = lambda p: {'s': p['season'], 'name': p['player'], 'pos': p['position'], 'price': p['price'], 'pts': r1(p['pts'], 1), 'rank': p['pos_rank'], 'team': p.get('team'), 'college': p.get('college') or None}
            res['draft'] = {'picks': len(pk), 'seasons': len({p['season'] for p in pk}), 'spent': sum(p['price'] for p in pk), 'priciest': [pv(p) for p in sorted(pk, key=lambda p: -p['price'])[:3]], 'steals': [pv(p) for p in steals], 'busts': [pv(p) for p in busts],
                            'byPos': {k: round(v) for k, v in sorted(bysp.items(), key=lambda kv: -kv[1])}, 'top3Share': r1((style_vals['top3_share'].get(m) or 0) * 100, 0) if style_vals['top3_share'].get(m) else None}
            # drafted NFL teams and colleges (2012 on)
            dt_, dc = collections.Counter(), collections.Counter()
            for p in pk:
                if p.get('team'):
                    dt_[p['team']] += 1
                if p.get('college'):
                    dc[p['college']] += 1
            res['draft']['teams'] = dt_.most_common(5); res['draft']['colleges'] = dc.most_common(5)
        # ---- style bars (a percentile among every manager with enough data)
        def bar(key, label, lo, hi, fmt, better=None):
            v = style_vals.get(key, {}).get(m)
            if v is None:
                return None
            vals = league_pctiles.get(key) or []
            return {'k': key, 'label': label, 'v': round(v, 4), 'fmt': fmt, 'pct': pct(vals, v), 'avg': round(sum(vals) / len(vals), 4), 'lo': lo, 'hi': hi, 'n': len(vals)}
        style = [bar('consistency', 'Week-to-week swing', 'Steady', 'Volatile', 'pct1'), bar('boom', 'Boom weeks (20%+ above the week\'s average)', 'Rare', 'Common', 'pct1'),
                 bar('bust', 'Bust weeks (20%+ below)', 'Rare', 'Common', 'pct1'), bar('avg_rel', 'Scoring vs the week\'s average', 'Below', 'Above', 'x'),
                 bar('top3_share', 'Draft: budget on the 3 priciest players', 'Balanced', 'Stars & scrubs', 'pct1'), bar('pts_per_dollar', 'Draft: points per auction dollar', 'Pricey', 'Value', 'num'),
                 bar('adds_pg', 'Waiver adds per season', 'Few', 'Many', 'num'), bar('fab_par', 'PAR from pickups per season', 'Low', 'High', 'num'),
                 bar('trades_pg', 'Trades per season', 'Few', 'Many', 'num'), bar('trade_par', 'Trade PAR (career)', 'Lost', 'Gained', 'num'),
                 bar('lineup_lost', 'Points lost to lineup misses per week', 'Few', 'Many', 'num'), bar('bench', 'Bench points left per point scored', 'Little', 'A lot', 'pct1'),
                 bar('thursday', 'Share of points on Thursday', 'Low', 'High', 'pct1'), bar('monday', 'Share of points on Monday', 'Low', 'High', 'pct1')]
        res['style'] = {'bars': [b for b in style if b], 'positionShare': {pos: r1((style_vals.get('share_' + pos, {}).get(m) or 0) * 100, 1) for pos in POS} if style_vals.get('share_QB', {}).get(m) is not None else None,
                        'positionLeague': {pos: r1(100 * sum(style_vals.get('share_' + pos, {}).values()) / max(1, len(style_vals.get('share_' + pos, {}))), 1) for pos in POS}}
        # ---- top plays
        tp = []
        rounds = {(pth['s'], gm['w']): gm['round'] for pth in (res.get('playoffs') or {}).get('paths', []) for gm in pth['games']}
        mine = {(g['season'], g['week']): g for g in games_by.get(m, [])}

        def rec_before(who, y, wk):   # a manager's regular-season record going into that week
            gs = [g for g in games_by.get(who, []) if g['season'] == y and g.get('reg') and g['week'] < wk]
            return [sum(1 for g in gs if g['win']), sum(1 for g in gs if not g['win'])]
        for y, t in topplays.items():
            for wk, plays in (t.get('weeks') or {}).items():
                for p in plays:
                    pby = norm(p.get('by') or '', y)
                    pby = rosters.get(y, {}).get(int(pby[7:])) if pby.startswith('Roster ') and pby[7:].isdigit() else pby   # older files hold raw Sleeper names
                    if pby != m or not p.get('clip') or p.get('help') is False:
                        continue
                    wk = int(wk); g = mine.get((y, wk))
                    if not g:
                        continue
                    ptsn = p.get('tot') if p.get('tot') is not None else (p.get('pts') or 0)
                    margin = abs(g['pts'] - g['opp_pts'])
                    reg = bool(g.get('reg')); rnd = None if reg else rounds.get((y, wk), 'Playoffs')
                    # one score from four things: how big the game was (playoff round, how close), the play's win-probability swing, its points, and whether it won the game
                    grav = (0.15 if reg else {'Final': 1.0, 'Semifinal': 0.8}.get(rnd, 0.6)) + 0.35 * (1 - min(margin, 50) / 50)
                    decisive = (min(1.0, ptsn / margin) if margin else 1.0) if g['win'] else 0.0
                    score = 0.30 * min(1.0, grav) + 0.25 * (p.get('swing') or 0) + 0.20 * min(1.0, max(0, ptsn) / 20) + 0.15 * decisive + 0.10 * (1 if g['win'] else 0)
                    opp = g['opp']
                    tp.append({'s': y, 'w': wk, 'who': p.get('who'), 'label': p.get('label'), 'swing': p.get('swing'), 'pts': r1(ptsn, 1), 'opp': opp, 'from': p.get('from'), 'to': p.get('to'),
                               'clip': p['clip']['id'], 'cs': p['clip'].get('s'), 'ce': p['clip'].get('e'), 'alt': p.get('alt'), 'team': (p.get('sit') or {}).get('team'), 'vs': (p.get('sit') or {}).get('opp'),
                               'q': (p.get('sit') or {}).get('q'), 'clock': (p.get('sit') or {}).get('clock'), 'reg': reg, 'round': rnd, 'win': bool(g['win']), 'score': [r1(g['pts'], 1), r1(g['opp_pts'], 1)],
                               'rec': rec_before(m, y, wk), 'orec': rec_before(opp, y, wk), 'decisive': r1(decisive, 2), 'replay': replay(g), 'rank': round(score, 3)})
        tp.sort(key=lambda p: -p['rank'])
        res['plays'] = {'n': len(tp), 'top': tp[:12]}
        # ---- records and awards
        held = []
        for rec in rec_by_mgr.get(m, []):
            held.append({'name': SHORT.get(rec['id'], rec['name']), 'id': rec['id'], 'value': rec.get('value'), 'when': rec.get('when'), 'cat': rec.get('category')})
        res['records'] = {'held': held[:40], 'heldN': len(held), 'leaderboards': lb_count.get(m, 0), 'broken': [{'name': e.get('name'), 'value': (e.get('new') or {}).get('value'), 'ts': (e.get('ts') or '')[:10]} for e in sorted(broken.get(m, []), key=lambda e: e['ts'], reverse=True)[:8]],
                          'brokenN': len(broken.get(m, []))}
        sh = shot_by.get(m, [])
        res['awards'] = {'titles': res['career']['titles'], 'runnerUps': res['career']['runnerUps'], 'thirds': res['career']['thirds'], 'sackos': res['career']['sackos'], 'seed1': res['career']['seed1'], 'topPf': res['career']['topPf'],
                         'shotguns': {'earned': len(sh), 'served': sum(1 for s in sh if s.get('done')), 'owed': [{'s': s['season'], 'w': s['week'], 'name': s.get('full') or s.get('player')} for s in sh if not s.get('done') and s['season'] == cur][:6], 'list': sorted([{'s': s['season'], 'w': s['week'], 'name': s.get('full') or s.get('player'), 'pos': s.get('pos'), 'done': bool(s.get('done'))} for s in sh], key=lambda x: (-x['s'], -x['w']))}}
        json.dump(res, open(os.path.join(OUT, res['id'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=lambda o: list(o) if isinstance(o, set) else str(o))
        last = seas[0] if seas else {}
        out_index.append({'id': res['id'], 'name': m, 'active': res['active'], 'years': res['years'], 'titles': len(res['career']['titles']), 'finals': len(res['career']['titles']) + len(res['career']['runnerUps']),
                          'playoffs': res['career']['playoffs'], 'seasons': len(seas), 'w': tw, 'l': tl, 'team': last.get('team') or '', 'lastResult': last.get('result')})
    if not args.only:
        json.dump({'schema': 1, 'generated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'season': cur, 'managers': sorted(out_index, key=lambda x: (not x['active'], -x['titles'], x['name']))},
                  open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('managers: %d built' % len(out_index))


if __name__ == '__main__':
    main()
