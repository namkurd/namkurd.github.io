#!/usr/bin/env python3
"""Builds shotguns.json: this season's Shotguns, by manager, for the Home screen.

A Shotgun is a score of 0 or less from a non-defense starter who took the field and was not ruled out in the game (the Record Book's definition).
Ruled out in his game means: a starting QB whose backup's points the league credited (Rumble Central's QB-injury adjustment, confirmed or likely), or
any starter Sleeper marked Out/IR/PUP before the 2nd half of his own game (Rumble Central's live_injury_captures.json, logged during games from week 9
on), or a hand entry in Rumble Central's injury_overrides.json. A ruling that came once the 2nd half had started still leaves it a Shotgun. The Record Book already
works them out for every finished week (data/cache/facts.json: per team, per week, `shot` = [[player id, points]]; names.json gives the
players), so this reads that cache instead of repeating the rules.

    python3 tools/build_shotguns.py                  # the Record Book's cache from raw.githubusercontent.com
    python3 tools/build_shotguns.py --src /path      # /path/Recordbook/data/cache/{facts,names}.json (for testing)

Who has served their punishment is kept in data/shotguns_done.json: {"keys": ["2026-8-4881-9", ...], "seasons": [2025]} (keys are season-week-player id-roster id;
a season listed under "seasons" was served in full). Shotguns before 2025 carried no punishment, so they are never owed or served.
Each Shotgun carries `done` from it; the Home screen does not show it yet.
If the cache can't be read the previous shotguns.json is kept.
"""
import argparse, datetime as dt, json, os, sys, urllib.request

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RB_RAW = 'https://raw.githubusercontent.com/namkurd/Recordbook/%s/data/cache/%s'
RB_BRANCH = 'claude/initial-build'      # the Record Book's published branch
RC_RAW = 'https://raw.githubusercontent.com/namkurd/SleeperLiveRumbles/main/%s'   # this season's QB-injury adjustments and in-game injury log


def load(path):
    return json.load(open(os.path.join(HUB, path), encoding='utf-8'))


def fetch(name, src):
    if src:
        return json.load(open(os.path.join(src, 'Recordbook', 'data', 'cache', name), encoding='utf-8'))
    req = urllib.request.Request(RB_RAW % (RB_BRANCH, name), headers={'User-Agent': 'dtf-club-hub'})
    return json.load(urllib.request.urlopen(req, timeout=60))


def ruled_out(history, captures=None, overrides=None):
    """{(week, roster id, player id)}: starters ruled out in their game this season (see the module doc)."""
    out = {(int(e['week']), int(e['roster_id']), str(e['injured_qb']['player_id'])) for e in (history or {}).get('qb_adjustments') or []
           if e.get('confidence') in ('confirmed', 'likely') and e.get('injured_qb')}
    for e in (captures or {}).get('captures') or []:           # logged during games; only a ruling before the 2nd half exempts
        if e.get('player') and not e.get('second_half_started'):
            out.add((int(e['week']), int(e['roster_id']), str(e['player']['player_id'])))
    for e in (overrides or {}).get('ruled_out') or []:         # hand entries always do
        out.add((int(e['week']), int(e['roster_id']), str(e['player_id'])))
    return out


def fetch_rc(name, src):
    if src:
        return json.load(open(os.path.join(src, 'SleeperLiveRumbles', name), encoding='utf-8'))
    req = urllib.request.Request(RC_RAW % name, headers={'User-Agent': 'dtf-club-hub'})
    return json.load(urllib.request.urlopen(req, timeout=60))


def short(name):
    parts = (name or '').split()
    return parts[0][0] + '. ' + ' '.join(parts[1:]) if len(parts) >= 2 else name or ''


class Done(set):
    """Keys of served shotguns, plus whole seasons that were served in full (a key starts with its season)."""
    def __init__(self, keys=(), seasons=()):
        super().__init__(keys); self.seasons = {int(y) for y in seasons}
    def __contains__(self, k):
        return set.__contains__(self, k) or (isinstance(k, str) and k.split('-')[0].isdigit() and int(k.split('-')[0]) in self.seasons)


def playoff_rosters(league_id):
    """{week: {roster ids with a winners' bracket game that week}} for this season's playoff weeks. Only those teams can earn a Shotgun then:
    a team that is eliminated (or on a bye) has no game to lose, so its lineup's zeros do not count. {} if Sleeper can't be read."""
    try:
        import urllib.request
        ua = {'User-Agent': 'dtf-club-hub'}
        get = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers=ua), timeout=30))
        st = int((get('https://api.sleeper.app/v1/league/%s' % league_id).get('settings') or {}).get('playoff_week_start') or 0)
        if not st:
            return {}
        out = {}
        for m in get('https://api.sleeper.app/v1/league/%s/winners_bracket' % league_id) or []:
            if m.get('r') and m.get('t1') and m.get('t2') and m.get('p') in (None, 1):   # (a placement game, 3rd or 5th place, is for teams already out of it)
                out.setdefault(st + int(m['r']) - 1, set()).update((int(m['t1']), int(m['t2'])))
        last = max(out) if out else st
        for w in range(st, last + 1):
            out.setdefault(w, set())
        return out
    except Exception as e:
        print('playoff bracket unavailable (%s); counting every team' % e, file=sys.stderr); return {}


