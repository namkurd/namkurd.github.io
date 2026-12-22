"""The Rum Bowl Replay launcher's parade and its player lists.

  data/replay_cast.json     { "2026": [ ...the season's 50 top fantasy scorers (QB/RB/WR/TE, the league's scoring) with the team they played for that year, the jersey
                            number they wore, skin tone, build and hand-kept look... ], "2025": [...], ... }: the runners on the title screen are modelled on
                            them, and they change with the season picked there.
  data/games/pts_<year>.json { sleeper_id: { week: fantasy points } }: what each player scored in each game, for the player picker's game list.

Reads data/players/d*.json (weekly points per season, `wp`), data/games/pl_<year>.json (the games each player has a stat in), the game files (rosters
with jersey numbers), data/players_slim.json, skin.json, builds.json and looks.json. Run after the feed builds those:  python3 tools/build_replay_cast.py"""
import glob, json, os, re
HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POS = ('QB', 'RB', 'WR', 'TE')
def load(*p):
    with open(os.path.join(HUB, *p)) as f: return json.load(f)
def norm(s): return re.sub(r"[^a-z.]", '', str(s or '').lower())
def abbr(p):
    last = re.sub(r'\s+(jr|sr|ii|iii|iv|v)\.?$', '', (p.get('last_name') or '').strip(), flags=re.I)
    return norm((p.get('first_name') or ' ')[0] + '.' + last)
def main():
    sl, sk, bd, lk = load('data', 'players_slim.json'), load('data', 'skin.json'), load('data', 'builds.json'), load('data', 'looks.json')
    wp = {}   # year -> id -> [points by week]
    for f in glob.glob(os.path.join(HUB, 'data', 'players', 'd*.json')):
        with open(f) as fh: d = json.load(fh)
        for k, v in d.items():
            for y, wk in (v.get('wp') or {}).items():
                if isinstance(wk, list) and any(x for x in wk): wp.setdefault(y, {})[k] = wk
    ros_cache, desc_cache = {}, {}
    def descs(y, w, g):   # the play text names men "7-J.Gibbs": the fallback for a season whose game files carry no rosters
        key = (y, w, g)
        if key not in desc_cache:
            a, h = g.split('@'); fn = os.path.join(HUB, 'data', 'games', '%s_%02d_%s_%s.json' % (y, int(w), a, h))
            try:
                with open(fn) as f: desc_cache[key] = ' '.join(str(x.get('desc') or '') for x in json.load(f).get('plays') or [])
            except Exception: desc_cache[key] = ''
        return desc_cache[key]
    def roster(y, w, g):
        key = (y, w, g)
        if key not in ros_cache:
            a, h = g.split('@'); fn = os.path.join(HUB, 'data', 'games', '%s_%02d_%s_%s.json' % (y, int(w), a, h))
            try:
                with open(fn) as f: ros_cache[key] = json.load(f).get('ros') or []
            except Exception: ros_cache[key] = []
        return ros_cache[key]
    cast, nrows = {}, 0
    for fn in sorted(glob.glob(os.path.join(HUB, 'data', 'games', 'pl_*.json'))):
        y = os.path.basename(fn)[3:7]; pl = load('data', 'games', 'pl_%s.json' % y); W = wp.get(y, {})
        pts = {}
        for k, games in pl.items():
            wk = W.get(k)
            if not wk: continue
            m = {str(w): round(wk[w], 1) for w in range(len(wk)) if wk[w] is not None}
            m = {w: v for w, v in m.items() if any(str(g[0]) == w for g in games)}   # only weeks he has a game in
            if m: pts[k] = m
        with open(os.path.join(HUB, 'data', 'games', 'pts_%s.json' % y), 'w') as f: json.dump(pts, f, separators=(',', ':'))
        tot = sorted(((sum(x for x in wk if x), k) for k, wk in W.items() if (sl.get(k) or {}).get('position') in POS and k in pl), reverse=True)[:50]
        out = []
        for _, k in tot:
            p = sl[k]; games = pl[k]; teams = {}
            for w, g in games:
                for t in g.split('@'): teams[t] = teams.get(t, 0) + 1
            team = max(teams, key=lambda t: (teams[t], t == games[-1][1].split('@')[0] or t == games[-1][1].split('@')[1] and 0.5))
            no = None; ab = abbr(p)
            for w, g in reversed(games):
                if team not in g.split('@'): continue
                hit = [r for r in roster(y, w, g) if norm(r[0]) == ab and r[1] == p['position']]
                if hit: no = hit[0][2]; break
            if no is None:
                rx = re.compile(r'\b(\d{1,2})-' + re.escape((p.get('first_name') or ' ')[0]) + r'\.' + re.escape(re.sub(r'\s+(jr|sr|ii|iii|iv|v)\.?$', '', (p.get('last_name') or '').strip(), flags=re.I)) + r'\b')
                cnt = {}
                for w, g in reversed(games[-6:]):
                    if team in g.split('@'):
                        for m in rx.findall(descs(y, w, g)): cnt[m] = cnt.get(m, 0) + 1
                if cnt: no = int(max(cnt, key=cnt.get))
            if no is None: no = p.get('number')
            if no is None: continue
            nm = p.get('full_name') or ''; b = bd.get(k) or [None, None]
            e = {'id': k, 'name': nm, 'last': p.get('last_name') or nm.split(' ')[-1], 'team': team, 'no': no, 'pos': p['position'].lower(), 'skin': sk.get(k, 2), 'ht': b[0], 'wt': b[1]}
            if nm.lower() in lk: e['look'] = lk[nm.lower()]
            out.append(e)
        cast[y] = out; nrows += len(out)
    with open(os.path.join(HUB, 'data', 'replay_cast.json'), 'w') as f: json.dump(cast, f, separators=(',', ':'))
    print('replay cast: %d players over %d seasons' % (nrows, len(cast)))
if __name__ == '__main__': main()
