#!/usr/bin/env python3
"""Per-player extras Sleeper does not have, for the Players leaderboard: data/pstats/<season>.json = { sleeper_id: [EPA, DPI drawn, DPI yards] }.

Source is nflverse (github.com/nflverse/nflverse-data):
  EPA        team defenses (keyed by team abbreviation like Sleeper): minus the offense's EPA on the pass and run plays they faced, from the play-by-play
  EPA        stats_player_week_<season>.csv: a QB's passing + rushing EPA, everyone else's rushing + receiving EPA (the same definition Rumble Central uses)
  DPI drawn  play_by_play_<season>.csv.gz: accepted Defensive Pass Interference penalties. nflverse leaves the receiver id blank on these no-play rows, so the
             target is read from the play text ("pass incomplete deep right to 5-J.Palmer") and matched to the offense's roster by team + jersey number + last name
  DPI yards  the penalty's yards, as enforced

Also writes data/pstatsw/<season>.json = { sleeper_id: { week: [DPI drawn, DPI yards] } } for the weekly game log on the player card.

    python3 tools/build_pstats.py --from 2021 --to 2026   # backfill
    python3 tools/build_pstats.py --refresh 1              # the hourly feed job: rebuild the current season when its file is older than that many hours
"""
import csv, datetime, gzip, io, json, os, re, sys, time, urllib.request, collections

HUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(HUB, 'data', 'pstats')
OUTW = os.path.join(HUB, 'data', 'pstatsw')
NV = 'https://github.com/nflverse/nflverse-data/releases/download/'
HDR = {'User-Agent': 'rumble-hub'}
FIX = {'LA': 'LAR'}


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


def build(season):
    g2s, roster = {}, collections.defaultdict(list)   # roster: (team, jersey) -> [(last name, sleeper id)]
    for r in rows(NV + 'rosters/roster_%d.csv' % season):
        if r.get('gsis_id') and r.get('sleeper_id') and r['sleeper_id'] != 'NA': g2s[r['gsis_id']] = r['sleeper_id']
        if r.get('sleeper_id') and r.get('jersey_number'):
            roster[(FIX.get(r['team'], r['team']), r['jersey_number'])].append((re.sub(r'[^a-z]', '', (r.get('last_name') or '').lower()), r['sleeper_id']))
    out = {}
    def slot(pid): return out.setdefault(pid, [0.0, 0, 0])
    try:
        for r in rows(NV + 'stats_player/stats_player_week_%d.csv' % season):
            if r.get('season_type') not in (None, '', 'REG'): continue
            pid = g2s.get(r.get('player_id') or '')
            if not pid: continue
            e = num(r.get('rushing_epa')) + (num(r.get('passing_epa')) if r.get('position') == 'QB' else num(r.get('receiving_epa')))
            slot(pid)[0] += e
    except Exception as ex:
        print('epa unavailable:', ex, file=sys.stderr)
    miss = hit = 0; wkly = {}
    try:
        for r in rows(NV + 'pbp/play_by_play_%d.csv.gz' % season, gz=True):
            if r.get('season_type', 'REG') != 'REG': continue
            if r.get('play_type') in ('pass', 'run') and r.get('defteam') and r.get('epa'):   # a defense's EPA: minus what the offense gained on its pass and run plays
                dt = FIX.get(r['defteam'], r['defteam']); slot(dt)[0] -= num(r['epa'])
            if r.get('penalty_type') != 'Defensive Pass Interference': continue
            yd = num(r.get('penalty_yards'))
            if yd <= 0: continue   # declined or offset
            m = re.search(r'(?:to|for) (\d+)-([A-Za-z\.\'\-]+)', r.get('desc') or '')
            if not m: miss += 1; continue
            team = FIX.get(r.get('posteam'), r.get('posteam')); last = re.sub(r'[^a-z]', '', m.group(2).rstrip('.').split('.')[-1].lower())
            cands = roster.get((team, m.group(1))) or []
            pid = next((s for l, s in cands if l and (l.startswith(last) or last.startswith(l))), None)
            if not pid: miss += 1; continue
            hit += 1; s = slot(pid); s[1] += 1; s[2] += int(yd)
            wk = str(int(num(r.get('week')))); a = wkly.setdefault(pid, {}).setdefault(wk, [0, 0]); a[0] += 1; a[1] += int(yd)
    except Exception as ex:
        print('pbp unavailable:', ex, file=sys.stderr)
    print(season, 'players', len(out), 'DPI matched', hit, 'unmatched', miss)
    return {'season': season, 'p': {k: [round(v[0], 1), v[1], v[2]] for k, v in out.items() if v[0] or v[1]}}, {'season': season, 'p': wkly}


def main():
    a = sys.argv[1:]; t = datetime.date.today(); cur = t.year if t.month > 7 else t.year - 1
    os.makedirs(OUT, exist_ok=True); os.makedirs(OUTW, exist_ok=True)
    if '--refresh' in a:
        i = a.index('--refresh'); hrs = float(a[i + 1]) if i + 1 < len(a) and not a[i + 1].startswith('-') else 20
        f = os.path.join(OUT, '%d.json' % cur)
        if os.path.exists(f) and time.time() - os.path.getmtime(f) < hrs * 3600: print('pstats: fresh'); return
        seasons = [cur]
    else:
        seasons = list(range(int(a[a.index('--from') + 1]) if '--from' in a else 2021, (int(a[a.index('--to') + 1]) if '--to' in a else cur) + 1))
    for y in seasons:
        d, dw = build(y)
        if d['p']: json.dump(d, open(os.path.join(OUT, '%d.json' % y), 'w'), separators=(',', ':'))
        if dw['p']: json.dump(dw, open(os.path.join(OUTW, '%d.json' % y), 'w'), separators=(',', ':'))


if __name__ == '__main__': main()
