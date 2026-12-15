#!/usr/bin/env python3
"""Builds the Players page's data: data/players/index.json (one compact row per player, for the sortable table) and data/players/d<N>.json
(the detail of every player, in 24 shards that the page loads on demand).

    python3 tools/build_players.py --rb /path/to/Recordbook
    RB_SRC=/path/with/lowercase/repo/symlinks python3 ...           # dev: read the sibling checkouts instead of raw GitHub

Every player who has started a game (2021 on) or been drafted at the auction (2012 on) gets a row.  Sources:
  * Sleeper's own league API: every weekly matchup (who was on each roster, who started, their points; the basis of "weeks rostered" vs "weeks started")
    and every transaction (adds, drops, trades, FAB bids).  Finished seasons are kept in data/cache so only the current one is downloaded again.
  * the auction archive (every pick, price, finish), Lifetime (champions), the Hub's top plays and Shotguns, nflverse injury reports, Sleeper's player database.
Output is deterministic (no timestamps inside the shards), so the hourly job only commits when something changed."""
import argparse, collections, csv, datetime as dt, io, json, os, re, sys, time, urllib.request, zlib

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'players')
CACHE = os.path.join(HUB, 'data', 'cache')
sys.path.insert(0, os.path.join(HUB, 'tools'))
INJ_URL = 'https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_%d.csv'
SHARDS = 24
KICKOFF = {2021: (9, 9), 2022: (9, 8), 2023: (9, 7), 2024: (9, 5), 2025: (9, 4), 2026: (9, 10)}
NN = lambda s: re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?', '', (s or '').lower()))


def http(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=90).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def jload(p, default=None):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return default


def jdump(p, o):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(o, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False, sort_keys=True)


