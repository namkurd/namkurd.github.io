"""The Rum Bowl Replay booth, voiced: every line the week's matchup reels would say, rendered with Kokoro (an open
neural voice model, Apache-2.0): a play-by-play voice and a colour voice. Writes data/vo/<key>.mp3 and data/vo/index.json
({key: seconds}); recap/matchup/retro.js lays the lines out to those lengths and plays them, and reads any line without
a clip with the device's own voices.

    python3 tools/build_vo.py [--week N] [--modes quick,q3] [--lines lines.json] [--keep] [--workers 4]

Without --lines it serves the site locally and runs tools/vo_collect.js (Node + Playwright) to gather the lines.
Clips no line uses any more are removed unless --keep. The key is the same FNV-1a hash retro.js computes (voKey).
Needs: pip install kokoro-onnx soundfile; ffmpeg. The model files come from the kokoro-onnx GitHub release.
"""
import json, os, re, subprocess, sys, threading, functools, http.server, socketserver, urllib.request, tempfile
from concurrent.futures import ProcessPoolExecutor

HUB = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HUB, 'data', 'vo')
VOICE = {'p': 'am_michael', 'c': 'am_fenrir'}   # play-by-play, colour
SPEED = {'p': 1.1, 'c': 1.0}
MODEL = os.path.expanduser('~/.cache/kokoro')
REL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
FILES = ('kokoro-v1.0.int8.onnx', 'voices-v1.0.bin')
CITY = {'ARI': 'Arizona', 'ATL': 'Atlanta', 'BAL': 'Baltimore', 'BUF': 'Buffalo', 'CAR': 'Carolina', 'CHI': 'Chicago', 'CIN': 'Cincinnati', 'CLE': 'Cleveland',
        'DAL': 'Dallas', 'DEN': 'Denver', 'DET': 'Detroit', 'GB': 'Green Bay', 'HOU': 'Houston', 'IND': 'Indianapolis', 'JAX': 'Jacksonville', 'KC': 'Kansas City',
        'LV': 'Las Vegas', 'LAC': 'Chargers', 'LAR': 'Rams', 'LA': 'Rams', 'MIA': 'Miami', 'MIN': 'Minnesota', 'NE': 'New England', 'NO': 'New Orleans',
        'NYG': 'Giants', 'NYJ': 'Jets', 'PHI': 'Philadelphia', 'PIT': 'Pittsburgh', 'SF': 'San Francisco', 'SEA': 'Seattle', 'TB': 'Tampa Bay', 'TEN': 'Tennessee', 'WAS': 'Washington'}
ORD = {'1': 'first', '2': 'second', '3': 'third', '4': 'fourth'}


def vo_key(who, s):
    """retro.js voKey: FNV-1a over UTF-16 code units, twice with two seeds."""
    src = VOICE[who] + '|' + s; b = src.encode('utf-16-le'); h1, h2 = 0x811c9dc5, (0x01000193 ^ 0x5bd1e995)
    for i in range(0, len(b), 2):
        c = b[i] | (b[i + 1] << 8)
        h1 = ((h1 ^ c) * 16777619) & 0xffffffff
        h2 = ((h2 ^ c) * 16777619) & 0xffffffff; h2 = (h2 ^ (h2 >> 13)) & 0xffffffff
    return '%08x%08x' % (h1, h2)


