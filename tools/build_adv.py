#!/usr/bin/env python3
"""Advanced player stats for the Players leaderboard and the player cards (the "Advanced" toggle).

Writes, per season (regular season only, keyed by Sleeper player id):
  data/adv/<season>.json   {season, p: {id: {component: season total}}}          the leaderboard (any range of seasons just adds the totals)
  data/advw/<season>.json  {season, p: {id: {week: {component: value}}}}        the game log on a player card

Every value is a plain SUM (or a value x its weight), so the page can add seasons up and divide at the end:
  workload   tg targets, ay receiving air yards, yac receiving YAC, ryd receiving yards, re receiving EPA,
             ttg / tay the team's targets / air yards in the same games, ca carries, tca the team's carries, rep rushing EPA,
             pa attempts, pay passing air yards, pyd passing yards, pe passing EPA, pcp CPOE x attempts, sk sacks taken
  next gen   nq attempts and nttt/ncay/niay/nagg/nxc (time to throw, completed / intended air yards, aggressiveness, expected completion %) x attempts
             nr rush attempts and neff/nstk/nlos (efficiency, % of runs into 8+ defenders, time to the line) x attempts, nryoe rush yards over expected
             nt targets and nsep/ncush/niayr (separation, cushion, intended air yards) x targets, nrc receptions and nyoe (YAC above expected) x receptions

Sources (github.com/nflverse/nflverse-data): stats_player/stats_player_week_<season>.csv, nextgen_stats/ngs_{passing,rushing,receiving}.csv.gz, rosters/roster_<season>.csv (gsis -> sleeper id)

    python3 tools/build_adv.py --from 2021 --to 2026   # backfill
    python3 tools/build_adv.py --refresh 6              # the hourly feed job: rebuild the current season when its file is older than that many hours
"""
import csv, datetime, gzip, io, json, os, sys, time, urllib.request, collections

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
NV = 'https://github.com/nflverse/nflverse-data/releases/download/'
HDR = {'User-Agent': 'rumble-hub'}
POS = ('QB', 'RB', 'FB', 'WR', 'TE')


def fetch(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=180) as r:
                return r.read()
        except Exception:
            if i == 3: raise
            time.sleep(3 * (i + 1))


def rows(url, gz=False):
    raw = fetch(url)
    return csv.DictReader(io.StringIO((gzip.decompress(raw) if gz else raw).decode('utf-8')))


def num(x):
    try: return float(x)
    except Exception: return 0.0


_ngs = {}
def ngs(kind):
    if kind not in _ngs: _ngs[kind] = list(rows(NV + 'nextgen_stats/ngs_%s.csv.gz' % kind, gz=True))
    return _ngs[kind]


SLP = {'LA': 'LAR'}   # nflverse team abbreviation -> Sleeper's (the defense "player" id)
def tm(x): return SLP.get(x, x)


_pbp = {}
KEEP = ('season_type', 'week', 'defteam', 'rush', 'pass', 'qb_spike', 'qb_kneel', 'epa', 'success', 'yards_gained', 'sack', 'qb_hit', 'cpoe', 'third_down_converted', 'third_down_failed', 'passer_player_id', 'rusher_player_id', 'receiver_player_id')
def pbp(season):   # the season's plays, trimmed to the columns used, read once
    if season not in _pbp: _pbp[season] = [{k: r.get(k) for k in KEEP} for r in rows(NV + 'pbp/play_by_play_%d.csv.gz' % season, gz=True)]
    return _pbp[season]


