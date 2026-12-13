#!/usr/bin/env python3
"""Management grades: every manager, every season, graded A+ to F on drafting, sit/start, trades, waivers and free agents, with matchup luck
and injury luck shown beside the overall grade. Writes data/grades.json.

    python3 tools/build_grades.py --rb /path/to/Recordbook

How a grade is made: each component is a number measured the same way for every manager in that season (points, not opinions), then turned into a 0-100
standing among that season's managers (best = 100, worst = 0; ties share). The letter comes from the standing. The overall grade is the weighted average
of the components a manager has data for (weights below), re-ranked among that season's managers. Luck is reported, never graded into the overall.

  Drafting     auction picks 2012 on: each pick's season points minus what that price normally buys that year (a straight-line fit across every pick), summed.
  Sit/start    2021 on: fantasy points lost per week to lineup mistakes (the FAB & Sit/Start tool's own count).
  Trades       2021 on: points above replacement the manager's side gained in the weeks after each trade (Trade Network). No trades that season = not graded.
  Waivers      2021 on: points above replacement of FAB claims, minus what the players dropped for them went on to score.
  Free agents  2021 on: the same for free (no-bid) pickups.
  Matchup luck wins minus the wins the weekly scores deserved (every other team's score is a coin flip against yours).
  Injury luck  estimated points lost to players the manager regularly started being ruled Out (nflverse reports), against a 7-point replacement.
The season in progress is left out until it ends (INCLUDE_PROVISIONAL turns on provisional grades)."""
import argparse, collections, csv, datetime as dt, io, json, os, re, sys, time, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(HUB, 'data', 'cache')
OUT = os.path.join(HUB, 'data', 'grades.json')
WEIGHTS = {'draft': 30, 'sitstart': 26, 'trades': 16, 'waivers': 16, 'fa': 12}
INJ_URL = 'https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_%d.csv'
PLAYERS_URL = 'https://api.sleeper.app/v1/players/nfl'
REPL = 7.0
INCLUDE_PROVISIONAL = False   # flip to True to publish a provisional grade for the season in progress
LETTERS = [(93, 'A+'), (85, 'A'), (78, 'A-'), (71, 'B+'), (63, 'B'), (56, 'B-'), (49, 'C+'), (41, 'C'), (34, 'C-'), (27, 'D+'), (18, 'D'), (10, 'D-'), (0, 'F')]
NN = lambda s: re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?', '', (s or '').lower()))


def letter(s):
    return None if s is None else next(l for t, l in LETTERS if s >= t - 1e-9)


def http(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=120).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def jload(p, default=None):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return default


