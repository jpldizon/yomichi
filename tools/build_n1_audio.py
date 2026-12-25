"""Two voices (a woman and a man) for every N1 word, sentence and grammar example that has none yet, from a local VOICEVOX engine
(http://127.0.0.1:50021), checked against our furigana. Safe to stop and start again: finished clips are kept."""
import json, os, re, subprocess, sys, tempfile, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from build_audio import vv, lines, load_manifest, save_manifest, hira, PUNCT, OUT
H = 'http://127.0.0.1:50021'
NAME = {'vv-aoyama': '青山龍星', 'vv-tsumugi': '春日部つむぎ', 'vv-kurono': '玄野武宏', 'vv-metan': '四国めたん', 'vv-whitecul': 'WhiteCUL', 'vv-benizakura': '†聖騎士 紅桜†'}
sid = {n: y['id'] for s in json.loads(urllib.request.urlopen(H + '/speakers').read()) for y in s['styles'] if y['name'] == 'ノーマル' for n, k in NAME.items() if k == s['name']}
W, M = ['vv-metan', 'vv-tsumugi', 'vv-whitecul'], ['vv-aoyama', 'vv-kurono', 'vv-benizakura']
AF = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-1.5:LRA=11,apad=pad_dur=0.15'
same = lambda a: re.sub('[ーあうおいえぁぃぅぇぉっ]', '', a.replace('づ', 'ず').replace('ぢ', 'じ').replace('は', 'わ').replace('へ', 'え').replace('を', 'お'))
m = load_manifest(); odd = []; L1 = [x for x in lines() if int(x['lv']) == 1]
first = set(json.load(open(sys.argv[1]))) if len(sys.argv) > 1 else set(); near = lambda l: l['src'] in first or l['src'].replace('bl:', 'v:') in first
# the towns you can already visit first; one voice for everything, then a second
pair = [(l, W[i % 3], M[i // 3 % 3]) for i, l in enumerate(L1)]; one = [(l, w if i % 2 else k) for i, (l, w, k) in enumerate(pair)]; two = [(l, k if i % 2 else w) for i, (l, w, k) in enumerate(pair)]
todo = [t for t in one + two if near(t[0])] + [t for t in one if not near(t[0])] + [t for t in two if not near(t[0])]
n = 0
def make(t):
    l, sp = t; dst = os.path.join(OUT, sp, l['id'] + '.mp3')
    if os.path.exists(dst): return l, sp, dst, 0
    q = json.loads(vv(H, '/audio_query', {'text': l['text'], 'speaker': sid[sp]})); got = hira(''.join(mo['text'] for a in q['accent_phrases'] for mo in a['moras'])); want = hira(PUNCT.sub('', l['reading']))
    if not re.search(r'\d', l['text']) and same(got) != same(want): q = json.loads(vv(H, '/audio_query', {'text': l['reading'], 'speaker': sid[sp]})); odd.append(f"{l['text']}\t{got}\t{want}")
    wav = vv(H, '/synthesis', {'speaker': sid[sp]}, json.dumps(q).encode())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '-', '-af', AF, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '64k', dst + '.tmp.mp3'], input=wav, check=True); os.replace(dst + '.tmp.mp3', dst); return l, sp, dst, 1
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(2) as ex:
    for l, sp, dst, new in ex.map(make, todo):
        m['clips'].setdefault(l['key'], {})[sp] = os.path.relpath(dst, OUT); n += new
        if new and n % 100 == 0: save_manifest(m); print(n, 'of', len(todo), flush=True)
save_manifest(m); print('done', n, 'new clips of', len(todo), '| read from kana instead:', len(odd)); open('/tmp/n1_odd.txt', 'w').write('\n'.join(odd))