def build_defense(season):
    """Team defense units, keyed by the Sleeper defense id (team abbreviation): id -> week -> component.
    pbp: EPA / success / explosive plays / third downs / sacks / hits / CPOE allowed; PFR: pressures, missed tackles and passer rating allowed;
    Next Gen: what the opposing passers, runners and receivers measured against this defense that week (u* keys)."""
    D = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(float)))
    opp = {}
    for r in rows(NV + 'stats_team/stats_team_week_%d.csv' % season):
        if r.get('season_type') in (None, '', 'REG'): opp[(r['team'], int(num(r['week'])))] = r['opponent_team']
    for r in pbp(season):
        if r.get('season_type') != 'REG' or not r.get('defteam') or r['defteam'] == 'NA': continue
        rush, pas = r.get('rush') == '1.0' or r.get('rush') == '1', r.get('pass') == '1.0' or r.get('pass') == '1'
        if not (rush or pas) or r.get('qb_spike') in ('1', '1.0') or r.get('qb_kneel') in ('1', '1.0') or r.get('epa') in (None, '', 'NA'): continue
        c = D[tm(r['defteam'])][int(num(r['week']))]; e = num(r['epa']); y = num(r.get('yards_gained'))
        c['dn'] += 1; c['dsu'] += num(r.get('success'))
        if pas:
            c['dp'] += 1; c['dpe'] += e; c['dsk'] += num(r.get('sack')); c['dqh'] += num(r.get('qb_hit'))
            if r.get('sack') not in ('1', '1.0') and y >= 20: c['dxp'] += 1
            if r.get('cpoe') not in (None, '', 'NA'): c['dcp'] += num(r['cpoe']); c['dcn'] += 1
        else:
            c['dr'] += 1; c['dre'] += e
            if y >= 10: c['dxr'] += 1
        if num(r.get('third_down_converted')) or num(r.get('third_down_failed')):
            c['d3a'] += 1; c['d3c'] += num(r.get('third_down_converted'))
    try:
        for r in rows(NV + 'pfr_advstats/advstats_week_def_%d.csv' % season):
            if r.get('game_type') != 'REG': continue
            c = D[tm(r['team'])][int(num(r['week']))]
            c['ppr'] += num(r.get('def_pressures')); c['dmt'] += num(r.get('def_missed_tackles')); c['dtk'] += num(r.get('def_tackles_combined'))
            c['pft'] += num(r.get('def_targets')); c['pfc'] += num(r.get('def_completions_allowed')); c['pfy'] += num(r.get('def_yards_allowed'))
            c['pftd'] += num(r.get('def_receiving_td_allowed')); c['pfi'] += num(r.get('def_ints'))
    except Exception as ex: print('pfr def failed', ex)
    for kind in ('passing', 'rushing', 'receiving'):
        for r in ngs(kind):
            if r.get('season') != str(season) or r.get('season_type') != 'REG' or r.get('week') in (None, '', '0'): continue
            w = int(num(r['week'])); o = opp.get((r.get('team_abbr'), w))
            if not o: continue
            c = D[tm(o)][w]
            if kind == 'passing':
                n = num(r.get('attempts')); c['uq'] += n
                for key, col in (('uttt', 'avg_time_to_throw'), ('ucay', 'avg_completed_air_yards'), ('uiay', 'avg_intended_air_yards'), ('uagg', 'aggressiveness')): c[key] += num(r.get(col)) * n
            elif kind == 'rushing':
                n = num(r.get('rush_attempts')); c['ur'] += n; c['uryoe'] += num(r.get('rush_yards_over_expected'))
                for key, col in (('ueff', 'efficiency'), ('ustk', 'percent_attempts_gte_eight_defenders')): c[key] += num(r.get(col)) * n
            else:
                t, rc = num(r.get('targets')), num(r.get('receptions')); c['ut'] += t; c['urc'] += rc
                for key, col in (('usep', 'avg_separation'), ('ucush', 'avg_cushion')): c[key] += num(r.get(col)) * t
                c['uyoe'] += num(r.get('avg_yac_above_expectation')) * rc
    return D


