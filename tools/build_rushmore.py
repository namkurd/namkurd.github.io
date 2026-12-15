#!/usr/bin/env python3
"""Builds data/rushmore.json: the lifetime Mount Rushmore standings, for the Home screen.

Every Mount Rushmore vote is a post "Episode N Mount Rushmore: <topic>" in #mountrushmore; when voting closes, a reply in its thread reads
"Voting is closed. ... Winner: Aidan (guest)" or "Winners: Steven and Jake (guest) - it's a tie ...". This reads those replies (SLACK_BOT_TOKEN,
like the comment of the week) and tallies a win per winner. The hosts are Steven and Kit; every other winner counts as a guest.

    python3 tools/build_rushmore.py        # needs SLACK_BOT_TOKEN; without it the file is left as it is
    python3 tools/build_rushmore.py --test # runs the parser on sample posts

The file keeps every episode it has ever seen (a post that has scrolled out of reach is not forgotten), so it only grows.
"""
import datetime as dt, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HUB = os.path.dirname(HERE)
sys.path.insert(0, HERE)
CHANNEL = 'C0CJXBMAYHM'
HOSTS = ['Steven', 'Kit']
OUT = os.path.join(HUB, 'data', 'rushmore.json')


def parse_result(text):
    """-> [{'name', 'guest'}] for a closing post, [] if nobody won, None if it is not a closing post."""
    t = (text or '').replace('*', '')
    if 'voting is closed' not in t.lower():
        return None
    m = re.search(r'^\s*Winners?:\s*(.+)$', t, re.M | re.I)
    if not m:
        return []
    line = re.split(r'\s[–—-]\s|\.\s|\.$', m.group(1))[0]   # "Steven and Jake (guest) - it's a tie" -> "Steven and Jake (guest)"
    out = []
    for part in re.split(r',|\band\b|&', line):
        nm = re.sub(r'\((?:guest|host)\)', '', part, flags=re.I).strip(' .')
        if nm:
            out.append({'name': nm, 'guest': bool(re.search(r'\(guest\)', part, re.I)) and nm not in HOSTS})
    return out


def tally(episodes):
    wins = {}
    for e in episodes:
        for w in e['winners']:
            wins[w['name']] = wins.get(w['name'], 0) + 1
    rows = [{'name': n, 'wins': c, 'host': n in HOSTS} for n, c in wins.items()]
    rows.sort(key=lambda r: (-r['wins'], r['name']))
    return rows, sum(r['wins'] for r in rows if r['host']), sum(r['wins'] for r in rows if not r['host'])


def fetch(token):
    import build_slack, time as _t
    sl = build_slack.Slack(token)
    found = {}
    for m in sl.pages('conversations.history', 'messages', channel=CHANNEL, oldest='0', limit=200):
        mt = re.match(r'^\s*Episode (\d+) Mount Rushmore: (.+?)\s*(?:\n|\*Sent using\*|$)', m.get('text') or '')
        if not mt or (m.get('thread_ts') and m.get('thread_ts') != m.get('ts')):
            continue
        res = None
        for r in sl.pages('conversations.replies', 'messages', channel=CHANNEL, ts=m['ts'], limit=200):
            got = parse_result(r.get('text'))
            if got is not None:
                res = got   # the last closing post wins
        if res is not None:
            found[int(mt.group(1))] = {'ep': int(mt.group(1)), 'topic': mt.group(2).strip(), 'winners': res}
    return found


def main():
    if '--test' in sys.argv:
        print(parse_result('Voting is closed. Episode 53 Mount Rushmore: X\n\nWinner: Aidan (guest)\n\nVote counts:'))
        print(parse_result("Voting is closed. Episode 52\n\nWinners: Steven and Jake (guest) – it's a tie, so each gets a win.\n"))
        print(parse_result('Winner: nobody'))
        return
    try:
        old = json.load(open(OUT, encoding='utf-8'))
    except Exception:
        old = {'episodes': []}
    eps = {e['ep']: e for e in old.get('episodes', [])}
    token = os.environ.get('SLACK_BOT_TOKEN')
    if token:
        try:
            eps.update(fetch(token))
        except Exception as e:
            print('rushmore: %s' % e, file=sys.stderr)
    episodes = sorted(eps.values(), key=lambda e: e['ep'])
    rows, hw, gw = tally(episodes)
    out = {'hosts': HOSTS, 'episodes': episodes, 'standings': rows, 'hostWins': hw, 'guestWins': gw}
    if out == {k: old.get(k) for k in out}:
        print('rushmore: no change'); return
    out['generatedAt'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    json.dump(out, open(OUT, 'w', encoding='utf-8'), indent=1, ensure_ascii=False); open(OUT, 'a').write('\n')
    print('rushmore: written (%d episodes)' % len(episodes))


if __name__ == '__main__':
    main()
