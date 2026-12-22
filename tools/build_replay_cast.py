"""The Rum Bowl Replay launcher's parade: the league's best real players by Madden overall, with each one's team, jersey number,
skin tone, build and hand-kept look, so the runners on the title screen are modelled on real players.
Reads data/ratings.json, data/players_slim.json, data/skin.json, data/builds.json, data/looks.json; writes data/replay_cast.json.
Run it again after trades or a ratings import:  python3 tools/build_replay_cast.py"""
import json, os
HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(n):
    with open(os.path.join(HUB, 'data', n)) as f: return json.load(f)
def main():
    rt, sl, sk, bd, lk = load('ratings.json'), load('players_slim.json'), load('skin.json'), load('builds.json'), load('looks.json')
    out = []
    for pos, n in (('QB', 6), ('RB', 8), ('WR', 9), ('TE', 5)):
        c = [(v.get('ovr', 0), k) for k, v in rt.items() if k in sl and (sl[k] or {}).get('position') == pos and sl[k].get('team') and sl[k].get('number') is not None and k in sk and v.get('ovr')]
        for _, k in sorted(c, reverse=True)[:n]:
            p = sl[k]; nm = p.get('full_name') or ''; b = bd.get(k) or [None, None]
            e = {'id': k, 'name': nm, 'last': p.get('last_name') or nm.split(' ')[-1], 'team': p['team'], 'no': p['number'], 'pos': pos.lower(), 'skin': sk[k], 'ht': b[0], 'wt': b[1]}
            if nm.lower() in lk: e['look'] = lk[nm.lower()]
            out.append(e)
    with open(os.path.join(HUB, 'data', 'replay_cast.json'), 'w') as f: json.dump(out, f, separators=(',', ':'))
    print('replay cast: %d players' % len(out))
if __name__ == '__main__': main()
