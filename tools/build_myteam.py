#!/usr/bin/env python3
"""Sit/start inputs for the My Team page -> data/myteam.json

  {"season": 2026, "built": epoch,
   "g": {week: {TEAM: [opp, home(1/0), team_spread, total, implied_total, gameday, gametime, roof, temp, wind]}},
   "t": {sleeper_id: [tier, rank, tiers_in_list, flex_tier]}}

Lines and weather come from nflverse's schedule file (the market spread and total, roof, forecast temp / wind); tiers are Boris Chen's
weekly tiers (PPR lists for RB / WR / TE, the FLX list for flex decisions). Both are public; the feed job rebuilds this hourly."""
import csv, io, json, os, re, sys, time, urllib.request

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(HUB, 'data', 'myteam.json')
HDR = {'User-Agent': 'rumble-hub'}
TM = {'LA': 'LAR', 'WSH': 'WAS', 'JAC': 'JAX', 'OAK': 'LV', 'SD': 'LAC', 'STL': 'LAR'}
NAMES = {'Arizona Cardinals': 'ARI', 'Atlanta Falcons': 'ATL', 'Baltimore Ravens': 'BAL', 'Buffalo Bills': 'BUF', 'Carolina Panthers': 'CAR', 'Chicago Bears': 'CHI', 'Cincinnati Bengals': 'CIN', 'Cleveland Browns': 'CLE', 'Dallas Cowboys': 'DAL', 'Denver Broncos': 'DEN', 'Detroit Lions': 'DET', 'Green Bay Packers': 'GB', 'Houston Texans': 'HOU', 'Indianapolis Colts': 'IND', 'Jacksonville Jaguars': 'JAX', 'Kansas City Chiefs': 'KC', 'Las Vegas Raiders': 'LV', 'Los Angeles Chargers': 'LAC', 'Los Angeles Rams': 'LAR', 'Miami Dolphins': 'MIA', 'Minnesota Vikings': 'MIN', 'New England Patriots': 'NE', 'New Orleans Saints': 'NO', 'New York Giants': 'NYG', 'New York Jets': 'NYJ', 'Philadelphia Eagles': 'PHI', 'Pittsburgh Steelers': 'PIT', 'San Francisco 49ers': 'SF', 'Seattle Seahawks': 'SEA', 'Tampa Bay Buccaneers': 'TB', 'Tennessee Titans': 'TEN', 'Washington Commanders': 'WAS'}
LISTS = [('QB', 'QB', 'text_QB'), ('RB', 'RB', 'text_RB-PPR'), ('WR', 'WR', 'text_WR-PPR'), ('TE', 'TE', 'text_TE-PPR'), ('K', 'K', 'text_K'), ('DEF', 'DEF', 'text_DST')]
S3 = 'https://s3-us-west-1.amazonaws.com/fftiers/out/%s.txt'

def fetch(url, binary=False):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HDR), timeout=90) as r:
                b = r.read()
                return b if binary else b.decode('utf-8', 'replace')
        except Exception as e:
            if i == 3: raise
            time.sleep(2 * (i + 1))

def norm(n):
    n = re.sub(r"[.'’`]", '', n.lower())
    n = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', n)
    return re.sub(r'[^a-z]+', ' ', n).strip()

def tier_list(name):
    out = []
    for line in fetch(S3 % name).splitlines():
        m = re.match(r'\s*Tier\s+(\d+)\s*:\s*(.*)', line)
        if not m: continue
        for p in m.group(2).split(','):
            p = re.sub(r'\s+[A-Z]{2,3}$', '', p.strip())   # older files tag the team
            if p: out.append((int(m.group(1)), p))
    return out

def main():
    slim = json.load(open(os.path.join(HUB, 'data', 'players_slim.json')))
    idx = {}
    for pid, p in slim.items():
        pos = p.get('position'); nm = p.get('full_name')
        if not nm or pos not in ('QB', 'RB', 'WR', 'TE', 'K'): continue
        k = (norm(nm), pos)
        if k not in idx or (p.get('team') and not slim[idx[k]].get('team')): idx[k] = pid
    tiers = {}
    flex = {}
    for _, name in [('FLX', 'text_FLX-PPR')]:
        for r, (t, p) in enumerate(tier_list(name), 1): flex[norm(p)] = [t, r]
    for pos, _, name in LISTS:
        lst = tier_list(name); n = lst[-1][0] if lst else 0
        for r, (t, p) in enumerate(lst, 1):
            if pos == 'DEF': pid = NAMES.get(p)
            else: pid = idx.get((norm(p), pos))
            if pid: f = flex.get(norm(p)) if pos != 'DEF' else None
            tiers[pid] = [t, r, n, f[0] if f else None, f[1] if f else None]
    rows = list(csv.DictReader(io.StringIO(fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv'))))
    season = max(int(r['season']) for r in rows if r['game_type'] == 'REG')
    g = {}
    def num(x):
        try: return float(x)
        except: return None
    for r in rows:
        if int(r['season']) != season or r['game_type'] != 'REG': continue
        a, h = TM.get(r['away_team'], r['away_team']), TM.get(r['home_team'], r['home_team'])
        sp, tot = num(r['spread_line']), num(r['total_line'])   # positive: the home team is favored
        w = g.setdefault(str(int(r['week'])), {})
        base = [r['gameday'], r['gametime'], r['roof'] or '', num(r['temp']), num(r['wind'])]
        def row(opp, home, spread):
            imp = None if tot is None or sp is None else round(tot / 2 + ((sp if home else -sp) / 2), 1)
            return [opp, 1 if home else 0, None if sp is None else (-sp if home else sp), tot, imp] + base
        w[h] = row(a, True, sp); w[a] = row(h, False, sp)
    out = {'season': season, 'built': int(time.time()), 'g': g, 't': tiers}
    with open(OUT, 'w') as f: json.dump(out, f, separators=(',', ':'))
    print('myteam: %d tiered players, %d weeks' % (len(tiers), len(g)))

if __name__ == '__main__':
    main()