def build(season):
    g2s = {}
    for r in rows(NV + 'rosters/roster_%d.csv' % season):
        if r.get('gsis_id') and r.get('sleeper_id') and r['sleeper_id'] != 'NA': g2s[r['gsis_id']] = r['sleeper_id']
    W = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(float)))   # id -> week -> component
    wk = [r for r in rows(NV + 'stats_player/stats_player_week_%d.csv' % season) if r.get('season_type') in (None, '', 'REG')]
    team = collections.defaultdict(lambda: collections.defaultdict(float))   # (team, week) -> targets / air yards / carries
    for r in wk:
        k = (r['team'], r['week'])
        team[k]['tg'] += num(r.get('targets')); team[k]['ay'] += num(r.get('receiving_air_yards')); team[k]['ca'] += num(r.get('carries'))
    for r in wk:
        pid = g2s.get(r.get('player_id') or '')
        if not pid or r.get('position') not in POS: continue
        w = int(num(r['week'])); k = (r['team'], r['week']); c = W[pid][w]
        att = num(r.get('attempts'))
        c['tg'] += num(r.get('targets')); c['ay'] += num(r.get('receiving_air_yards')); c['yac'] += num(r.get('receiving_yards_after_catch'))
        c['ryd'] += num(r.get('receiving_yards')); c['re'] += num(r.get('receiving_epa'))
        c['ca'] += num(r.get('carries')); c['rep'] += num(r.get('rushing_epa'))
        c['pa'] += att; c['pay'] += num(r.get('passing_air_yards')); c['pyd'] += num(r.get('passing_yards')); c['pe'] += num(r.get('passing_epa'))
        c['pcp'] += num(r.get('passing_cpoe')) * att; c['sk'] += num(r.get('sacks_suffered'))
        if num(r.get('targets')) or num(r.get('carries')) or att:
            c['ttg'] = team[k]['tg']; c['tay'] = team[k]['ay']; c['tca'] = team[k]['ca']
    # success rate: every play a player was the passer, runner or target on (sn plays, sc successful)
    for r in pbp(season):
        if r.get('season_type') != 'REG' or r.get('success') in (None, '', 'NA') or r.get('qb_spike') in ('1', '1.0') or r.get('qb_kneel') in ('1', '1.0'): continue
        for col in ('passer_player_id', 'rusher_player_id', 'receiver_player_id'):
            pid = g2s.get(r.get(col) or '')
            if pid:
                c = W[pid][int(num(r['week']))]; c['sn'] += 1; c['sc'] += num(r['success'])
    for kind in ('passing', 'rushing', 'receiving'):
        for r in ngs(kind):
            if r.get('season') != str(season) or r.get('season_type') != 'REG' or r.get('week') in (None, '', '0'): continue
            pid = g2s.get(r.get('player_gsis_id') or '')
            if not pid or pid not in W and r.get('player_position') not in POS: continue
            c = W[pid][int(num(r['week']))]
            if kind == 'passing':
                n = num(r.get('attempts')); c['nq'] += n
                for key, col in (('nttt', 'avg_time_to_throw'), ('ncay', 'avg_completed_air_yards'), ('niay', 'avg_intended_air_yards'), ('nagg', 'aggressiveness'), ('nxc', 'expected_completion_percentage')):
                    c[key] += num(r.get(col)) * n
            elif kind == 'rushing':
                n = num(r.get('rush_attempts')); c['nr'] += n; c['nryoe'] += num(r.get('rush_yards_over_expected'))
                for key, col in (('neff', 'efficiency'), ('nstk', 'percent_attempts_gte_eight_defenders'), ('nlos', 'avg_time_to_los')):
                    c[key] += num(r.get(col)) * n
            else:
                t, rc = num(r.get('targets')), num(r.get('receptions')); c['nt'] += t; c['nrc'] += rc
                for key, col in (('nsep', 'avg_separation'), ('ncush', 'avg_cushion'), ('niayr', 'avg_intended_air_yards')):
                    c[key] += num(r.get(col)) * t
                c['nyoe'] += num(r.get('avg_yac_above_expectation')) * rc
    try:
        for pid, weeks in build_defense(season).items():
            for w, c in weeks.items():
                for k, v in c.items(): W[pid][w][k] += v
    except Exception as ex: print('defense units failed', season, ex)
    season_p, week_p = {}, {}
    for pid, weeks in W.items():
        tot, wout = collections.defaultdict(float), {}
        for w, c in weeks.items():
            row = {k: round(v, 2) for k, v in c.items() if v}
            if not row: continue
            wout[str(w)] = row
            for k, v in row.items(): tot[k] += v
        if wout: season_p[pid] = {k: round(v, 2) for k, v in tot.items()}; week_p[pid] = wout
    print(season, 'players', len(season_p))
    return {'season': season, 'p': season_p}, {'season': season, 'p': week_p}


def main():
    a = sys.argv[1:]; t = datetime.date.today(); cur = t.year if t.month > 7 else t.year - 1
    for d in ('adv', 'advw'): os.makedirs(os.path.join(HUB, 'data', d), exist_ok=True)
    if '--refresh' in a:
        i = a.index('--refresh'); hrs = float(a[i + 1]) if i + 1 < len(a) and not a[i + 1].startswith('-') else 20
        f = os.path.join(HUB, 'data', 'adv', '%d.json' % cur)
        if os.path.exists(f) and time.time() - os.path.getmtime(f) < hrs * 3600: print('adv: fresh'); return
        seasons = [cur]
    else:
        seasons = list(range(int(a[a.index('--from') + 1]) if '--from' in a else 2021, (int(a[a.index('--to') + 1]) if '--to' in a else cur) + 1))
    for y in seasons:
        s, w = build(y)
        if s['p']:
            json.dump(s, open(os.path.join(HUB, 'data', 'adv', '%d.json' % y), 'w'), separators=(',', ':'))
            json.dump(w, open(os.path.join(HUB, 'data', 'advw', '%d.json' % y), 'w'), separators=(',', ':'))
            pressure(y, w)


def pressure(y, w):   # data/pressure.json: each defense's pressures, dropbacks faced, sacks and QB hits by week (PFR and play-by-play), small enough for every replay to load
    f = os.path.join(HUB, 'data', 'pressure.json')
    try: out = json.load(open(f))
    except Exception: out = {}
    out[str(y)] = {t: {wk: [int(v.get('ppr', 0)), int(v.get('dp', 0)), int(v.get('dsk', 0)), int(v.get('dqh', 0))] for wk, v in wks.items() if v.get('dp')} for t, wks in w['p'].items() if not t.isdigit() and isinstance(wks, dict)}
    json.dump(out, open(f, 'w'), separators=(',', ':'), sort_keys=True)


if __name__ == '__main__': main()
