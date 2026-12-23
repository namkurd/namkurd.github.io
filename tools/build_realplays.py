#!/usr/bin/env python3
"""The real plays behind the recap's pixel replays: for each week of the season, every pass completion and run of 10+ yards (or a touchdown), and every
field goal try (keyed by the kicker, 'fg': 1, 'made'), with how
it really happened - the down and distance, the spot, shotgun or under center, play action, which side of the field, air yards, run gap, defenders in the box,
personnel and coverage where nflverse has charted them, and from FTN the starting hash, pistol, motion, no-huddle, trick plays and sneaks. Keyed by the Sleeper id of the receiver / rusher (and the passer).
Writes data/realplays/w<week>.json. From nflverse (play-by-play, FTN charting, participation).

    python3 tools/build_realplays.py [--season 2026]"""
import csv, gzip, io, json, os, re, sys, urllib.request, datetime as dt

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'realplays')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
FIX = {'LA': 'LAR', 'STL': 'LAR', 'SD': 'LAC', 'OAK': 'LV', 'WSH': 'WAS', 'JAC': 'JAX'}
SIDE = {'left': 'L', 'middle': 'M', 'right': 'R'}


def fetch(path, gz=False):
    try:
        raw = urllib.request.urlopen(urllib.request.Request(REL + path, headers={'User-Agent': 'rumble-hub'}), timeout=180).read()
    except Exception as e:
        print('skip', path, e); return None
    return csv.DictReader(io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(raw)) if gz else io.BytesIO(raw), encoding='utf-8'))


def num(v):
    try: return float(v)
    except Exception: return None


