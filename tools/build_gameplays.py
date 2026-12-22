#!/usr/bin/env python3
"""Every snap of every finished NFL game of the season, for the full-game pixel replay (/recap/game/): one file per game, data/games/<game_id>.json, plus
data/games/index.json ({week: {"AWAY@HOME": game_id}}, the current season), the same per season as data/games/index_<season>.json, data/games/pl_<season>.json
({sleeper id: [[week, "AWAY@HOME"], ...]}: the games each player has a stat in, so a player's games are found by who he played for that week), and
data/games/seasons.json ([season, ...], newest first: every season built). A past season is built once with --season and never changes.

Each play carries the same fields as data/realplays (so the pixel engine can stage it: down and distance, spot, shotgun, play action, air yards, run gap, tacklers,
personnel and coverage ...) plus what a whole game needs: the play type, the description, the score before/after, the win-probability change (wpa), the points it scored,
and a per-player stat line 'st' ({sleeper id or team: {rec_yd: 18, rec: 1 ...}}) in the keys Sleeper's scoring_settings use, so the page can score any play with the
league's own rules. From nflverse (play-by-play, FTN charting, participation).

    python3 tools/build_gameplays.py [--season 2026] [--daily]"""
import csv, gzip, io, json, os, re, sys, urllib.request, datetime as dt

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'games')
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


def ival(v, d=0):
    n = num(v)
    return d if n is None else int(n)


def tm(t): return FIX.get(t, t)


