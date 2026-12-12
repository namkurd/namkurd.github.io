#!/usr/bin/env python3
"""Builds data/facts.json: the "Did you know" facts for Rumble Central's loading screen.
Reads sibling checkouts of the league repos (default: next to this repo) and keeps only facts about COMPLETED seasons,
so the file rarely changes. Usage: python3 tools/build_facts.py [parent_dir_of_repos]"""
import csv, datetime, json, os, sys, collections
HUB = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(HUB)
def P(*a): return os.path.join(ROOT, *a)
facts = []
def add(k, t): facts.append({'k': k, 't': t})
def money(v): return '$%d' % v

# ---------- auction ----------
rows = []
for f in ('SleeperAuction/data/history_2012_2020.csv', 'SleeperAuction/data/picks.csv'):
    for r in csv.DictReader(open(P(f), encoding='utf-8')):
        try: r['_p'] = float(r['price']); r['_s'] = int(r['season'])
        except Exception: continue
        if r['_s'] >= 2026: continue
        rows.append(r)
seen = set(); auc = []
for r in rows:
    key = (r['_s'], r['manager'], r['player'], r['_p'])
    if key in seen: continue
    seen.add(key); auc.append(r)
if auc:
    add('auction', 'Since 2012, %d players have been bought at the league auction.' % len(auc))
    top = sorted(auc, key=lambda r: -r['_p'])
    for i, r in enumerate(top[:3]):
        add('auction', ('The most expensive auction pick ever: %s, bought by %s for %s in %d.' if i == 0 else 'One of the priciest auction buys: %s went to %s for %s in %d.') % (r['player'], r['manager'], money(r['_p']), r['_s']))
    for pos in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF'):
        c = [r for r in auc if r['position'] == pos]
        if c:
            r = max(c, key=lambda r: r['_p'])
            if pos in ('K', 'DEF'): add('auction', 'The priciest %s ever bought at auction: %s for %s (%s, %d).' % ('kicker' if pos == 'K' else 'defense', r['player'], money(r['_p']), r['manager'], r['_s']))
            else: add('auction', 'Most expensive %s at auction: %s at %s, bought by %s in %d.' % (pos, r['player'], money(r['_p']), r['manager'], r['_s']))
    cheap = [r for r in auc if r['_p'] <= 2 and r.get('pts') and r['position'] in ('QB', 'RB', 'WR', 'TE')]
    for r in sorted(cheap, key=lambda r: -float(r['pts']))[:3]:
        add('auction', 'A bargain for the ages: %s, bought for %s by %s in %d, scored %.1f points.' % (r['player'], money(r['_p']), r['manager'], r['_s'], float(r['pts'])))
    tot = collections.Counter(); n = collections.Counter()
    for r in auc: tot[r['manager']] += r['_p']; n[r['manager']] += 1
    if tot:
        m, v = tot.most_common(1)[0]; add('auction', '%s has spent the most at auction over the years: %s across %d buys.' % (m, money(v), n[m]))
    byyear = collections.defaultdict(list)
    for r in auc: byyear[r['_s']].append(r)
    for y in sorted(byyear):
        r = max(byyear[y], key=lambda r: r['_p']); add('auction', 'The most expensive pick of the %d auction: %s, %s, for %s.' % (y, r['player'], r['manager'], money(r['_p'])))

# ---------- lifetime (frozen results, completed seasons only) ----------
hist = json.load(open(P('sleepersheet/data/history.json')))['seasons']
agg = collections.defaultdict(lambda: dict(w=0, l=0, pf=0.0, fw=0, fl=0, seasons=0))
best = []
for y, s in hist.items():
    for r in s['rows']:
        a = agg[r['name']]; a['w'] += r['w']; a['l'] += r['l']; a['pf'] += r['pf']; a['fw'] += r.get('fw', 0); a['fl'] += r.get('fl', 0); a['seasons'] += 1
        best.append((int(y), r))
