#!/usr/bin/env python3
"""Builds data/rushmore.json: the lifetime Mount Rushmore standings, for the Home screen.

Every Mount Rushmore vote is a post "Episode N Mount Rushmore: <topic>" in #mountrushmore; when voting closes, a reply in its thread reads
"Voting is closed. ... Winner: Aidan (guest)" or "Winners: Steven and Jake (guest) - it's a tie ...". This reads those replies (SLACK_BOT_TOKEN,
like the comment of the week) and tallies a win per winner. The hosts are Steven and Ankit ("Kit" in the posts); every other winner counts as a guest, except that Alex hosts in the
episodes where he drafted and Ankit did not (he fills in when Ankit is away), so his win in such an episode counts as a host win.

    python3 tools/build_rushmore.py        # needs SLACK_BOT_TOKEN; without it the file is left as it is
    python3 tools/build_rushmore.py --test # runs the parser on sample posts

The file keeps every episode it has ever seen (a post that has scrolled out of reach is not forgotten), so it only grows.
"""
import datetime as dt, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HUB = os.path.dirname(HERE)
sys.path.insert(0, HERE)
CHANNEL = 'C0CJXBMAYHM'
HOSTS = ['Steven', 'Ankit']
FILL_IN = ('Alex', 'Ankit')   # Alex hosts when he drafted and Ankit did not
ALIAS = {'Kit': 'Ankit'}
OUT = os.path.join(HUB, 'data', 'rushmore.json')
# the first two votes were closed in #podcast threads (not #mountrushmore), so they are listed here: Episode 49 (Joe, a guest) and Episode 50 (Steven and Kit tied)
BASE = [{'ep': 49, 'topic': 'All-Time Dumb Sports Plays', 'drafters': ['Ankit', 'Steven', 'Joe'], 'winners': [{'name': 'Joe', 'guest': True}]},
        {'ep': 50, 'topic': 'Numbers Between 1 and 100', 'drafters': ['Steven', 'Ankit', 'Alex'], 'winners': [{'name': 'Steven', 'guest': False}, {'name': 'Ankit', 'guest': False}]}]


def parse_result(text):
    """-> [{'name', 'guest'}] for a closing post, [] if nobody won, None if it is not a closing post."""
    t = (text or '').replace('*', '')
    if 'voting is closed' not in t.lower():
        return None
    m = re.search(r'^[ \t]*(?::[a-z_0-9+-]+:[ \t]*)*Winners?:\s*(.+)$', t, re.M | re.I)   # (the closing post may lead the line with an emoji: ":trophy: Winner: Joe (guest) - ...")
    if not m:
        return []
    line = re.split(r'\s[–—-]\s|\.\s|\.$', m.group(1))[0]   # "Steven and Jake (guest) - it's a tie" -> "Steven and Jake (guest)"
    out = []
    for part in re.split(r',|\band\b|&', line):
        nm = re.sub(r'\((?:guest|host)\)', '', part, flags=re.I).strip(' .')
        if nm:
            out.append({'name': nm, 'guest': bool(re.search(r'\(guest\)', part, re.I)) and nm not in HOSTS})
    return out


def drafters(text):
    """The names in a picks post ("1\ufe0f\u20e3 Alex" / ":one: Alex" ...), in order."""
    out = []
    for m in re.finditer(r'(?:^|\n)\s*\**\s*(?::(?:one|two|three|four|five|six):|\d\ufe0f?\u20e3)\s*\**\s*([A-Z][A-Za-z\'.-]+)', (text or '')):
        out.append(ALIAS.get(m.group(1), m.group(1)))
    return out


def host_flags(winners, drafted):
    sub, away = FILL_IN
    hosting = {sub} if (sub in drafted and away not in drafted) else set()
    return [dict(w, guest=not (w['name'] in HOSTS or w['name'] in hosting)) for w in winners]


def tally(episodes):
    wins = {}
    for e in episodes:
        for w in e['winners']:
            r = wins.setdefault(w['name'], {'name': w['name'], 'wins': 0, 'hostWins': 0})
            r['wins'] += 1
            r['hostWins'] += 0 if w.get('guest') else 1
    rows = [dict(r, host=r['hostWins'] * 2 >= r['wins']) for r in wins.values()]
    rows.sort(key=lambda r: (-r['wins'], r['name']))
    return rows, sum(r['hostWins'] for r in rows), sum(r['wins'] - r['hostWins'] for r in rows)


def fetch(token):
    import build_slack
    sl = build_slack.Slack(token)
    found = {}
    for m in sl.pages('conversations.history', 'messages', channel=CHANNEL, oldest='0', limit=200):
        mt = re.match(r'^\s*Episode (\d+) Mount Rushmore: (.+?)\s*(?:\n|\*Sent using\*|$)', m.get('text') or '')
        if not mt or (m.get('thread_ts') and m.get('thread_ts') != m.get('ts')):
            continue
        res, drafted = None, []
        for r in sl.pages('conversations.replies', 'messages', channel=CHANNEL, ts=m['ts'], limit=200):
            got = parse_result(r.get('text'))
            if got is not None:
                res = got   # the last closing post wins
            elif not drafted:
                drafted = drafters(r.get('text'))
        if res is not None:
            res = [dict(w, name=ALIAS.get(w['name'], w['name'])) for w in res]
            found[int(mt.group(1))] = {'ep': int(mt.group(1)), 'topic': mt.group(2).strip(), 'drafters': drafted, 'winners': host_flags(res, drafted)}
    return found


def main():
    if '--test' in sys.argv:
        print(parse_result('Voting is closed. Episode 53 Mount Rushmore: X\n\nWinner: Aidan (guest)\n\nVote counts:'))
        print(parse_result("Voting is closed. Episode 52\n\nWinners: Steven and Jake (guest) – it's a tie, so each gets a win.\n"))
        print(parse_result('Winner: nobody'))
        print(drafters('Vote\n\n:one: Alex\n\u2022 x\n\n2\ufe0f\u20e3 Steven\n\n**3\ufe0f\u20e3 Aidan (guest)**'), host_flags([{'name': 'Alex', 'guest': False}], ['Alex', 'Steven']), host_flags([{'name': 'Alex', 'guest': False}], ['Alex', 'Ankit']))
        return
    try:
        old = json.load(open(OUT, encoding='utf-8'))
    except Exception:
        old = {'episodes': []}
    eps = {e['ep']: e for e in BASE}
    eps.update({e['ep']: e for e in old.get('episodes', [])})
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