def build(facts, names, managers, season, done, out_qbs=frozenset(), alive=None):
    """-> shotguns.json content. managers: [{'name', 'roster_id', 'id'}]"""
    by_roster = {int(m['roster_id']): m for m in managers}
    rows = {rid: [] for rid in by_roster}
    through = 0
    for key, wk in facts['weeks'].items():
        s, w = (int(x) for x in key.split('-'))
        if s != season:
            continue
        through = max(through, w)
        for rid, t in wk['teams'].items():
            if int(rid) not in by_roster:
                continue
            if alive and w in alive and int(rid) not in alive[w]:        # the playoffs: eliminated or on a bye, no game, no Shotgun
                continue
            for pid, pts in t.get('shot') or []:
                if pid == '0' or (len(pid) <= 3 and pid.isalpha()):        # an empty slot / a defense
                    continue
                if (w, int(rid), pid) in out_qbs:        # ruled out in his game: no Shotgun
                    continue
                nm, pos = (names.get(pid) or [pid, ''])[:2]
                k = '%d-%d-%s-%s' % (season, w, pid, rid)
                rows[int(rid)].append({'week': w, 'player': short(nm), 'full': nm, 'pos': pos, 'pts': round(float(pts), 2), 'key': k, 'done': k in done})
    out = []
    for rid, shots in rows.items():
        shots.sort(key=lambda x: (x['week'], x['player']))
        m = by_roster[rid]
        out.append({'id': m['id'], 'name': m['name'], 'count': len(shots), 'shots': shots})
    out.sort(key=lambda x: (-x['count'], x['name']))
    return {'schema': 1, 'season': season, 'throughWeek': through, 'total': sum(x['count'] for x in out), 'managers': out,
            'generatedAt': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}


def build_all(facts, names, season, done, out_qbs, alive=None):
    """-> shotguns_all.json content: every season in the Record Book's cache, by roster id, for the Shotguns tab in FAB & Sit/Start (which joins the
    roster ids to managers itself). Only this season has an in-game injury log, so only it gets the ruled-out exemption."""
    seasons = {}
    for key, wk in facts['weeks'].items():
        s, w = (int(x) for x in key.split('-'))
        sx = seasons.setdefault(str(s), {'through': 0, 'rosters': {}})
        sx['through'] = max(sx['through'], w)
        for rid, t in wk['teams'].items():
            if s == season and alive and w in alive and int(rid) not in alive[w]:
                continue
            for pid, pts in t.get('shot') or []:
                if pid == '0' or (len(pid) <= 3 and pid.isalpha()):
                    continue
                if s == season and (w, int(rid), pid) in out_qbs:
                    continue
                nm, pos = (names.get(pid) or [pid, ''])[:2]
                k = '%d-%d-%s-%s' % (s, w, pid, rid)
                sx['rosters'].setdefault(str(int(rid)), []).append({'week': w, 'player': short(nm), 'full': nm, 'pos': pos, 'pts': round(float(pts), 2), 'done': k in done})
    for sx in seasons.values():
        for shots in sx['rosters'].values():
            shots.sort(key=lambda x: (x['week'], x['player']))
    return {'schema': 1, 'season': season, 'seasons': seasons, 'generatedAt': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}


def write_if_changed(path, out, label):
    try:
        old = json.load(open(path, encoding='utf-8'))
        strip = lambda o: {k: v for k, v in o.items() if k != 'generatedAt'}
        if strip(old) == strip(out):
            print('%s: no change' % label); return False
    except Exception:
        pass
    json.dump(out, open(path, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); open(path, 'a').write('\n')
    return True


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--src'); args = ap.parse_args()
    try:
        league = load('league.json'); managers = load('managers.json')['managers']
        season = int(league.get('season') or load('managers.json')['season'])
        try:
            dj = load('data/shotguns_done.json'); done = Done(dj.get('keys') or [], dj.get('seasons') or [])
        except Exception:
            done = set()
        try:
            def soft(name):
                try: return fetch_rc(name, args.src)
                except Exception: return {}
            out_qbs = ruled_out(fetch_rc('rumbles_history.json', args.src), soft('live_injury_captures.json'), soft('injury_overrides.json'))
        except Exception as e:
            print('injury data unavailable (%s); counting every 0-or-less starter who played' % e, file=sys.stderr); out_qbs = frozenset()
        facts, names = fetch('facts.json', args.src), fetch('names.json', args.src)
        alive = playoff_rosters(league.get('league_id')) if league.get('league_id') else {}
        out = build(facts, names, managers, season, done, out_qbs, alive)
        if write_if_changed(os.path.join(HUB, 'shotguns_all.json'), build_all(facts, names, season, done, out_qbs, alive), 'shotguns_all'):
            print('shotguns_all: written')
    except Exception as e:
        print('shotguns: %s; keeping shotguns.json' % e, file=sys.stderr); return
    path = os.path.join(HUB, 'shotguns.json')
    try:
        old = json.load(open(path, encoding='utf-8'))
        strip = lambda o: {k: v for k, v in o.items() if k != 'generatedAt'}
        if strip(old) == strip(out):
            print('shotguns: no change'); return
    except Exception:
        pass
    json.dump(out, open(path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False); open(path, 'a').write('\n')
    print('shotguns: %d this season, through week %d' % (out['total'], out['throughWeek']))


if __name__ == '__main__':
    main()