def speakable(s):
    """what the booth means, as a voice should say it."""
    s = s.replace('\u2019', "'").replace('\u2018', "'").replace('\u2014', ', ').replace('&', ' and ')
    def clock(m):
        q, mm, ss = m.group(1), m.group(2), m.group(3)
        t = ('%s minutes' % mm) if ss == '00' else ('%s oh %s' % (mm, ss[1]) if ss[0] == '0' else '%s %s' % (mm, ss))
        return '%s left in the %s quarter' % (t, ORD[q])
    s = re.sub(r'\bQ([1-4]) (\d{1,2}):(\d\d)\b', clock, s)
    s = re.sub(r'\bQ([1-4])\b', lambda m: 'the %s quarter' % ORD[m.group(1)], s)
    s = re.sub(r'\b(%s)\b' % '|'.join(sorted(CITY, key=len, reverse=True)), lambda m: CITY[m.group(1)], s)
    s = re.sub(r'\bTD\b', 'touchdown', s)
    s = re.sub(r'(?<![\w.])\+(\d)', r'plus \1', s)
    s = re.sub(r"\b([A-Z][A-Z']{1,})\b", lambda m: m.group(1).capitalize() if len(m.group(1)) > 1 else m.group(1), s)   # shouting is a capital letter and the punctuation, not letters spelled out
    return re.sub(r'\s+([,.!?])', r'\1', re.sub(r'\s+', ' ', s)).replace(',,', ',').strip()


_K = None
def _synth(job):
    global _K
    import numpy as np, soundfile as sf
    if _K is None:
        from kokoro_onnx import Kokoro
        _K = Kokoro(os.path.join(MODEL, FILES[0]), os.path.join(MODEL, FILES[1]))
    key, who, text = job
    a, sr = _K.create(speakable(text), voice=VOICE[who], speed=SPEED[who], lang='en-us')
    a = np.asarray(a, dtype='float32'); loud = np.where(np.abs(a) > 0.01)[0]
    if len(loud): a = a[max(0, loud[0] - int(sr * .03)): loud[-1] + int(sr * .08)]   # trim the silence the model leaves at both ends
    tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False).name; sf.write(tmp, a, sr)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-ac', '1', '-b:a', '32k', os.path.join(OUT, key + '.mp3')], check=True); os.unlink(tmp)
    return key, round(len(a) / sr, 2)


def collect(week, modes):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=HUB)); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        r = subprocess.run(['node', os.path.join(HUB, 'tools', 'vo_collect.js'), 'http://127.0.0.1:%d' % port, str(week), modes], capture_output=True, text=True, check=True)
    finally:
        srv.shutdown()
    return json.loads(r.stdout)


def main():
    arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
    os.makedirs(OUT, exist_ok=True); os.makedirs(MODEL, exist_ok=True)
    for f in FILES:
        if not os.path.exists(os.path.join(MODEL, f)): urllib.request.urlretrieve(REL + f, os.path.join(MODEL, f))
    d = json.load(open(arg('--lines'))) if arg('--lines') else collect(arg('--week', ''), arg('--modes', 'quick,q3'))
    ip = os.path.join(OUT, 'index.json'); idx = json.load(open(ip)).get('clips', {}) if os.path.exists(ip) else {}
    want = {}
    for who, s in d['lines']:
        if who in VOICE: want[vo_key(who, s)] = (who, s)
    todo = [(k, w, s) for k, (w, s) in want.items() if not (k in idx and os.path.exists(os.path.join(OUT, k + '.mp3')))]
    print('week', d.get('week'), len(want), 'lines,', len(todo), 'to render', flush=True)
    done = 0
    with ProcessPoolExecutor(int(arg('--workers', '4'))) as ex:
        for k, dur in ex.map(_synth, todo, chunksize=4):
            idx[k] = dur; done += 1
            if done % 50 == 0:
                print(done, '/', len(todo), flush=True); json.dump({'voice': VOICE, 'clips': idx}, open(ip, 'w'), separators=(',', ':'), sort_keys=True)
    if '--keep' not in sys.argv:
        for k in list(idx):
            if k not in want:
                idx.pop(k)
                try: os.unlink(os.path.join(OUT, k + '.mp3'))
                except OSError: pass
    json.dump({'voice': VOICE, 'clips': idx}, open(ip, 'w'), separators=(',', ':'), sort_keys=True)
    print('voiced', len(idx), 'lines,', round(sum(idx.values()) / 60, 1), 'minutes')


if __name__ == '__main__':
    main()
