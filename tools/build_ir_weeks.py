#!/usr/bin/env python3
"""Which players sat on a team's injured reserve each week (data/ir_weeks.json: {season: {week: [sleeper ids]}}).
Sleeper only exposes the roster's current IR slots, never past weeks, so the hourly job records them as the season goes;
the last snapshot of a week stands for that week. Weeks before the first snapshot are unknown and stay out."""
import json, os, sys, urllib.request

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(HUB, 'data', 'ir_weeks.json')
API = 'https://api.sleeper.app/v1'

def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'rumble-hub'}), timeout=60) as r:
        return json.load(r)

def main():
    try:
        lid = json.load(open(os.path.join(HUB, 'league.json'))).get('league_id')
        st = get(API + '/state/nfl')
        if st.get('season_type') != 'regular' or not lid:
            return print('not in the regular season; nothing recorded')
        season, week = str(st['season']), str(int(st['week']))
        ids = sorted({p for r in get('%s/league/%s/rosters' % (API, lid)) for p in (r.get('reserve') or []) if p})
    except Exception as e:
        return print('skipped:', e, file=sys.stderr)
    data = json.load(open(OUT)) if os.path.exists(OUT) else {}
    data.setdefault(season, {})[week] = ids
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(data, f, separators=(',', ':'), sort_keys=True)
    print('IR week', season, week, len(ids), 'players')

main()