if agg:
    m = max(agg, key=lambda k: agg[k]['w']); a = agg[m]; add('lifetime', '%s has the most career head-to-head wins: %d-%d across %d seasons.' % (m, a['w'], a['l'], a['seasons']))
    q = [k for k in agg if agg[k]['w'] + agg[k]['l'] >= 40]
    if q:
        m = max(q, key=lambda k: agg[k]['w'] / (agg[k]['w'] + agg[k]['l'])); a = agg[m]; add('lifetime', '%s has the best career win percentage in the league: %.1f%% (%d-%d).' % (m, 100 * a['w'] / (a['w'] + a['l']), a['w'], a['l']))
        m = min(q, key=lambda k: agg[k]['w'] / (agg[k]['w'] + agg[k]['l'])); a = agg[m]; add('lifetime', '%s has the toughest career record in the league: %.1f%% wins (%d-%d).' % (m, 100 * a['w'] / (a['w'] + a['l']), a['w'], a['l']))
    m = max(agg, key=lambda k: agg[k]['pf']); add('lifetime', '%s has scored the most points in league history: %s.' % (m, format(round(agg[m]['pf']), ',')))
    f = [k for k in agg if agg[k]['fw'] + agg[k]['fl'] >= 100]
    if f:
        m = max(f, key=lambda k: agg[k]['fw'] / (agg[k]['fw'] + agg[k]['fl'])); a = agg[m]; add('lifetime', '%s has the best record against the whole field: %d-%d (%.1f%%).' % (m, a['fw'], a['fl'], 100 * a['fw'] / (a['fw'] + a['fl'])))
    y, r = max(best, key=lambda x: x[1]['pf']); add('lifetime', 'The highest-scoring season ever: %s with %s points in %d.' % (r['name'], format(round(r['pf'], 1), ','), y))
    y, r = max(best, key=lambda x: (x[1]['w'] / max(1, x[1]['w'] + x[1]['l']), x[1]['pf'])); add('lifetime', 'The best regular-season record in league history: %s went %d-%d in %d.' % (r['name'], r['w'], r['l'], y))
    y, r = min(best, key=lambda x: (x[1]['w'] / max(1, x[1]['w'] + x[1]['l']), x[1]['pf'])); add('lifetime', 'The roughest season ever: %s finished %d-%d in %d.' % (r['name'], r['w'], r['l'], y))

# ---------- playoffs ----------
pg = [g for g in json.load(open(P('sleepersheet/data/playoffs_history.json')))['games'] if g.get('winner_score') is not None and g.get('loser_score') is not None]
if pg:
    w = collections.Counter(g['winner'] for g in pg); l = collections.Counter(g['loser'] for g in pg)
    m, v = w.most_common(1)[0]; add('playoffs', '%s has the most playoff wins in league history: %d (and %d losses).' % (m, v, l[m]))
    g = max(pg, key=lambda g: g['winner_score'] - g['loser_score']); add('playoffs', 'The biggest playoff blowout: %s beat %s by %.1f in %d.' % (g['winner'], g['loser'], g['winner_score'] - g['loser_score'], g['season']))
    g = min(pg, key=lambda g: g['winner_score'] - g['loser_score']); add('playoffs', 'The closest playoff game ever: %s edged %s by just %.1f in %d.' % (g['winner'], g['loser'], g['winner_score'] - g['loser_score'], g['season']))
    g = max(pg, key=lambda g: g['winner_score']); add('playoffs', 'The highest playoff score on record: %s with %.1f in %d.' % (g['winner'], g['winner_score'], g['season']))

# ---------- head to head, streaks, rivalries ----------
games = []
for ln in open(P('Sleeper-Head-to-Head/history_baseline.tsv')).read().splitlines()[1:]:
    p = ln.split('\t')
    if len(p) >= 4 and p[0].isdigit() and int(p[0]) < 2026: games.append((int(p[0]), int(p[1]), p[2], p[3]))
if games:
    pair = collections.defaultdict(lambda: [0, 0])
    for s, w, a, b in games:
        x, y = sorted([a, b]); pair[(x, y)][0 if a == x else 1] += 1
    big = [kv for kv in pair.items() if sum(kv[1]) >= 8]
    if big:
        (x, y), (a, b) = max(big, key=lambda kv: abs(kv[1][0] - kv[1][1]) / sum(kv[1]))
        hi, lo, hw, lw = (x, y, a, b) if a >= b else (y, x, b, a)
        add('h2h', '%s owns the most lopsided rivalry: %d-%d against %s all-time.' % (hi, hw, lw, lo))
        for (x, y), (a, b) in [kv for kv in big if abs(kv[1][0] - kv[1][1]) <= 1][:2]:
            add('h2h', '%s vs. %s is dead even: %d-%d over %d games.' % (x, y, a, b, a + b))
    (x, y), (a, b) = max(pair.items(), key=lambda kv: sum(kv[1]))
    add('h2h', '%s and %s have played each other %d times, and %s leads %d-%d.' % (x, y, a + b, x if a >= b else y, max(a, b), min(a, b)))
    order = sorted(games, key=lambda g: (g[0], g[1])); seqs = collections.defaultdict(list)
    for s, w, a, b in order: seqs[a].append(('W', s)); seqs[b].append(('L', s))
    for kind in ('W', 'L'):
        bestv = (0, None, None)
        for m, sq in seqs.items():
            run = 0; start = None
            for res, s in sq:
                if res == kind:
                    if run == 0: start = s
                    run += 1
                    if run > bestv[0]: bestv = (run, m, start)
                else: run = 0
        if bestv[1]:
            if kind == 'W': add('streaks', 'The longest winning streak in league history: %d straight wins by %s (it began in %d).' % (bestv[0], bestv[1], bestv[2]))
            else: add('streaks', 'The longest losing streak ever: %d straight losses for %s (it began in %d).' % (bestv[0], bestv[1], bestv[2]))