def main():
    stamp = os.path.join(OUT, '.stamp')
    VERSION = 'v6'   # bump when the file format gains fields: one rebuild even if it already ran today
    if '--daily' in sys.argv and os.path.exists(stamp) and open(stamp).read().strip() == dt.date.today().isoformat() + '|' + VERSION:
        print('already built today'); return
    cur = dt.date.today().year if dt.date.today().month >= 9 else dt.date.today().year - 1
    ssn = int(sys.argv[sys.argv.index('--season') + 1]) if '--season' in sys.argv else cur
    pbp = fetch('pbp/play_by_play_%d.csv.gz' % ssn, True)
    if pbp is None: sys.exit('no play-by-play yet')
    part, ftn = {}, {}
    for r in fetch('pbp_participation/pbp_participation_%d.csv' % ssn) or []: part[(r['nflverse_game_id'], r['play_id'])] = r
    for r in fetch('ftn_charting/ftn_charting_%d.csv' % ssn) or []: ftn[(r['nflverse_game_id'], r['nflverse_play_id'])] = r
    pfrd = {}   # PFR: how many drops each receiver had in each game
    for r in fetch('pfr_advstats/advstats_week_rec_%d.csv' % ssn) or []:
        if num(r.get('receiving_drop')): pfrd[(r['game_id'], r['team'], r['pfr_player_name'])] = int(num(r['receiving_drop']))
    pfrb = {}   # PFR: broken tackles by each player in each game, as runner and as receiver
    for r in fetch('pfr_advstats/advstats_week_rush_%d.csv' % ssn) or []:
        k_ = (r['game_id'], r['team'], r['pfr_player_name']); o_ = pfrb.get(k_, (0, 0)); pfrb[k_] = (o_[0] + int(num(r.get('rushing_broken_tackles')) or 0), o_[1])
    for r in fetch('pfr_advstats/advstats_week_rec_%d.csv' % ssn) or []:
        k_ = (r['game_id'], r['team'], r['pfr_player_name']); o_ = pfrb.get(k_, (0, 0)); pfrb[k_] = (o_[0], o_[1] + int(num(r.get('receiving_broken_tackles')) or 0))
    req = urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'rumble-hub', 'Accept-Encoding': 'identity'})
    sl = json.load(urllib.request.urlopen(req, timeout=90))
    g2s = {m['gsis_id'].strip(): pid for pid, m in sl.items() if m and (m.get('gsis_id') or '').strip()}

    def nk(n, t): return ''.join(ch for ch in (n or '').lower() if ch.isalnum()) + '|' + (t or '')
    byname = {}
    for pid, m in sl.items():
        if m and m.get('team') and m.get('last_name') and m.get('first_name'):
            byname.setdefault(nk(m['first_name'][0] + m['last_name'], m['team']), pid)
            ln = re.sub(r'[\s.]+(sr|jr|ii|iii|iv|v)\.?$', '', m['last_name'].strip(), flags=re.I)
            if ln != m['last_name'].strip(): byname.setdefault(nk(m['first_name'][0] + ln, m['team']), pid)

    def sid(gsis, name, team):
        return g2s.get(gsis or '', '') or (byname.get(nk(name.replace('.', ''), tm(team))) if name and team else '') or ''

    games = {}
    for r in pbp:
        if r['season_type'] != 'REG' or not r['game_id']: continue
        games.setdefault(r['game_id'], []).append(r)
    os.makedirs(OUT, exist_ok=True)
    index, pl = {}, {}
    for gid, rows in games.items():
        if not any(x['play_type_nfl'] == 'END_GAME' for x in rows): continue   # only finished games
        ho, aw = tm(rows[0]['home_team']), tm(rows[0]['away_team']); wk = int(rows[0]['week'])
        r0 = dict(rows[0])
        for k_ in ('roof', 'surface', 'weather', 'temp', 'wind', 'start_time', 'stadium'):   # the first row that has it (the opening kickoff row can be blank)
            for rr in rows:
                if rr.get(k_): r0[k_] = rr[k_]; break
        wxo = {'roof': r0.get('roof') or '', 'surf': r0.get('surface') or '', 'text': r0.get('weather') or '', 'stad': r0.get('stadium') or ''}   # the real conditions: roof, surface, temperature, wind, sky
        m = re.search(r'Temp:\s*(-?\d+)', wxo['text']); wxo['temp'] = int(m.group(1)) if m else ival(r0.get('temp'), None) if r0.get('temp') else None
        m = re.search(r'Wind:\s*([A-Z]+)\s*(\d+)', wxo['text']); wxo['wd'] = m.group(1) if m else ''; wxo['wind'] = int(m.group(2)) if m else (ival(r0.get('wind')) if r0.get('wind') else 0)
        m = re.search(r'(\d+):(\d+):\d+$', r0.get('start_time') or ''); wxo['hr'] = int(m.group(1)) if m else 13   # kickoff hour, Eastern
        plays = []
        roster, rix = [], {}   # everyone who was on the field this game, once: [name, position, number]; each play then lists who was out there as indexes into it
        for r in rows:
            pt, nfl = r['play_type'], r['play_type_nfl']
            if pt not in ('pass', 'run', 'qb_kneel', 'qb_spike', 'punt', 'kickoff', 'field_goal', 'extra_point', 'no_play') or nfl == 'TIMEOUT': continue
            if pt == 'no_play' and nfl != 'PENALTY': continue
            if not r['posteam'] and pt != 'kickoff': continue
            o = tm(r['posteam']) if r['posteam'] else ''
            d = tm(r['defteam']) if r['defteam'] else (ho if o == aw else aw)
            h0, a0 = ival(r['total_home_score']), ival(r['total_away_score'])
            e = {'n': len(plays), 'q': ival(r['qtr']), 'c': r['time'] or '', 'o': o, 'dn': ival(r['down']), 'tg': ival(r['ydstogo']), 'ydl': ival(r['yardline_100'], 50),
                 'sc1': [h0, a0], 'wpa': round(num(r['wpa']) or 0, 3), 'desc': re.sub(r'\s+', ' ', r['desc'] or '').strip()}
            st = {}

            def add(who, k, v=1):
                if not who: return
                st.setdefault(who, {})
                st[who][k] = st[who].get(k, 0) + v
            td = r['touchdown'] == '1'; yg = ival(r['yards_gained'])
            k = (r['game_id'], r['play_id']); pa, fr = part.get(k), ftn.get(k)
            if r['shotgun'] == '1': e['sg'] = 1
            if pt == 'pass':
                qb = sid(r['passer_player_id'], r['passer_player_name'], o); qn = r['passer_player_name']
                two = r['two_point_attempt'] == '1'
                e.update({'t': '2pt' if two else 'pass', 'p': 1, 'qb': qb, 'qn': qn})
                if two: e['good'] = int(r['two_point_conv_result'] == 'success')
                if r['sack'] == '1':
                    e['t'] = 'sack'; e['y'] = yg
                    ps = [(r['sack_player_id'], r['sack_player_name'])] + ([(r['half_sack_1_player_id'], r['half_sack_1_player_name'])] if r['half_sack_1_player_id'] else [])
                    e['sk'] = [[g2s.get(a, '') or '', b] for a, b in ps if b]
                    add(qb, 'pass_sack'); add(d, 'sack')
                    if r['safety'] == '1': e['safe'] = 1; add(d, 'safe')
                    if r['fumble_lost'] == '1': e['fl'] = 1; add(qb, 'fum_lost'); add(d, 'fum_rec')
                else:
                    rcid = sid(r['receiver_player_id'], r['receiver_player_name'], o)
                    e['rc'] = [rcid, r['receiver_player_name']]
                    if SIDE.get(r['pass_location']): e['loc'] = SIDE[r['pass_location']]
                    if r['air_yards']: e['ay'] = ival(r['air_yards'])
                    add(qb, 'pass_att'); add(rcid, 'rec_tgt')
                    if r['interception'] == '1':
                        e['t'] = 'int'; add(qb, 'pass_int'); add(d, 'int')
                        e['ry'] = ival(r['return_yards']); e['ip'] = [g2s.get(r['interception_player_id'], '') or '', r['interception_player_name']]
                        if td and tm(r['td_team'] or '') == d: e['td'] = 1; add(d, 'def_td'); add(d, 'int_td')
                        add(d, 'int_ret_yd', e['ry'])
                    elif r['complete_pass'] == '1':
                        e['comp'] = 1; e['y'] = yg
                        if r['yards_after_catch']: e['yac'] = ival(r['yards_after_catch'])
                        add(qb, 'pass_cmp'); add(qb, 'pass_yd', yg); add(rcid, 'rec'); add(rcid, 'rec_yd', yg)
                        if td and not two:
                            e['td'] = 1; add(qb, 'pass_td'); add(rcid, 'rec_td')
                            if yg >= 40: add(qb, 'pass_td_40p'); add(rcid, 'rec_td_40p')
                            if yg >= 50: add(qb, 'pass_td_50p'); add(rcid, 'rec_td_50p')
                        if two and e['good']: add(qb, 'pass_2pt'); add(rcid, 'rec_2pt')
                        if r['fumble_lost'] == '1': e['fl'] = 1; add(rcid, 'fum_lost'); add(d, 'fum_rec')
                    else:
                        e['comp'] = 0; e['y'] = 0; add(qb, 'pass_inc')
                    if r['qb_hit'] == '1': e['hit'] = 1
                    if fr:   # FTN's charting of the throw: was it catchable, thrown away, contested, dropped
                        if fr.get('is_catchable_ball') in ('TRUE', 'FALSE'): e['cth'] = int(fr['is_catchable_ball'] == 'TRUE')
                        if fr.get('is_throw_away') == 'TRUE': e['ta'] = 1
                        if fr.get('is_contested_ball') == 'TRUE': e['cb'] = 1
                        if fr.get('is_drop') == 'TRUE' and e.get('comp') == 0: e['dr'] = 1
                    if e.get('comp') == 0 and re.search(r'\bdropped\b', r['desc'] or '', re.I): e['dr'] = 1
                    if num(r['cp']) is not None: e['cp'] = round(num(r['cp']), 2)   # the model's completion probability: how tight the window was
                    if num(r['xyac_mean_yardage']) is not None: e['xyac'] = round(num(r['xyac_mean_yardage']), 1)
                    if r['pass_defense_1_player_id'] and e.get('comp') == 0: e['pd'] = [g2s.get(r['pass_defense_1_player_id'], '') or '', r['pass_defense_1_player_name']]
            elif pt == 'run' or pt == 'qb_kneel':
                ru = sid(r['rusher_player_id'], r['rusher_player_name'], o)
                two = r['two_point_attempt'] == '1'
                e.update({'t': 'kneel' if pt == 'qb_kneel' else '2pt' if two else 'run', 'ru': [ru, r['rusher_player_name']], 'y': yg})
                if two: e['good'] = int(r['two_point_conv_result'] == 'success')
                if SIDE.get(r['run_location']): e['loc'] = SIDE[r['run_location']]
                if r['run_gap']: e['gap'] = r['run_gap']
                if r['qb_scramble'] == '1': e['scr'] = 1
                add(ru, 'rush_att'); add(ru, 'rush_yd', yg)
                if td and not two and tm(r['td_team'] or o) == o:
                    e['td'] = 1; add(ru, 'rush_td')
                    if yg >= 40: add(ru, 'rush_td_40p')
                if two and e['good']: add(ru, 'rush_2pt')
                if r['fumble_lost'] == '1':
                    e['fl'] = 1; add(sid(r['fumbled_1_player_id'], r['fumbled_1_player_name'], o) or ru, 'fum_lost'); add(d, 'fum_rec')
                    if td and tm(r['td_team'] or '') == d: e['td'] = 1; e['dtd'] = 1; add(d, 'def_td')
            elif pt == 'qb_spike':
                e.update({'t': 'spike', 'qb': sid(r['passer_player_id'], r['passer_player_name'], o), 'qn': r['passer_player_name']})
            elif pt == 'field_goal':
                kk = sid(r['kicker_player_id'], r['kicker_player_name'], o); made = r['field_goal_result'] == 'made'; dist = ival(r['kick_distance'])
                e.update({'t': 'fg', 'fg': 1, 'y': dist, 'made': int(made), 'kk': [kk, r['kicker_player_name']]})
                if r['field_goal_result'] == 'blocked': e['blk'] = 1
                if made:
                    add(kk, 'fgm'); add(kk, 'fgm_0_19' if dist < 20 else 'fgm_20_29' if dist < 30 else 'fgm_30_39' if dist < 40 else 'fgm_40_49' if dist < 50 else 'fgm_50p')
                    if dist > 30: add(kk, 'fgm_yds_over_30', dist - 30)
                else: add(kk, 'fgmiss')
            elif pt == 'extra_point':
                kk = sid(r['kicker_player_id'], r['kicker_player_name'], o); made = r['extra_point_result'] == 'good'
                e.update({'t': 'xp', 'made': int(made), 'kk': [kk, r['kicker_player_name']]}); add(kk, 'xpm' if made else 'xpmiss')
            elif pt == 'punt':
                pu = sid(r['punter_player_id'], r['punter_player_name'], o)
                e.update({'t': 'punt', 'y': ival(r['kick_distance']), 'pu': [pu, r['punter_player_name']]})
                if r['punt_blocked'] == '1': e['blk'] = 1
                if r['touchback'] == '1': e['tb'] = 1
                rn = r['punt_returner_player_name']
                if rn: e['rt'] = [sid(r['punt_returner_player_id'], rn, d), rn]; e['ry'] = ival(r['return_yards'])
                if td and tm(r['td_team'] or '') == d: e['td'] = 1; add(e['rt'][0] if rn else d, 'pr_td')
                if rn and e.get('ry'): add(e['rt'][0], 'pr_yd', e['ry'])
                if r['fumble_lost'] == '1': e['fl'] = 1
            elif pt == 'kickoff':
                e.update({'t': 'ko', 'y': ival(r['kick_distance'])})
                if r['touchback'] == '1': e['tb'] = 1
                rn = r['kickoff_returner_player_name']
                if rn: e['rt'] = [sid(r['kickoff_returner_player_id'], rn, d), rn]; e['ry'] = ival(r['return_yards'])
                if td: e['td'] = 1; add(e['rt'][0] if rn else d, 'kr_td')
                if rn and e.get('ry'): add(e['rt'][0], 'kr_yd', e['ry'])
            else:   # a flag
                e.update({'t': 'pen', 'pt': tm(r['penalty_team'] or ''), 'py': ival(r['penalty_yards']), 'pn': r['penalty_type'] or ''})
            if r['safety'] == '1' and 'safe' not in e: e['safe'] = 1
            tk = []   # who really made the tackle
            for c in ('solo_tackle_1', 'assist_tackle_1', 'assist_tackle_2', 'tackle_with_assist_1'):
                gid_ = g2s.get(r.get(c + '_player_id', ''), '')
                if r.get(c + '_player_id') and (gid_ or r.get(c + '_player_name')) and len(tk) < 2 and gid_ not in [x[0] for x in tk if gid_]: tk.append([gid_, r.get(c + '_player_name', '')])
            if tk: e['tk'] = tk
            if e['t'] in ('pass', 'run', 'int', 'sack', '2pt'):
                if fr:
                    if fr['is_play_action'] == 'TRUE': e['pa'] = 1
                    if fr['is_screen_pass'] == 'TRUE': e['screen'] = 1
                    if fr['is_rpo'] == 'TRUE': e['rpo'] = 1
                    if fr['n_blitzers']: e['bl'] = ival(fr['n_blitzers'])
                    if fr.get('n_defense_box') not in (None, ''): e['box'] = ival(fr['n_defense_box'])   # FTN's count of defenders in the box (participation's, further down, wins when it has one)
                    if fr.get('starting_hash') in ('L', 'M', 'R'): e['hash'] = fr['starting_hash']
                    if fr.get('qb_location') in ('S', 'U', 'P'): e['ql'] = fr['qb_location']
                    for f_, k_ in (('is_motion', 'mo'), ('is_no_huddle', 'nh'), ('is_trick_play', 'trick'), ('is_qb_sneak', 'sneak'), ('is_qb_out_of_pocket', 'oop'), ('is_interception_worthy', 'iw'), ('is_created_reception', 'cr'), ('is_qb_fault_sack', 'qf')):
                        if fr.get(f_) == 'TRUE': e[k_] = 1
                    if fr.get('read_thrown') in ('1', '2', '2.5', '3', 'DESIGNED', 'SCRAMBLE', 'ISOLATED'): e['rd'] = fr['read_thrown']   # which read in the progression the QB threw to
                    if fr.get('n_offense_backfield') not in (None, ''): e['bf'] = ival(fr['n_offense_backfield'])
                if pa:
                    if pa.get('was_pressure') == 'TRUE': e['pr'] = 1   # the QB was pressured
                    if pa.get('number_of_pass_rushers'): e['rush'] = ival(pa['number_of_pass_rushers'])
                    if pa.get('defense_personnel'): e['dpers'] = pa['defense_personnel']
                    if pa['offense_personnel']: e['pers'] = pa['offense_personnel']
                    if pa['offense_formation']: e['form'] = pa['offense_formation']
                    if pa['defense_coverage_type']: e['cov'] = pa['defense_coverage_type']
                    if pa['defense_man_zone_type']: e['mz'] = 'man' if pa['defense_man_zone_type'] == 'MAN_COVERAGE' else 'zone'
                    if pa['defenders_in_box']: e['box'] = ival(pa['defenders_in_box'])
                    if pa['route']: e['rt'] = pa['route']
                    if pa['time_to_throw']: e['ttt'] = round(num(pa['time_to_throw']) or 0, 1)
            if pa:
                for side_, kk_ in (('offense', 'ofl'), ('defense', 'dfl')):   # who was on the field (participation): ids, names, positions and jersey numbers line up one for one
                    ids_ = (pa.get(side_ + '_players') or '').split(';')
                    if len(ids_) < 5: continue
                    nm_, ps_, nu_ = (pa.get(side_ + '_names') or '').split(';'), (pa.get(side_ + '_positions') or '').split(';'), (pa.get(side_ + '_numbers') or '').split(';')
                    lst = []
                    for i_, g_ in enumerate(ids_):
                        if g_ not in rix:
                            rix[g_] = len(roster); n_ = nm_[i_].split() if i_ < len(nm_) else []
                            roster.append([(n_[0][0] + '.' + ' '.join(n_[1:])) if len(n_) > 1 else (nm_[i_] if i_ < len(nm_) else ''), ps_[i_] if i_ < len(ps_) else '', ival(nu_[i_], 0) if i_ < len(nu_) and nu_[i_] else 0])
                        lst.append(rix[g_])
                    e[kk_] = lst
            ds = r['desc'] or ''
            if e['t'] in ('pass', 'run') and (e.get('comp') or e['t'] == 'run'):
                if re.search(r'\b(pushed|tackled|forced|shoved) ob\b|out of bounds', ds, re.I): e['ob'] = 1   # shoved out of bounds at the sideline
                elif re.search(r'\bran ob\b|\bsteps? ob\b', ds, re.I): e['ob'] = 2   # ran out of bounds himself
            if st: e['st'] = st
            plays.append(e)
        for (pg, ptm, pn), nd in pfrd.items():   # a receiver PFR credits with more drops than FTN flagged: spread the rest over his incompletions that were catchable, not thrown away and not broken up, the most catchable first
            if pg != gid: continue
            pp = pn.split(); rid = sid('', (pp[0][0] + ''.join(pp[1:])) if pp else '', ptm)
            if not rid: continue
            mine = [x for x in plays if x.get('t') == 'pass' and x.get('comp') == 0 and (x.get('rc') or [''])[0] == rid]
            rem = nd - sum(1 for x in mine if x.get('dr'))
            cand = sorted([x for x in mine if not x.get('dr') and not x.get('pd') and not x.get('ta') and x.get('cth') != 0], key=lambda x: -(x.get('cp') or 0))
            for x in cand[:max(0, rem)]: x['dr'] = 1; x['drx'] = 1
        for (pg, ptm, pn), (nr, nc) in pfrb.items():   # his broken tackles that game, laid on his best runs and his best catch-and-runs (PFR gives the count, not the plays)
            if pg != gid: continue
            pp = pn.split(); rid = sid('', (pp[0][0] + ''.join(pp[1:])) if pp else '', ptm)
            if not rid: continue
            runs = sorted([x for x in plays if x.get('t') == 'run' and (x.get('ru') or [''])[0] == rid and x.get('y', 0) >= 3], key=lambda x: -x['y'])
            cats = sorted([x for x in plays if x.get('t') == 'pass' and x.get('comp') and (x.get('rc') or [''])[0] == rid and x.get('yac', 0) >= 3], key=lambda x: -x.get('yac', 0))
            for x in runs[:nr]: x['bt'] = 1
            for x in cats[:nc]: x['bt'] = 1
        prev = [0, 0]   # points this play put on the board (the defense is the other team and the page works the score before each snap out from the one before it)
        for e in plays: e['pts'] = (e['sc1'][0] - prev[0]) + (e['sc1'][1] - prev[1]); prev = e['sc1']
        json.dump({'id': gid, 'w': wk, 'ho': ho, 'aw': aw, 'wx': wxo, 'ros': roster, 'plays': plays}, open(os.path.join(OUT, gid + '.json'), 'w'), separators=(',', ':'))
        index.setdefault(str(wk), {})[aw + '@' + ho] = gid
        for pid_ in sorted({k_ for e in plays for k_ in (e.get('st') or {}) if k_.isdigit()}): pl.setdefault(pid_, []).append([wk, aw + '@' + ho])
    if ssn == cur: json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'), sort_keys=True)
    json.dump(index, open(os.path.join(OUT, 'index_%d.json' % ssn), 'w'), separators=(',', ':'), sort_keys=True)
    for v_ in pl.values(): v_.sort()
    json.dump(pl, open(os.path.join(OUT, 'pl_%d.json' % ssn), 'w'), separators=(',', ':'), sort_keys=True)
    built = sorted({int(f[6:10]) for f in os.listdir(OUT) if re.match(r'^index_\d{4}\.json$', f)}, reverse=True)
    json.dump(built, open(os.path.join(OUT, 'seasons.json'), 'w'))
    print('games', sum(len(v) for v in index.values()), 'season', ssn)
    if ssn == cur: open(stamp, 'w').write(dt.date.today().isoformat() + '|' + VERSION)


if __name__ == '__main__':
    main()