def main():
    stamp = os.path.join(OUT, '.stamp')
    if '--daily' in sys.argv and os.path.exists(stamp) and open(stamp).read().strip() == dt.date.today().isoformat() + '|v6':
        print('already built today'); return
    ssn = int(sys.argv[sys.argv.index('--season') + 1]) if '--season' in sys.argv else (dt.date.today().year if dt.date.today().month >= 9 else dt.date.today().year - 1)
    pbp = fetch('pbp/play_by_play_%d.csv.gz' % ssn, True)
    if pbp is None: sys.exit('no play-by-play yet')
    pbp = list(pbp)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pfr_contact
    CT = pfr_contact.alloc(pbp, fetch, ssn)   # PFR's contact charting laid on the plays: yards before contact, broken tackles, who missed
    part, ftn = {}, {}
    for r in fetch('pbp_participation/pbp_participation_%d.csv' % ssn) or []: part[(r['nflverse_game_id'], r['play_id'])] = r
    for r in fetch('ftn_charting/ftn_charting_%d.csv' % ssn) or []: ftn[(r['nflverse_game_id'], r['nflverse_play_id'])] = r
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    g2s = {m['gsis_id'].strip(): pid for pid, m in sl.items() if m and (m.get('gsis_id') or '').strip()}
    def nk(n, t): return ''.join(ch for ch in (n or '').lower() if ch.isalnum()) + '|' + (t or '')
    byname = {}
    for pid, m in sl.items():
        if m and m.get('team') and m.get('last_name') and m.get('first_name'):
            byname.setdefault(nk(m['first_name'][0] + m['last_name'], m['team']), pid)
            ln = re.sub(r'[\s.]+(sr|jr|ii|iii|iv|v)\.?$', '', m['last_name'].strip(), flags=re.I)   # 'Richardson Sr.' is 'A.Richardson' in the play-by-play
            if ln != m['last_name'].strip(): byname.setdefault(nk(m['first_name'][0] + ln, m['team']), pid)
    def sid(gsis, name, team):   # Sleeper id: by gsis id, else by first initial + last name on the team (some players have no gsis id on Sleeper)
        return g2s.get(gsis or '', '') or (byname.get(nk(name.replace('.', ''), FIX.get(team, team))) if name else '') or ''
    def score(r):   # the game score [home, away] as the snap came, and after the play
        home = r['posteam'] == r['home_team'] if r['posteam'] else True
        ps, ds = int(num(r['posteam_score']) or 0), int(num(r['defteam_score']) or 0)
        return [ps, ds] if home else [ds, ps], [int(num(r['total_home_score']) or 0), int(num(r['total_away_score']) or 0)]
    def extras(e, pa, fr):   # what FTN and the participation charting say about a play: play action, screen, blitzers, hash, shotgun/pistol, personnel, formation, coverage, the eleven on defense
        if fr:
            if fr['is_play_action'] == 'TRUE': e['pa'] = 1
            if fr['is_screen_pass'] == 'TRUE': e['screen'] = 1
            if fr['is_rpo'] == 'TRUE': e['rpo'] = 1
            if fr['n_blitzers']: e['bl'] = int(num(fr['n_blitzers']) or 0)
            if fr.get('n_pass_rushers'): e['nr'] = int(num(fr['n_pass_rushers']) or 0)   # how many came after the passer
            if fr.get('starting_hash') in ('L', 'M', 'R'): e['hash'] = fr['starting_hash']   # where the ball was spotted: left hash, middle, right hash
            if fr.get('qb_location') in ('S', 'U', 'P'): e['ql'] = fr['qb_location']   # shotgun, under center, pistol
            for f_, k_ in (('is_motion', 'mo'), ('is_no_huddle', 'nh'), ('is_trick_play', 'trick'), ('is_qb_sneak', 'sneak'), ('is_qb_out_of_pocket', 'oop'), ('is_interception_worthy', 'iw'), ('is_created_reception', 'cr'), ('is_qb_fault_sack', 'qf'), ('is_contested_ball', 'ctb')):
                if fr.get(f_) == 'TRUE': e[k_] = 1
        if pa:
            if pa.get('was_pressure') == 'TRUE': e['pr'] = 1
            if pa.get('number_of_pass_rushers'): e['rush'] = int(num(pa['number_of_pass_rushers']) or 0)
            if pa.get('defense_personnel'): e['dpers'] = pa['defense_personnel']
            if pa['offense_personnel']: e['pers'] = pa['offense_personnel']
            if pa['offense_formation']: e['form'] = pa['offense_formation']
            if pa['defense_coverage_type']: e['cov'] = pa['defense_coverage_type']
            if pa['defense_man_zone_type']: e['mz'] = 'man' if pa['defense_man_zone_type'] == 'MAN_COVERAGE' else 'zone'
            if pa['defenders_in_box']: e['box'] = int(num(pa['defenders_in_box']) or 0)
            if pa['route']: e['rt'] = pa['route']
            if pa['time_to_throw']: e['ttt'] = round(num(pa['time_to_throw']) or 0, 1)
            nm_, ps_, nu_ = (pa.get('defense_names') or '').split(';'), (pa.get('defense_positions') or '').split(';'), (pa.get('defense_numbers') or '').split(';')
            if len(nm_) >= 9 and len(ps_) == len(nm_):   # the eleven on defense, 'F.Last|POS|no;...': the replay gives each defender his own number, build and speed
                e['dd'] = ';'.join('%s|%s|%s' % ((n_.split()[0][0] + '.' + ' '.join(n_.split()[1:])) if len(n_.split()) > 1 else n_, ps_[i_], (nu_[i_] if i_ < len(nu_) else '').split('.')[0]) for i_, n_ in enumerate(nm_))
    weeks = {}
    for r in pbp:
        if r['season_type'] == 'REG' and r['play_type'] == 'field_goal' and r['posteam'] and r['field_goal_result']:
            k_ = sid(r['kicker_player_id'], r['kicker_player_name'], r['posteam'])
            if k_:
                s0, s1 = score(r)
                weeks.setdefault(int(r['week']), {}).setdefault(k_, []).append({'fg': 1, 'y': int(num(r['kick_distance']) or 0), 'made': int(r['field_goal_result'] == 'made'), 'td': 0, 'q': int(r['qtr'] or 0), 'c': r['time'],
                    'ydl': int(num(r['yardline_100']) or 0), 'dn': int(num(r['down']) or 0), 'tg': int(num(r['ydstogo']) or 0), 'ho': FIX.get(r['home_team'], r['home_team']), 'aw': FIX.get(r['away_team'], r['away_team']),
                    'o': FIX.get(r['posteam'], r['posteam']), 'sc': s0, 'sc1': s1})
                fk = ftn.get((r['game_id'], r['play_id']))
                if fk and fk.get('starting_hash') in ('L', 'M', 'R'): weeks[int(r['week'])][k_][-1]['hash'] = fk['starting_hash']
            continue
        if r['season_type'] != 'REG' or r['play_type'] not in ('pass', 'run') or not r['posteam']: continue
        if r['interception'] == '1' or r['fumble_lost'] == '1':   # a turnover, keyed by the defense that took it: where, and how far it came back
            dtm = FIX.get(r['defteam'], r['defteam']); isint = r['interception'] == '1'
            ry = num(r['return_yards']) if isint else num(r['fumble_recovery_1_yards'])
            if ry is not None and (isint or r['fumble_recovery_1_team'] == r['defteam']):
                weeks.setdefault(int(r['week']), {}).setdefault('D:' + dtm, []).append({'t': 'int' if isint else 'fum', 'ry': int(ry), 'ydl': int(num(r['yardline_100']) or 50), 'ay': int(num(r['air_yards']) or 0) if isint else 0,
                    'td': int(r['touchdown'] == '1' and r['td_team'] == r['defteam']), 'q': int(r['qtr'] or 0), 'c': r['time'], 'o': FIX.get(r['posteam'], r['posteam']), 'd': dtm, 'ho': FIX.get(r['home_team'], r['home_team']), 'aw': FIX.get(r['away_team'], r['away_team']),
                    'sc': score(r)[0], 'sc1': score(r)[1], 'dn': int(num(r['down']) or 0), 'tg': int(num(r['ydstogo']) or 0)})
                # the play the offense called and the defense it was called against, so a pick six or a scoop and score is the real snap that turned:
                # pass or run, which side, the passer and his target (or the man who put it on the ground), who came up with it, and the charting
                t_ = weeks[int(r['week'])]['D:' + dtm][-1]; k = (r['game_id'], r['play_id']); pos_ = r['posteam']
                t_['sg'] = int(r['shotgun'] == '1')
                if r['play_type'] == 'pass':
                    t_['p'] = 1; t_['qb'] = sid(r['passer_player_id'], r['passer_player_name'], pos_); t_['qn'] = r['passer_player_name']
                    if r['receiver_player_name']: t_['rc'] = [sid(r['receiver_player_id'], r['receiver_player_name'], pos_), r['receiver_player_name']]
                    if SIDE.get(r['pass_location']): t_['loc'] = SIDE[r['pass_location']]
                    if r['sack'] == '1': t_['sk'] = 1
                else:
                    if r['rusher_player_name']: t_['rn'] = [sid(r['rusher_player_id'], r['rusher_player_name'], pos_), r['rusher_player_name']]
                    if SIDE.get(r['run_location']): t_['loc'] = SIDE[r['run_location']]
                    if r['run_gap']: t_['gap'] = r['run_gap']
                    if r['qb_scramble'] == '1': t_['scr'] = 1
                if not isint and r.get('fumbled_1_player_name'): t_['fm'] = [sid(r.get('fumbled_1_player_id'), r['fumbled_1_player_name'], pos_), r['fumbled_1_player_name']]
                rv_ = r.get('interception_player_name') if isint else r.get('fumble_recovery_1_player_name')
                if rv_: t_['rv'] = rv_
                if not isint and r.get('forced_fumble_player_1_player_name'): t_['ff'] = r['forced_fumble_player_1_player_name']
                if r.get('yards_gained') not in (None, ''): t_['yg'] = int(num(r['yards_gained']) or 0)
                extras(t_, part.get(k), ftn.get(k))
        yg = num(r['yards_gained']); td = r['touchdown'] == '1' and r['td_team'] == r['posteam']
        if yg is None or (yg < 10 and not td): continue
        ispass = r['play_type'] == 'pass'
        if ispass and r['complete_pass'] != '1': continue
        if r['fumble_lost'] == '1' and not td: continue
        ex = sid(r['receiver_player_id'], r['receiver_player_name'], r['posteam']) if ispass else sid(r['rusher_player_id'], r['rusher_player_name'], r['posteam'])
        if not ex: continue
        k = (r['game_id'], r['play_id']); pa, fr = part.get(k), ftn.get(k)
        e = {'y': int(yg), 'td': int(td), 'q': int(r['qtr'] or 0), 'c': r['time'], 'ydl': int(num(r['yardline_100']) or 0), 'dn': int(num(r['down']) or 0), 'tg': int(num(r['ydstogo']) or 0),
             'sg': int(r['shotgun'] == '1'), 'ho': FIX.get(r['home_team'], r['home_team']), 'aw': FIX.get(r['away_team'], r['away_team']), 'o': FIX.get(r['posteam'], r['posteam']),
             'sc': score(r)[0], 'sc1': score(r)[1]}
        if ispass:
            e['p'] = 1; e['qb'] = sid(r['passer_player_id'], r['passer_player_name'], r['posteam']); e['qn'] = r['passer_player_name']; e['rc'] = [ex, r['receiver_player_name']]
            if SIDE.get(r['pass_location']): e['loc'] = SIDE[r['pass_location']]
            if r['air_yards']: e['ay'] = int(num(r['air_yards']) or 0)
            if r['yards_after_catch']: e['yac'] = int(num(r['yards_after_catch']) or 0)
        else:
            if SIDE.get(r['run_location']): e['loc'] = SIDE[r['run_location']]
            if r['run_gap']: e['gap'] = r['run_gap']
            if r['qb_scramble'] == '1': e['scr'] = 1
        ds = r.get('desc') or ''
        if re.search(r'\b(pushed|tackled|forced|shoved) ob\b|out of bounds', ds, re.I): e['ob'] = 1   # a defender shoved him out at the sideline
        elif re.search(r'\bran ob\b|\bsteps? ob\b', ds, re.I): e['ob'] = 2   # he ran out of bounds himself
        tk = []   # who really made the tackle (Sleeper id, name)
        for c in ('solo_tackle_1', 'assist_tackle_1', 'assist_tackle_2', 'tackle_with_assist_1'):
            gid = g2s.get(r.get(c + '_player_id', ''), '') or byname.get(nk(r.get(c + '_player_name', ''), FIX.get(r['defteam'], r['defteam'])), '')
            if r.get(c + '_player_id') and (gid or r.get(c + '_player_name')) and len(tk) < 2 and gid not in [x[0] for x in tk if gid]: tk.append([gid, r.get(c + '_player_name', '')])
        if tk: e['tk'] = tk
        for k_, v_ in CT.get((r['game_id'], r['play_id']), {}).items(): e[k_] = v_
        extras(e, pa, fr)
        weeks.setdefault(int(r['week']), {}).setdefault(ex, []).append(e)
        if ispass and e['qb']: weeks[int(r['week'])].setdefault(e['qb'], []).append(e)
    os.makedirs(OUT, exist_ok=True)
    for w, d in weeks.items():
        json.dump(d, open(os.path.join(OUT, 'w%d.json' % w), 'w'), separators=(',', ':'))
        print('week', w, sum(len(v) for v in d.values()), 'plays')
    open(stamp, 'w').write(dt.date.today().isoformat() + '|v6')


if __name__ == '__main__':
    main()