# ---------- trades ----------
tr = json.load(open(P('SleeperTradeNodes/frozen_history_2021_2025.json')))['trades']
if tr:
    add('trades', '%d trades were made between 2021 and 2025.' % len(tr))
    c = collections.Counter(); pairs = collections.Counter()
    for t in tr: c[t['a']] += 1; c[t['b']] += 1; pairs[tuple(sorted([t['a'], t['b']]))] += 1
    m, v = c.most_common(1)[0]; add('trades', '%s is the league’s busiest trader: %d trades since 2021.' % (m, v))
    (x, y), v = pairs.most_common(1)[0]; add('trades', '%s and %s have traded with each other %d times since 2021, more than any other pair.' % (x, y, v))
    yc = collections.Counter(t['s'] for t in tr); y, v = yc.most_common(1)[0]; add('trades', '%d was the biggest year for trades, with %d deals.' % (y, v))

# ---------- the record book ----------
rb = json.load(open(P('Recordbook/data/records.json')))['records']
CAT = {'Trades': 'trades', 'FAB & Waivers': 'waivers', 'Draft & Auction': 'auction', 'Rivalries': 'h2h'}
for r in rb:
    if r.get('status') not in (None, 'active') or r.get('needs_definition') or not r.get('value') or not r.get('holder'): continue
    v = str(r['value']).strip(); h = str(r['holder']).replace(';', ' &').strip(); when = str(r.get('when') or '').strip()
    if not v or not h or len(v) > 40 or len(when) > 40 or '2026' in when: continue   # completed seasons only
    add(CAT.get(r.get('category'), 'records'), 'Record book: %s — %s, held by %s%s.' % (r['name'], v, h, (' (%s)' % when) if when and when.lower() != 'all-time' else ''))

# ---------- past seasons (Rumbles) and champions ----------
for y in range(2021, 2026):
    f = P('SleeperLiveRumbles/seasons/%d/rumbles_history.json' % y)
    if not os.path.exists(f): continue
    st = json.load(open(f)).get('standings', [])
    if not st: continue
    r = max(st, key=lambda x: x['rumbles']); add('season', 'In %d, %s led the league with %d Rumbles.' % (y, r['manager'], r['rumbles']))
    p = max(st, key=lambda x: x['pf']); add('season', '%s scored the most points of the %d season: %.1f.' % (p['manager'], y, p['pf']))
ch = json.load(open(os.path.join(HUB, 'champions/data.json')))['seasons']
tt = collections.Counter(); ss = collections.Counter()
for c in ch:
    if c.get('champion'): tt[c['champion']['m']] += 1; add('champions', '%s won the %s championship%s.' % (c['champion']['m'], c['season'], (' as ' + c['champion']['team']) if c['champion'].get('team') else ''))
    if c.get('sacko'): ss[c['sacko']['m']] += 1; add('champions', '%s took the Sacko in %s.' % (c['sacko']['m'], c['season']))
for m, v in tt.items():
    if v > 1: add('champions', '%s has won %d championships.' % (m, v))
for m, v in ss.items():
    if v > 1: add('champions', '%s has finished with the Sacko %d times.' % (m, v))

seen = set(); out = []
for f in facts:
    if f['t'] in seen or 'Roster ' in f['t']: continue
    seen.add(f['t']); out.append(f)
os.makedirs(os.path.join(HUB, 'data'), exist_ok=True)
json.dump({'generated': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'facts': out}, open(os.path.join(HUB, 'data/facts.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'facts', dict(collections.Counter(f['k'] for f in out)))
