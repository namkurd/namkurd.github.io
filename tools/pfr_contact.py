"""Contact on each play, from Pro Football Reference's charting (nflverse pfr_advstats).

PFR charts, per player per game: a runner's yards before contact and after contact, his broken tackles (running and
after the catch), and each defender's missed tackles. It does not say which play each one happened on, so they are
laid on that game's plays the way the numbers fit best:

- yards before contact: short runs are all before contact; longer runs reach a shared cap, then go on after contact.
  The cap is solved so the game's total is PFR's exactly (a runner with 30 yards before contact on 10 carries, one
  of them a 40-yard run, gets contact at about 3 yards on the long one, not at 30).
- broken tackles: on his carries and catches with the most yards after contact.
- missed tackles: each defender's misses on the plays where the opponent broke a tackle or made the most after
  contact, at most three names a play and never the same man twice on one play.

alloc(rows, fetch, season) -> {(game_id, play_id): {'ybc': yards, 'bt': count, 'mt': ['F.Last', ...]}}
A play nobody charted gets nothing, and the replay falls back to the player's ratings.
"""
import re

SUF = re.compile(r'[\s.]+(sr|jr|ii|iii|iv|v)\.?$', re.I)


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def key(name):
    """'Amon-Ra St. Brown' and 'A.St. Brown' both become 'astbrown'."""
    n = SUF.sub('', (name or '').strip())
    if '.' in n.split(' ')[0] and len(n.split('.')[0]) <= 2:   # already 'F.Last'
        f, rest = n.split('.', 1)
    else:
        p = n.split()
        if len(p) < 2:
            return ''.join(ch for ch in n.lower() if ch.isalnum())
        f, rest = p[0], ' '.join(p[1:])
    return (f[:1] + ''.join(ch for ch in rest if ch.isalnum())).lower()


def short(name):
    """'Blake Cashman' -> 'B.Cashman' (the play-by-play's spelling)."""
    n = SUF.sub('', (name or '').strip()); p = n.split()
    return (p[0][0] + '.' + ' '.join(p[1:])) if len(p) > 1 else n


def _cap(ys, total):
    """the k with sum(min(y, k)) == total over the positive runs (losses are all before contact)."""
    pos = [y for y in ys if y > 0]; neg = sum(y for y in ys if y <= 0); want = total - neg
    if not pos or want <= 0:
        return 0.0
    if want >= sum(pos):
        return max(pos)
    lo, hi = 0.0, max(pos)
    for _ in range(40):
        mid = (lo + hi) / 2
        if sum(min(y, mid) for y in pos) < want: lo = mid
        else: hi = mid
    return (lo + hi) / 2


def alloc(rows, fetch, ssn):
    rush, rec, dfn = {}, {}, {}
    for r in fetch('pfr_advstats/advstats_week_rush_%d.csv' % ssn) or []:
        rush[(r['game_id'], key(r['pfr_player_name']))] = (_num(r.get('carries')) or 0, _num(r.get('rushing_yards_before_contact')), int(_num(r.get('rushing_broken_tackles')) or 0))
    for r in fetch('pfr_advstats/advstats_week_rec_%d.csv' % ssn) or []:
        rec[(r['game_id'], key(r['pfr_player_name']))] = int(_num(r.get('receiving_broken_tackles')) or 0)
    for r in fetch('pfr_advstats/advstats_week_def_%d.csv' % ssn) or []:
        m = int(_num(r.get('def_missed_tackles')) or 0)
        if m: dfn.setdefault((r['game_id'], r['team']), []).append((short(r['pfr_player_name']), m))
    out = {}
    runs, cats = {}, {}
    for r in rows:
        if r.get('season_type') != 'REG' or not r.get('game_id'): continue
        y = _num(r.get('yards_gained'))
        if y is None: continue
        if r.get('rush_attempt') == '1' and r.get('rusher_player_name'):
            runs.setdefault((r['game_id'], key(r['rusher_player_name'])), []).append((r['play_id'], y, r['defteam']))
        elif r.get('complete_pass') == '1' and r.get('receiver_player_name'):
            cats.setdefault((r['game_id'], key(r['receiver_player_name'])), []).append((r['play_id'], _num(r.get('yards_after_catch')) or 0, r['defteam']))
    after = {}   # (game, defense) -> [(play_id, yards after contact, broke)] the plays a defender could have missed on
    for (g, k), lst in runs.items():
        car, ybc, bt = rush.get((g, k), (0, None, 0))
        if ybc is not None:
            cap = _cap([y for _, y, _ in lst], ybc)
            for pid, y, _ in lst:
                out.setdefault((g, pid), {})['ybc'] = round(y if y <= 0 else min(y, cap), 1)
        best = sorted(lst, key=lambda z: -(z[1] - out.get((g, z[0]), {}).get('ybc', z[1] * .55)))
        best = [z for z in best if z[1] >= 3]
        for i in range(bt):
            if not best: break
            z = best[i % len(best)]; o = out.setdefault((g, z[0]), {}); o['bt'] = o.get('bt', 0) + 1
        for pid, y, d in lst:
            o = out.get((g, pid), {}); after.setdefault((g, d), []).append((pid, y - o.get('ybc', y * .55), o.get('bt', 0)))
    for (g, k), lst in cats.items():
        bt = rec.get((g, k), 0); best = [z for z in sorted(lst, key=lambda z: -z[1]) if z[1] >= 3]
        for i in range(bt):
            if not best: break
            z = best[i % len(best)]; o = out.setdefault((g, z[0]), {}); o['bt'] = o.get('bt', 0) + 1
        for pid, yac, d in lst:
            after.setdefault((g, d), []).append((pid, yac, out.get((g, pid), {}).get('bt', 0)))
    for (g, d), ms in dfn.items():
        cand = [c for c in after.get((g, d), []) if c[2] or c[1] >= 2]
        if not cand: continue
        names = {}
        for nm, m in sorted(ms, key=lambda z: -z[1]):
            for _ in range(m):
                pick = max((c for c in cand if nm not in names.get(c[0], []) and len(names.get(c[0], [])) < 3),
                           key=lambda c: (c[2] * 8 + c[1]) / (1 + 1.5 * len(names.get(c[0], []))), default=None)
                if pick is None: break
                names.setdefault(pick[0], []).append(nm)
        for pid, nl in names.items():
            out.setdefault((g, pid), {})['mt'] = nl
    return out
