#!/usr/bin/env python3
"""data/avail.json: the Profile tab's Availability bar. {sleeper_id: [games played, games possible, games missed to injury, score 0-100, percentile 0-99]}
Window: his NFL seasons from 2016 on (from his rookie year if later). Games played: Sleeper's season stats (games active). Possible: 16 a season before 2021, 17 from then, the weeks played so far this season minus a bye.
Missed to injury: IR / PUP / suspended / Out / inactive with an injury, from data/inj (the same count as the Injuries tab).
Score = half games played over possible, half the share not lost to injury. Percentile among the QB/RB/WR/TE on the Players page with at least eight possible games.

    python3 tools/build_avail.py"""
import json, os, urllib.request, re

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'avail.json')
FIRST = 2016


def get(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rumble-hub'}), timeout=120))


def unrle(z): return re.sub(r'(\d+)(\D)', lambda m: m.group(2) * int(m.group(1)), z or '')


def main():
    idx = json.load(open(os.path.join(HUB, 'data', 'players', 'index.json')))
    through = {int(k): v for k, v in idx['through'].items()}
    last = max(through)
    bios = json.load(open(os.path.join(HUB, 'data', 'player_bios.json')))
    rows = {r[0]: r for r in idx['rows'] if r[2] in ('QB', 'RB', 'WR', 'TE')}
    gp, inj = {}, {}
    for y in range(FIRST, last + 1):
        st = get('https://api.sleeper.app/v1/stats/nfl/regular/%d' % y)
        gp[y] = {k: max(v.get('gp') or 0, v.get('gms_active') or 0) for k, v in st.items() if v}
        fin = 16 if y < 2021 else 17
        try: p = json.load(open(os.path.join(HUB, 'data', 'inj', '%d.json' % y)))['p']
        except Exception: p = {}
        m = inj[y] = {}
        for pid, e in p.items():
            wk, bs, bl = unrle(e[0])[:fin], unrle(e[2]), e[1] or []
            n = 0
            for i, ch in enumerate(wk):
                name = bl[ord(bs[i]) - 97] if i < len(bs) and bs[i] not in ('.', '') and ord(bs[i]) - 97 < len(bl) else ''
                if ch in 'RPS' or (ch == 'O' and not name.startswith('~')) or (ch == 'I' and name and not name.startswith('~')): n += 1
            m[pid] = n
        print(y, len(gp[y]), 'players', len(m), 'injury records')
    out = {}
    for pid, r in rows.items():
        b = bios.get(pid) or []
        exp = b[4] if len(b) > 4 and b[4] is not None else None
        if exp is None: continue
        start = max(FIRST, last - int(exp))
        played = poss = missed = 0
        for y in range(start, last + 1):
            poss += (through[y] - 1 if y == last else (16 if y < 2021 else 17))
            played += gp[y].get(pid, 0); missed += inj[y].get(pid, 0)
        if poss < 8: continue
        sc = 100 * (0.5 * min(1, played / poss) + 0.5 * max(0, 1 - missed / poss))
        out[pid] = [int(played), int(poss), int(missed), round(sc, 1)]
    for pos in ('QB', 'RB', 'WR', 'TE'):
        pop = [v[3] for k, v in out.items() if rows[k][2] == pos]
        for k, v in out.items():
            if rows[k][2] == pos:
                v.append(min(99, int(round(100 * (sum(1 for x in pop if x < v[3]) + 0.5 * sum(1 for x in pop if x == v[3])) / len(pop)))))
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print('availability:', len(out), 'players')


if __name__ == '__main__': main()