def standing(vals, higher=True):
    """{key: value} -> {key: 0..100}; mid-rank for ties; a lone manager gets 50."""
    ks = list(vals)
    if len(ks) < 2:
        return {k: 50.0 for k in ks}
    out = {}
    for k in ks:
        below = sum(1 for j in ks if (vals[j] < vals[k] if higher else vals[j] > vals[k]))
        ties = sum(1 for j in ks if vals[j] == vals[k]) - 1
        out[k] = round(100.0 * (below + ties / 2.0) / (len(ks) - 1), 1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rb', default=os.environ.get('RB_REPO') or os.path.join(os.path.dirname(HUB), 'Recordbook'))
    ap.add_argument('--no-net', action='store_true')
    args = ap.parse_args()
    sys.path.insert(0, os.path.join(args.rb, 'engine'))
    from load import load
    import metrics as M
    raw = load(); d = M.Data(raw); cur = int(raw['current'])
    norm = lambda m, y=None: {'Rohaan': 'Haan'}.get(M.norm(m, y) if y is not None else M.norm(m), M.norm(m, y) if y is not None else M.norm(m))
    fab = raw.get('fab') or {}
    fin = {int(s['s']): bool(s.get('finished')) for s in fab.get('seasons', [])}

    games = [g for g in d.games if g.get('reg')]
    pool = collections.defaultdict(set)
    for g in d.games:
        pool[g['season']].add(g['m'])
    for p in raw.get('picks') or []:
        pool[int(p['season'])].add(norm(p['manager'], int(p['season'])))
    seasons = sorted(pool)
    comp = collections.defaultdict(lambda: collections.defaultdict(dict))   # season -> manager -> {component: {v, d}}

    # ---- drafting
    by_year = collections.defaultdict(list)
    for p in raw.get('picks') or []:
        try:
            by_year[int(p['season'])].append((norm(p['manager'], int(p['season'])), p['player'], p['position'], float(p['price'] or 0), float(p['pts'] or 0)))
        except Exception:
            pass
    for y, ps in by_year.items():
        xs = [p[3] for p in ps]; ys = [p[4] for p in ps]; n = len(ps)
        if n < 20:
            continue
        mx, my = sum(xs) / n, sum(ys) / n
        var = sum((x - mx) ** 2 for x in xs) or 1.0
        b = sum((x - mx) * (yv - my) for x, yv in zip(xs, ys)) / var; a = my - b * mx
        tot = collections.defaultdict(lambda: {'s': 0.0, 'spent': 0.0, 'picks': []})
        for m, name, pos, price, pts in ps:
            res = pts - (a + b * price)
            t = tot[m]; t['s'] += res; t['spent'] += price; t['picks'].append({'n': name, 'pos': pos, 'price': price, 'pts': round(pts, 1), 'sur': round(res, 1)})
        if max(t['s'] for t in tot.values()) - min(t['s'] for t in tot.values()) < 1e-6:
            continue   # nothing scored yet (a fresh draft): no grade
        for m, t in tot.items():
            if t['spent'] <= 0:
                continue
            pk = sorted(t['picks'], key=lambda x: -x['sur'])
            comp[y][m]['draft'] = {'v': round(t['s'], 1), 'd': {'spent': round(t['spent']), 'picks': len(pk), 'best': pk[0], 'worst': pk[-1]}}

    # ---- sit/start, waivers, free agents, trades (2021 on)
    for ys, mm in (fab.get('summary') or {}).items():
        y = int(ys)
        for m, v in mm.items():
            ln = v.get('lineup') or {}
            if ln.get('weeks'):
                comp[y][m]['sitstart'] = {'v': round(-(ln.get('lostWk') or 0), 2), 'd': {'lostWk': ln.get('lostWk') or 0, 'mistakes': ln.get('mistakes') or 0, 'lost': ln.get('lost') or 0, 'winsLost': ln.get('winsLost') or 0}}
    ad = collections.defaultdict(lambda: collections.defaultdict(list)); dr = collections.defaultdict(lambda: collections.defaultdict(float))
    for a in fab.get('adds') or []:
        ad[(a['s'], a['m'])][a['ty']].append(a)
    for x in fab.get('drops') or []:
        dr[(x['s'], x['m'])][x['ty']] += x.get('sbp') or 0
    for (y, m), by in ad.items():
        for ty, key in (('W', 'waivers'), ('F', 'fa')):
            lst = by.get(ty) or []
            if len(lst) < 2:
                continue
            par = sum(a.get('par') or 0 for a in lst); reg = dr[(y, m)][ty]
            best = max(lst, key=lambda a: a.get('par') or 0)
            comp[y][m][key] = {'v': round(par - reg, 1), 'd': {'adds': len(lst), 'par': round(par, 1), 'regret': round(reg, 1), 'best': {'n': best.get('pl'), 'pos': best.get('pos'), 'w': best.get('w'), 'par': round(best.get('par') or 0, 1)}}}
    tr = collections.defaultdict(lambda: {'v': 0.0, 'n': 0, 'best': None})
    for t in (raw.get('nodes') or {}).get('trades', []):
        for side, who, other, par in (('a', t['a'], t['b'], t.get('lga')), ('b', t['b'], t['a'], t.get('lgb'))):
            if par is None:
                continue
            e = tr[(t['s'], who)]; e['v'] += par; e['n'] += 1
            if e['best'] is None or par > e['best']['par']:
                e['best'] = {'w': t['w'], 'with': other, 'par': round(par, 1)}
    for (y, m), e in tr.items():
        comp[y][m]['trades'] = {'v': round(e['v'], 1), 'd': {'n': e['n'], 'best': e['best']}}

    # ---- luck
    luck = collections.defaultdict(dict)
    agg = collections.defaultdict(lambda: [0, 0.0, 0])
    for g in games:
        a = agg[(g['season'], g['m'])]
        a[0] += 1 if g['win'] else 0
        a[1] += (g['outscored'] / (g['n'] - 1)) if g.get('n', 0) > 1 else 0
        a[2] += 1
    for (y, m), (w, ew, gp) in agg.items():
        luck[y].setdefault(m, {})['matchup'] = {'v': round(w - ew, 2), 'd': {'w': w, 'exp': round(ew, 2), 'gp': gp}}

    # ---- injury luck (estimated)
    if not args.no_net:
        try:
            players = json.loads(http(PLAYERS_URL))
        except Exception as e:
            print('players: %s' % e, file=sys.stderr); players = {}
        gsis = {pid: v.get('gsis_id') for pid, v in players.items() if v.get('gsis_id')}
        names = jload(os.path.join(CACHE, 'pl_injnames.json'), {}) or {}
        inj_cache = jload(os.path.join(CACHE, 'pl_injuries.json'), {}) or {}
        def gid(pid):
            v = players.get(pid) or {}
            return gsis.get(pid) or names.get('%s|%s' % (NN(v.get('full_name')), v.get('position')))
        out_weeks = {}
        for y in sorted(raw['epa']):
            y = int(y)
            rows = inj_cache.get(str(y))
            if rows is None:
                try:
                    rows = {}
                    for r in csv.DictReader(io.StringIO(http(INJ_URL % y).decode('utf-8'))):
                        if r['game_type'] == 'REG' and r['report_status'] == 'Out' and r['gsis_id']:
                            rows.setdefault(r['gsis_id'], []).append([int(r['week']), 'O', r['report_primary_injury']])
                except Exception as e:
                    print('injuries %d: %s' % (y, e), file=sys.stderr); rows = {}
            out_weeks[y] = {g: {w for w, st, _ in v if st == 'O'} for g, v in rows.items()}
        rosters = {int(y): {int(rid): norm(m, int(y)) for rid, m in v.items()} for y, v in raw['rosters'].items()}
        for y, epa in sorted(raw['epa'].items()):
            y = int(y); st = collections.defaultdict(dict)   # (manager, pid) -> {week: pts}
            for wk, ros in (epa.get('lineups') or {}).items():
                for rid, lst in ros.items():
                    m = rosters.get(y, {}).get(int(rid))
                    if not m or int(wk) > 17:
                        continue
                    for pid, pts in lst:
                        if str(pid).isdigit():
                            st[(m, str(pid))][int(wk)] = pts
            lost = collections.defaultdict(lambda: {'pts': 0.0, 'n': 0, 'who': []})
            for (m, pid), wkpts in st.items():
                if len(wkpts) < 4:
                    continue
                g = gid(pid)
                if not g:
                    continue
                avg = sum(wkpts.values()) / len(wkpts)
                lo, hi = min(wkpts), max(wkpts)
                for w in out_weeks.get(y, {}).get(g, ()):
                    if lo <= w <= hi and avg > REPL:
                        c = avg - REPL; e = lost[m]; e['pts'] += c; e['n'] += 1; e['who'].append([(players.get(pid) or {}).get('full_name') or pid, w, round(c, 1)])
            for m in pool.get(y, ()):
                if y >= 2021 and any(k[0] == m for k in st):
                    e = lost.get(m) or {'pts': 0.0, 'n': 0, 'who': []}
                    luck[y].setdefault(m, {})['injury'] = {'v': round(-e['pts'], 1) + 0.0, 'd': {'weeks': e['n'], 'worst': sorted(e['who'], key=lambda x: -x[2])[:3]}}

    # ---- grade
    result = {}
    for y in seasons:
        ms = sorted(pool[y])
        rows = {m: {'c': {}, 'l': {}} for m in ms}
        for key in WEIGHTS:
            vals = {m: comp[y][m][key]['v'] for m in ms if key in comp[y].get(m, {})}
            if len(vals) < 3:
                continue
            st = standing(vals)
            for m, s in st.items():
                c = comp[y][m][key]
                rows[m]['c'][key] = {'v': c['v'], 's': s, 'g': letter(s), 'd': c['d']}
        for key in ('matchup', 'injury'):
            vals = {m: luck[y][m][key]['v'] for m in ms if key in luck[y].get(m, {})}
            if len(vals) < 3:
                continue
            st = standing(vals)
            for m, s in st.items():
                rows[m]['l'][key] = {'v': vals[m], 's': s, 'g': 'Lucky' if s >= 67 else 'Unlucky' if s <= 33 else 'Neutral', 'd': luck[y][m][key]['d']}
        raw_score = {}
        for m in ms:
            cs = rows[m]['c']
            if len(cs) >= 4 or (y < 2021 and cs):
                w = sum(WEIGHTS[k] for k in cs)
                raw_score[m] = sum(WEIGHTS[k] * cs[k]['s'] for k in cs) / w
        if len(raw_score) >= 3 and any(len(rows[m]['c']) >= 4 for m in raw_score):
            st = standing({m: v for m, v in raw_score.items() if len(rows[m]['c']) >= 4})
            for m, s in st.items():
                rows[m]['o'] = {'score': round(raw_score[m], 1), 's': s, 'g': letter(s), 'parts': len(rows[m]['c'])}
        if y == cur and not fin.get(y, False) and not INCLUDE_PROVISIONAL:
            continue   # the season in progress is not graded yet
        result[str(y)] = {'n': len(ms), 'provisional': y == cur and not fin.get(y, False), 'm': {m: r for m, r in rows.items() if r['c'] or r['l']}}
    out = {'generated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'weights': WEIGHTS, 'current': cur, 'seasons': result,
           'managers': sorted({m for v in result.values() for m in v['m']}),
           'active': sorted({m for m in pool.get(cur, ())}), 'latest': max(int(k) for k in result)}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
    print('grades: %d seasons, %d managers, %d KB' % (len(result), len(out['managers']), os.path.getsize(OUT) // 1024))


if __name__ == '__main__':
    main()