def fweek(y, ts):   # the fantasy week a transaction belongs to: made after Monday night counts for the next week's games
    m, dd = KICKOFF.get(y, (9, 8))
    tue = dt.datetime(y, m, dd, 5, 0, tzinfo=dt.timezone.utc) - dt.timedelta(days=2)
    return max(1, min(18, int((ts / 1000 - tue.timestamp()) // (7 * 86400)) + 1))


def r1(x, n=1):
    return None if x is None else round(x, n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rb', default=os.environ.get('RB_REPO') or os.path.join(os.path.dirname(HUB), 'Recordbook'))
    ap.add_argument('--no-net', action='store_true', help='use only what is cached (testing)')
    args = ap.parse_args()
    sys.path.insert(0, os.path.join(args.rb, 'engine'))
    from load import load, fetch
    import metrics as M
    import build_managers as BM

    raw = load(); cur = int(raw['current']); norm = M.norm
    rosters = {int(y): {int(rid): norm(m, int(y)) for rid, m in v.items()} for y, v in raw['rosters'].items()}
    seasons = sorted(rosters)
    league = {}
    for y in seasons:
        try:
            league[y] = fetch('sleeperliverumbles', 'rumbles_history.json' if y == cur else 'seasons/%d/rumbles_history.json' % y).get('league_id')
        except Exception:
            pass

    # ------------------------------------------------------------------ Sleeper: weekly matchups and transactions
    def api(path):
        return json.loads(http('https://api.sleeper.app/v1/league/' + path))
    mc = jload(os.path.join(CACHE, 'pl_matchups.json'), {}) or {}
    tc = jload(os.path.join(CACHE, 'pl_txns.json'), {}) or {}
    MU, TX = {}, {}
    for y in seasons:
        lid = league.get(y)
        if str(y) in mc and y != cur:
            MU[y] = {int(w): v for w, v in mc[str(y)].items()}
        elif lid and not args.no_net:
            MU[y] = {}
            for w in range(1, 19):
                try:
                    rows = api('%s/matchups/%d' % (lid, w))
                except Exception as e:
                    print('matchups %d wk %d: %s' % (y, w, e), file=sys.stderr); continue
                ros = {}
                for r in rows:
                    if r.get('players'):
                        ros[str(r['roster_id'])] = {'p': r['players'], 's': r.get('starters') or [], 'sp': r.get('starters_points') or [], 'pp': r.get('players_points') or {}, 'm': r.get('matchup_id'), 'pts': r.get('points') or 0}
                if ros and sum(v['pts'] for v in ros.values()) > 0:
                    MU[y][w] = ros
            mc[str(y)] = MU[y]
        if str(y) in tc and y != cur and all('id' in t for t in tc[str(y)] if t['ty'] == 'trade'):
            TX[y] = tc[str(y)]
        elif lid and not args.no_net:
            seen = {}
            for w in range(0, 19):
                try:
                    for t in api('%s/transactions/%d' % (lid, w)):
                        if t.get('status') == 'complete':
                            seen[t['transaction_id']] = {'id': t['transaction_id'], 'pk': [[k['season'], k['round'], k['roster_id'], k['previous_owner_id'], k['owner_id']] for k in (t.get('draft_picks') or [])], 'ty': t['type'], 'c': t.get('created'), 'r': t.get('roster_ids') or [], 'a': t.get('adds') or {}, 'd': t.get('drops') or {},
                                                         'bid': (t.get('settings') or {}).get('waiver_bid'), 'fab': [[b['sender'], b['receiver'], b['amount']] for b in (t.get('waiver_budget') or [])]}
                except Exception as e:
                    print('txns %d wk %d: %s' % (y, w, e), file=sys.stderr)
            TX[y] = sorted(seen.values(), key=lambda t: t['c'] or 0)
            tc[str(y)] = TX[y]
    if not args.no_net:
        jdump(os.path.join(CACHE, 'pl_matchups.json'), {k: v for k, v in mc.items() if int(k) < cur})
        jdump(os.path.join(CACHE, 'pl_txns.json'), {k: v for k, v in tc.items() if int(k) < cur})

    # ------------------------------------------------------------------ player database, auction picks, champions
    gsis, college, pteams, db = BM.player_facts([y for y in seasons], cur) if not args.no_net else ({}, {}, {}, {})
    if not db:
        db = jload(os.path.join(CACHE, 'sleeper_players_slim.json'), {}) or {}
    def pname(pid):
        v = db.get(pid) or {}
        if v.get('position') == 'DEF':
            return ((v.get('first_name') or '') + ' ' + (v.get('last_name') or '')).strip() or pid
        return v.get('full_name') or ((v.get('first_name') or '') + ' ' + (v.get('last_name') or '')).strip() or None
    by_name = {}
    for pid, v in sorted(db.items(), key=lambda kv: kv[1].get('search_rank') or 10 ** 9, reverse=True):   # the best-ranked wins a name clash
        if v.get('position') in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF') and v.get('full_name'):
            by_name[(NN(v['full_name']), v['position'])] = pid
    def_by_nick = {(v.get('last_name') or '').lower(): pid for pid, v in db.items() if v.get('position') == 'DEF'}

    picks = []
    for p in (raw.get('picks') or []):
        pid = p.get('player_id') or ''
        if not pid and p['position'] == 'DEF':
            pid = def_by_nick.get(re.sub(r'^def:', '', p['player_key']).lower(), '')
        if not pid:
            pid = by_name.get((NN(p['player']), p['position'])) or ('n:%s|%s' % (NN(p['player']), p['position']))
        picks.append({'pid': pid, 'name': p['player'], 'pos': p['position'], 'y': int(p['season']), 'm': {'Rohaan': 'Haan'}.get(norm(p['manager'], int(p['season'])), norm(p['manager'], int(p['season']))), 'price': float(p['price'] or 0),
                      'no': int(p['pick_no']) if p.get('pick_no') else None, 'pts': float(p['pts'] or 0), 'rank': int(p['pos_rank'] or 0) if p.get('pos_rank') else None,
                      'n': int(p['pos_n'] or 0) if p.get('pos_n') else None, 'college': p.get('college'), 'team': p.get('team')})

    import seasons as SE
    DATA = M.Data(raw)
    L = SE.build(DATA)   # the Record Book's season ledger: who won and who lost the final
    champ, runner = {}, {}
    for y, ms in L.items():
        for m, fl in ms.items():
            if 'champ' in fl:
                champ[int(y)] = norm(m, int(y))
            elif 'runner' in fl:
                runner[int(y)] = norm(m, int(y))
    final_week = {}
    for g in raw['playoffs']:
        final_week[g['season']] = max(final_week.get(g['season'], 0), g['week'])

    # ------------------------------------------------------------------ the players: every roster-week
    P = {}
    def player(pid):
        if pid not in P:
            P[pid] = {'own': collections.defaultdict(lambda: ['-'] * 18), 'mgr': collections.defaultdict(lambda: [0, 0, 0.0, 0.0, 0, 0]), 'tx': [], 'dr': [], 'ch': [], 'fn': [], 'tp': [], 'sg': [], 'sk': [], 'games': [],
                      'adds': 0, 'drops': 0, 'trades': 0, 'fab': 0, 'inj': collections.Counter(), 'injtypes': collections.Counter(), 'sp_ok': [], 'sp_q': [], 'owners': set(), 'starters': set()}
        return P[pid]
    names_seen = {}
    for y in seasons:
        for w, ros in sorted(MU.get(y, {}).items()):
            if w > final_week.get(y, 17):   # the league stops at its championship week; Sleeper still scores the NFL's last week
                continue
            opp = {}
            for rid, r in ros.items():
                opp.setdefault(r['m'], []).append(rid)
            for rid, r in ros.items():
                m = rosters[y].get(int(rid))
                if not m:
                    continue
                other = [x for x in opp.get(r['m'], []) if x != rid]
                om = rosters[y].get(int(other[0])) if other else None
                win = r['pts'] > ros[other[0]]['pts'] if other else None
                sp = dict(zip(r['s'], r['sp']))
                for pid in r['p']:
                    pl = player(pid); k = (m, y)
                    started = pid in sp and pid != '0'
                    pl['own'][k][w - 1] = 's' if started else 'b'
                    a = pl['mgr'][m]; a[0] += 1
                    pl['owners'].add(m)
                    pts = r['pp'].get(pid, 0) or 0
                    if started:
                        a[1] += 1; a[2] += sp[pid] or 0; pl['starters'].add(m)
                        if win is True:
                            a[4] += 1
                        elif win is False:
                            a[5] += 1
                        pl['games'].append([sp[pid] or 0, y, w, m, om, win])
                    else:
                        a[3] += pts
                        pl.setdefault('bp', []).append((m, y, w, pts))
                    pl.setdefault('wp', {}).setdefault(y, {})[w] = sp[pid] or 0 if started else pts
    # ------------------------------------------------------------------ transactions
    for y in seasons:
        for t in TX.get(y, []):
            w = fweek(y, t['c'] or 0); who = lambda rid: rosters[y].get(int(rid)) if rid is not None else None
            if t['ty'] == 'trade':
                recv = {}   # what each side got: players, picks, FAB
                for pid, to in t['a'].items():
                    recv.setdefault(who(to), []).append(('%s %s' % ((db.get(pid) or {}).get('position') or '', pname(pid) or pid)).strip())
                for sn, rc, orig, prev, own_ in t.get('pk') or []:
                    recv.setdefault(who(own_), []).append("'%s R%s pick%s" % (str(sn)[2:], rc, '' if orig == prev else ' (%s\u2019s)' % who(orig)))
                for snd, rcv, amt in t.get('fab') or []:
                    recv.setdefault(who(rcv), []).append('$%s FAB' % amt)
                xt = [t.get('id'), recv]
                for pid, to in t['a'].items():
                    frm = next((who(r) for r in t['r'] if r != to), None)
                    pl = player(pid); pl['trades'] += 1; pl['tx'].append([y, w, 'trade', who(to), frm, None, xt]); pl['owners'].add(who(to))
                for pid, fr in t['d'].items():
                    player(pid)['owners'].add(who(fr))
            else:
                for pid, to in t['a'].items():
                    pl = player(pid); pl['adds'] += 1; bid = t['bid'] if t['ty'] == 'waiver' else None
                    pl['fab'] += bid or 0; pl['tx'].append([y, w, 'add', who(to), None, bid]); pl['owners'].add(who(to))
                for pid, fr in t['d'].items():
                    pl = player(pid); pl['drops'] += 1; pl['tx'].append([y, w, 'drop', who(fr), None, None]); pl['owners'].add(who(fr))
    # ------------------------------------------------------------------ auction
    for p in picks:
        pl = player(p['pid']); pl['dr'].append([p['y'], p['m'], p['price'], p['no'], p['pts'], p['rank'], p['n']]); pl['owners'].add(p['m'])
        pl.setdefault('draft_meta', p)
    # ------------------------------------------------------------------ championship rosters
    for y, m in champ.items():
        fw = final_week.get(y)
        rid = next((r for r, n in rosters.get(y, {}).items() if n == m), None)
        ros = (MU.get(y, {}).get(fw) or {}).get(str(rid)) if rid else None
        if ros:
            for pid in ros['p']:
                player(pid)['ch'].append([y, m, 1 if pid in ros['s'] else 0])
        r2 = runner.get(y); rid2 = next((r for r, n in rosters.get(y, {}).items() if n == r2), None)
        ros2 = (MU.get(y, {}).get(fw) or {}).get(str(rid2)) if rid2 else None
        if ros2:
            for pid in ros2['p']:
                player(pid)['fn'].append([y, r2, 1 if pid in ros2['s'] else 0])
    # sacko rosters (last place): the loser's roster in the same final week
    cd0 = jload(os.path.join(HUB, 'champions', 'data.json'), {}) or {}
    for x in cd0.get('seasons', []):
        y = int(x['season']); sm = x.get('sacko') and x['sacko'].get('m')
        if not sm or y not in seasons:
            continue
        sm = norm(sm, y); fw = final_week.get(y)
        rid = next((r for r, n in rosters.get(y, {}).items() if n == sm), None)
        ros = (MU.get(y, {}).get(fw) or {}).get(str(rid)) if rid else None
        for pid in (ros or {}).get('p', []):
            player(pid)['sk'].append([y, sm, 1 if pid in ros['s'] else 0])
    # championship rosters before Sleeper (2012-2020): the players who started that final, hand-collected in data/pre_sleeper_champs.json; the manager comes from the champions page
    pre = jload(os.path.join(HUB, 'data', 'pre_sleeper_champs.json'), {}) or {}
    cdata = jload(os.path.join(HUB, 'champions', 'data.json'), {}) or {}
    pre_champ = {int(x['season']): norm(x['champion']['m'], int(x['season'])) for x in cdata.get('seasons', []) if x.get('champion')}
    DEFN = {'seahawks': 'SEA', 'titans': 'TEN', 'texans': 'HOU', 'patriots': 'NE', 'vikings': 'MIN', 'chiefs': 'KC', 'baltimore': 'BAL', 'ravens': 'BAL', 'san francisco': 'SF', '49ers': 'SF', 'browns': 'CLE', 'ny giants': 'NYG', 'giants': 'NYG'}
    for ys, v in sorted(pre.items()):
        y = int(ys); m = pre_champ.get(y)
        if y in seasons or not m:
            continue
        for name, price, slot, *xpos in v['players']:
            cands = [p for p in picks if p['y'] == y and (p['pos'] == 'DEF' if slot == 'DEF' else NN(p['name']) == NN(name))]
            if slot == 'DEF':
                cands = [p for p in cands if DEFN.get(name.lower()) and p['pid'] == DEFN[name.lower()]] or cands
            best = sorted(cands, key=lambda p: (p['m'] != m, abs(p['price'] - price)))
            pid = best[0]['pid'] if best else None
            if not pid:
                pid = next((by_name[(NN(name), pos)] for pos in ('QB', 'RB', 'WR', 'TE') if (NN(name), pos) in by_name), None)
            if not pid and xpos:   # not in Sleeper's database: kept under a name key, like an undrafted unknown
                pid = 'n:%s|%s' % (NN(name), xpos[0]); player(pid).setdefault('draft_meta', {'name': name, 'pos': xpos[0], 'college': None})
            if not pid:
                print('pre-Sleeper champ not matched: %d %s' % (y, name), file=sys.stderr); continue
            if best and (best[0]['m'] != m or abs(best[0]['price'] - price) > 0.5):
                print('check %d %s: auction %s $%s vs sheet %s $%s' % (y, name, best[0]['m'], best[0]['price'], m, price), file=sys.stderr)
            player(pid)['ch'].append([y, m, 1]); player(pid)['owners'].add(m)
    # ------------------------------------------------------------------ top plays
    for y in range(2021, cur + 1):
        t = jload(os.path.join(HUB, 'data', 'topplays.json' if y == cur and not os.path.exists(os.path.join(HUB, 'data', 'topplays_%d.json' % y)) else 'topplays_%d.json' % y))
        for wk, plays in ((t or {}).get('weeks') or {}).items():
            for p in plays:
                if p.get('sid') and p.get('clip'):
                    by = norm(p.get('by') or '', y)
                    by = rosters[y].get(int(by[7:])) if by.startswith('Roster ') and by[7:].isdigit() else by   # older files name the roster
                    player(str(p['sid']))['tp'].append({'s': y, 'w': int(wk), 'label': p.get('label'), 'swing': p.get('swing'), 'pts': p.get('tot') if p.get('tot') is not None else p.get('pts'), 'clip': p['clip']['id'], 'cs': p['clip'].get('s'),
                                                           'ce': p['clip'].get('e'), 'by': by, 'a': norm(p.get('a') or '', y), 'b': norm(p.get('b') or '', y), 'from': p.get('from'), 'to': p.get('to')})
    # the game each play happened in: final score, result, and both managers' regular-season records after it
    GM = {(g['season'], g['week'], g['m']): g for g in DATA.games}
    def rec_after(who, y, wk):
        gs = [g for g in DATA.games if g['m'] == who and g['season'] == y and g.get('reg') and g['week'] <= wk]
        return [sum(1 for g in gs if g['win']), sum(1 for g in gs if not g['win'])]
    for pl in P.values():
        for t in pl['tp']:
            g = GM.get((t['s'], t['w'], t['by']))
            if g:
                t['sc'] = [r1(g['pts'], 1), r1(g['opp_pts'], 1)]; t['win'] = bool(g['win']); t['reg'] = bool(g.get('reg'))
                t['rec'] = rec_after(t['by'], t['s'], t['w']); t['orec'] = rec_after(g['opp'], t['s'], t['w']) if g.get('opp') else None
                t['opp'] = g.get('opp')
    # ------------------------------------------------------------------ Shotguns delivered (a starter who scored zero and was ruled out)
    sh = jload(os.path.join(HUB, 'shotguns_all.json'), {}) or {}
    for ys, v in (sh.get('seasons') or {}).items():
        y = int(ys)
        for rid, shots in (v.get('rosters') or {}).items():
            for s in shots:
                ros = (MU.get(y, {}).get(s['week']) or {}).get(str(rid))
                if not ros:
                    continue
                cand = [pid for pid in ros['s'] if pid != '0' and NN(pname(pid)) == NN(s.get('full'))]
                if cand:
                    P.setdefault(cand[0], player(cand[0]))['sg'].append([y, s['week'], rosters[y].get(int(rid)), 1 if s.get('done') else 0])
    # ------------------------------------------------------------------ injuries (nflverse weekly reports): the weeks a rostered player was listed
    inj_cache = jload(os.path.join(CACHE, 'pl_injuries.json'), {}) or {}
    INJ = {}
    inj_names = jload(os.path.join(CACHE, 'pl_injnames.json'), {}) or {}   # 'name|pos' -> nflverse id, for players Sleeper's database has no gsis id for
    nn_key = lambda n, pos: '%s|%s' % (re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', (n or '').lower())), pos)
    need_names = not inj_names
    for y in seasons:
        if str(y) in inj_cache and y != cur and not need_names:
            INJ[y] = inj_cache[str(y)]; continue
        if args.no_net:
            continue
        try:
            rows = {}
            for r in csv.DictReader(io.StringIO(http(INJ_URL % y).decode('utf-8'))):
                if r['gsis_id'] and r['position']:
                    inj_names[nn_key(r['full_name'], r['position'])] = r['gsis_id']
                if r['game_type'] == 'REG' and r['report_status'] in ('Out', 'Doubtful', 'Questionable') and r['gsis_id']:
                    rows.setdefault(r['gsis_id'], []).append([int(r['week']), r['report_status'][0], r['report_primary_injury']])
            INJ[y] = rows; inj_cache[str(y)] = rows
        except Exception as e:
            print('injuries %d: %s' % (y, e), file=sys.stderr)
            if str(y) in inj_cache:
                INJ[y] = inj_cache[str(y)]
    if not args.no_net:
        jdump(os.path.join(CACHE, 'pl_injuries.json'), {k: v for k, v in inj_cache.items() if int(k) < cur})
        jdump(os.path.join(CACHE, 'pl_injnames.json'), inj_names)
    def gid(pid):   # nflverse id: Sleeper's own when it has one, else matched by name and position
        return gsis.get(pid) or inj_names.get(nn_key(pname(pid), (db.get(pid) or {}).get('position')))
    for pid, pl in P.items():
        g = gid(pid)
        if not g:
            continue
        for y in seasons:
            rep = {w: (st, ty) for w, st, ty in (INJ.get(y, {}).get(g) or [])}
            if not rep:
                continue
            wks = collections.defaultdict(str)   # week -> 's' if any manager started him, else 'b' (rostered)
            for (m, yy), arr in pl['own'].items():
                if yy != y:
                    continue
                for i, c in enumerate(arr):
                    if c != '-' and (i + 1) in rep:
                        wks[i + 1] = 's' if (c == 's' or wks[i + 1] == 's') else 'b'
            for w, c in wks.items():
                st, ty = rep[w]
                pl['inj'][st + ('S' if c == 's' else '')] += 1; pl['injtypes'][ty] += 1
                if st == 'O':
                    pl.setdefault('outwk', collections.defaultdict(set))[y].add(w)   # weeks he was ruled Out while on a roster (the skull in the week-by-week chart)
    # weeks on a team's injured reserve count as ruled out too (recorded hourly by build_ir_weeks.py; Sleeper keeps no history)
    irw = jload(os.path.join(HUB, 'data', 'ir_weeks.json'), {}) or {}
    for ys, wd in irw.items():
        y = int(ys)
        for ws, ids in wd.items():
            w = int(ws)
            for pid in ids:
                pl = P.get(pid)
                if not pl:
                    continue
                if any(yy == y and len(arr) >= w and arr[w - 1] != '-' for (m, yy), arr in pl['own'].items()):
                    pl.setdefault('outwk', collections.defaultdict(set))[y].add(w)
    # past seasons' IR / PUP / suspension weeks from the nflverse roster feed (tools/build_injury_history.py -> data/inj/<season>.json)
    for y in seasons:
        ij = (jload(os.path.join(HUB, 'data', 'inj', '%d.json' % y), {}) or {}).get('p', {})
        for pid, ent in ij.items():
            wk = ent[0]
            wk = re.sub(r'(\d+)(\D)', lambda m: m.group(2) * int(m.group(1)), wk)
            pl = P.get(pid)
            if not pl:
                continue
            bs0 = re.sub(r'(\d+)(\D)', lambda m: m.group(2) * int(m.group(1)), ent[2] or '')
            for i, ch in enumerate(wk):
                nm0 = ent[1][ord(bs0[i]) - 97] if i < len(bs0) and bs0[i] != '.' and ord(bs0[i]) - 97 < len(ent[1]) else ''
                if nm0.startswith('~') and not nm0.lower().startswith('~suspension'):
                    continue   # a personal absence is not an injury
                if ch in 'RPS' and any(yy == y and len(arr) > i and arr[i] != '-' for (m, yy), arr in pl['own'].items()):
                    pl.setdefault('outwk', collections.defaultdict(set))[y].add(i + 1)
    # started points when listed Questionable/Doubtful vs. when not listed
    for pid, pl in P.items():
        g = gid(pid)
        for pts, y, w, m, om, win in pl['games']:
            rep = {ww: st for ww, st, ty in (INJ.get(y, {}).get(g) or [])} if g else {}
            (pl['sp_q'] if rep.get(w) in ('Q', 'D') else pl['sp_ok']).append(pts)

    # ------------------------------------------------------------------ bye weeks: the week his NFL team (modal team of the season) had no game
    byes = jload(os.path.join(CACHE, 'pl_byes.json'), {}) or {}
    if not args.no_net and not all(str(y) in byes for y in seasons):
        try:
            by = collections.defaultdict(lambda: collections.defaultdict(set))
            for r in csv.DictReader(io.StringIO(http('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv').decode('utf-8'))):
                if r['game_type'] == 'REG' and int(r['season']) in seasons:
                    by[int(r['season'])][r['home_team']].add(int(r['week'])); by[int(r['season'])][r['away_team']].add(int(r['week']))
            for y, tm in by.items():
                last = max(max(v) for v in tm.values())
                byes[str(y)] = {t: next((w for w in range(1, last + 1) if w not in wk), None) for t, wk in tm.items() if len(wk) < last}
            jdump(os.path.join(CACHE, 'pl_byes.json'), byes)
        except Exception as e:
            print('schedule: %s' % e, file=sys.stderr)
    NFLV = {'LAR': 'LA', 'JAC': 'JAX', 'WSH': 'WAS'}
    def bye_of(pid, y):
        v = db.get(pid) or {}
        if v.get('position') == 'DEF' or pid.isalpha():
            t = NFLV.get(pid, pid)
        else:
            tm = pteams.get(y) or {}
            g = gid(pid)
            t = (tm.get('g') or {}).get(g) if g else None
            if not t:
                t = (tm.get('n') or {}).get('%s|%s' % (re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', (pname(pid) or '').lower())), v.get('position')))
        return (byes.get(str(y)) or {}).get(NFLV.get(t, t)) if t else None
    # a bye week is not a week he was benched: weeks his team had no game come off the weeks rostered (unless a manager started him anyway)
    for pid, pl in P.items():
        for (m, y), arr in pl['own'].items():
            bw = bye_of(pid, y)
            if bw and arr[bw - 1] == 'b':
                pl['mgr'][m][0] -= 1
    INJF = {}; TMF = {}
    # same rules as the injury tab: inactive for an injury or illness is ruled out, and a bye week inside one injury stretch extends it
    for pid, pl in P.items():
        for y in seasons:
            ent = (INJF.setdefault(y, (jload(os.path.join(HUB, 'data', 'inj', '%d.json' % y), {}) or {}).get('p', {}))).get(pid)
            if not ent:
                continue
            ex = lambda z: re.sub(r'(\d+)(\D)', lambda mm: mm.group(2) * int(mm.group(1)), z or '')
            wk, bs = list(ex(ent[0])), ex(ent[2])
            bd = lambda i: (ent[1][ord(bs[i]) - 97] if i < len(bs) and bs[i] != '.' and ord(bs[i]) - 97 < len(ent[1]) else '')
            for i, ch in enumerate(wk):
                if ch == 'I' and bd(i) and not bd(i).startswith('~'):
                    wk[i] = 'O'
            bw = bye_of(pid, y)
            if bw and 0 < bw - 1 < len(wk) - 1:
                j = bw - 1
                if wk[j] == '.' and wk[j - 1] in 'RPSO' and wk[j + 1] in 'RPSO' and bd(j - 1) == bd(j + 1):
                    wk[j] = wk[j - 1]
                    bs = bs[:j] + bs[j - 1] + bs[j + 1:]
            for i, ch in enumerate(wk):
                if ch in 'RPSO' and not bd(i).startswith('~') and i + 1 != bw and any(yy == y and len(arr) > i and arr[i] != '-' for (m, yy), arr in pl['own'].items()):
                    pl.setdefault('outwk', collections.defaultdict(set))[y].add(i + 1)
    # points on the bench while healthy: weeks he sat on a roster, was not ruled out / on IR and his team was not on a bye
    for pid, pl in P.items():
        bm = {}
        bq = [0.0, 0]   # benched while listed Questionable / Doubtful: kept out of the healthy numbers
        for m, y, w, pts in pl.get('bp', []):
            if w in ((pl.get('outwk') or {}).get(y) or ()) or bye_of(pid, y) == w:
                continue
            ent = (INJF.setdefault(y, (jload(os.path.join(HUB, 'data', 'inj', '%d.json' % y), {}) or {}).get('p', {}))).get(pid)
            ws = re.sub(r'(\d+)(\D)', lambda mm: mm.group(2) * int(mm.group(1)), ent[0] or '') if ent else ''
            if 0 < w <= len(ws) and ws[w - 1] in 'QD':
                bq[0] += pts; bq[1] += 1
                continue
            e = bm.setdefault(m, [0.0, 0]); e[0] += pts; e[1] += 1
        pl['bh'] = bm; pl['bq'] = bq
        # what he was out with, for the week-by-week tooltip: the injury named on the report / roster status feed
        ob = {}
        for y, ws in (pl.get('outwk') or {}).items():
            ent = (INJF.setdefault(y, (jload(os.path.join(HUB, 'data', 'inj', '%d.json' % y), {}) or {}).get('p', {}))).get(pid)
            if not ent:
                continue
            bs = re.sub(r'(\d+)(\D)', lambda mm: mm.group(2) * int(mm.group(1)), ent[2] or '')
            for w in ws:
                c = bs[w - 1] if 0 < w <= len(bs) else '.'
                b = ent[1][ord(c) - 97] if c != '.' and ord(c) - 97 < len(ent[1]) else ''
                if b:   # a non-injury reason (suspension, personal) is named without the marker
                    ob.setdefault(str(y), {})[str(w)] = b.lstrip('~')
        pl['ob'] = ob
    # ------------------------------------------------------------------ write
    def latest_team(pid):
        v = db.get(pid) or {}
        return v.get('team') or None
    cols = ['id', 'name', 'pos', 'team', 'college', 'owners', 'startedBy', 'wkRost', 'wkStart', 'startPct', 'pts', 'ppg', 'adds', 'drops', 'trades', 'fab', 'drafts', 'spent', 'maxBid', 'titles', 'finals', 'plays', 'shotguns', 'injOut', 'startedOut', 'first', 'last', 'best', 'wins', 'losses', 'sackos', 'mg']
    mgrs = sorted({m for y in rosters.values() for m in y.values()} | {p['m'] for p in picks if p['m']}); MI = {m: i for i, m in enumerate(mgrs)}

    def per_mgr(pl):   # [manager, weeks rostered, weeks started, points, adds, drops, trades, FAB, times drafted, $ spent, titles, top plays, shotguns] for each manager who owned him
        out = {}
        def g(m):
            return out.setdefault(m, [MI[m], 0, 0, 0.0, 0, 0, 0, 0, 0, 0.0, 0, 0, 0, 0, 0, 0])
        for m, a in pl['mgr'].items():
            e = g(m); e[1], e[2], e[3], e[13], e[14] = a[0], a[1], r1(a[2]), a[4], a[5]
        for y, w, ty, m, other, bid, *_x in pl['tx']:
            if m is None:
                continue
            e = g(m)
            if ty == 'add':
                e[4] += 1; e[7] += bid or 0
            elif ty == 'drop':
                e[5] += 1
            else:
                e[6] += 1
                if other:
                    g(other)[6] += 1
        for d in pl['dr']:
            e = g(d[1]); e[8] += 1; e[9] += d[2]
        for c in pl['ch']:
            g(c[1])[10] += 1
        for c in pl['fn']:
            g(c[1])[15] += 1
        for t in pl['tp']:
            if t.get('by'):
                g(t['by'])[11] += 1
        for sg in pl['sg']:
            if sg[2]:
                g(sg[2])[12] += 1
        return sorted(out.values())
    rows, shards = [], collections.defaultdict(dict)
    for pid, pl in P.items():
        started = len(pl['games']) > 0
        if not started and not pl['dr'] and not pl['ch'] and not pl['sk']:
            continue
        meta = pl.get('draft_meta') or {}
        v = db.get(pid) or {}
        name = pname(pid) or meta.get('name') or pid
        pos = v.get('position') if v.get('position') in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF') else (meta.get('pos') or v.get('position') or '?')
        wkR = sum(a[0] for a in pl['mgr'].values()); wkS = sum(a[1] for a in pl['mgr'].values()); pts = sum(a[2] for a in pl['mgr'].values())
        ys = sorted({y for y, *_ in pl['dr']} | {y for (_, y) in pl['own']})
        best = max((g[0] for g in pl['games']), default=None)
        inj = pl['inj']
        rows.append([pid, name, pos, latest_team(pid) if pos != 'DEF' else pid, (college.get(pid) or meta.get('college') or None) if pos != 'DEF' else None, len(pl['owners']), len(pl['starters']), wkR, wkS,
                     round(100 * wkS / wkR) if wkR else None, r1(pts), r1(pts / wkS) if wkS else None, pl['adds'], pl['drops'], pl['trades'], pl['fab'], len(pl['dr']), r1(sum(d[2] for d in pl['dr']), 0),
                     r1(max((d[2] for d in pl['dr']), default=0), 0) or None, len(pl['ch']), len(pl['fn']), len(pl['tp']), len(pl['sg']), inj['O'] + inj['OS'], inj['OS'], ys[0] if ys else None, ys[-1] if ys else None, r1(best), sum(a[4] for a in pl['mgr'].values()), sum(a[5] for a in pl['mgr'].values()), len(pl['sk']), per_mgr(pl)])
        own = sorted([[m, y, ''.join(arr).rstrip('-')] for (m, y), arr in pl['own'].items()], key=lambda x: (x[1], x[0]))
        mgr = sorted([[m, a[0], a[1], r1(a[2]), r1(a[3]), a[4], a[5], r1((pl['bh'].get(m) or [0, 0])[0]), (pl['bh'].get(m) or [0, 0])[1]] for m, a in pl['mgr'].items()], key=lambda x: (-x[2], -x[1], x[0]))
        games = sorted(pl['games'], key=lambda g: -g[0])[:5]
        tp = sorted(pl['tp'], key=lambda p: -(p['swing'] or 0))[:8]
        wt = {}   # the NFL team he was on each week (nflverse weekly rosters via build_injury_history.py): {season: 'KC9BUF9'}
        for y in sorted({o[1] for o in own}):
            t = TMF.setdefault(y, (jload(os.path.join(HUB, 'data', 'inj', '%d.json' % y), {}) or {}).get('tm', {})).get(pid)
            if t: wt[str(y)] = t
        det = {'bye': {str(y): bye_of(pid, y) for y in sorted({o[1] for o in own}) if bye_of(pid, y)}, 'wt': wt, 'own': own, 'mgr': mgr, 'tx': sorted(pl['tx'], key=lambda t: (t[0], t[1])), 'dr': sorted(pl['dr']), 'ch': sorted(pl['ch']), 'sk': sorted(pl['sk']), 'fn': sorted(pl['fn']), 'tp': tp, 'sg': sorted(pl['sg']), 'out': {str(y): sorted(ws) for y, ws in (pl.get('outwk') or {}).items()}, 'ob': pl.get('ob') or {}, 'wp': {str(y): [r1(v.get(w)) if w in v else None for w in range(1, max(v) + 1)] for y, v in (pl.get('wp') or {}).items()},
               'best': [[r1(g[0]), g[1], g[2], g[3], g[4], g[5]] for g in games], 'tpn': len(pl['tp']),
               'inj': {'O': inj['O'], 'OS': inj['OS'], 'D': inj['D'], 'DS': inj['DS'], 'Q': inj['Q'], 'QS': inj['QS'], 'types': pl['injtypes'].most_common(4),
                       'ppgBQ': r1(pl['bq'][0] / pl['bq'][1]) if pl['bq'][1] else None, 'nBQ': pl['bq'][1], 'ppgQ': r1(sum(pl['sp_q']) / len(pl['sp_q'])) if pl['sp_q'] else None, 'nQ': len(pl['sp_q']), 'ppgOk': r1(sum(pl['sp_ok']) / len(pl['sp_ok'])) if pl['sp_ok'] else None, 'nOk': len(pl['sp_ok'])}}
        shards[zlib.crc32(pid.encode()) % SHARDS][pid] = det
    rows.sort(key=lambda r: (-(r[10] or 0), r[1]))
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.startswith('d') and f.endswith('.json'):
            os.remove(os.path.join(OUT, f))
    for k, v in shards.items():
        jdump(os.path.join(OUT, 'd%d.json' % k), v)
    jdump(os.path.join(OUT, 'index.json'), {'schema': 1, 'season': cur, 'shards': SHARDS, 'cols': cols, 'managers': mgrs, 'seasons': seasons, 'rows': rows,
                                            'through': {str(y): min(max(MU.get(y, {1: 0})), final_week.get(y, 17)) for y in seasons}})
    print('players: %d rows, %d shards' % (len(rows), len(shards)))


if __name__ == '__main__':
    main()
