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


if __name__ == '__main__': main()
