"""Station and train voices from a local VOICEVOX engine (see build_shop_audio.py). Run: python3 tools/build_rail_audio.py [--force]"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_audio import vv, encode, load_manifest, save_manifest, line_key, clip_id, written, reading, hira, PUNCT, OUT, WORK
H = 'http://127.0.0.1:50021'; L = json.load(open('src/content/rail.json')); m = load_manifest(); n = 0
sid = {(s['name'], y['name']): y['id'] for s in json.loads(__import__('urllib.request').request.urlopen(H + '/speakers').read()) for y in s['styles']}
WHO = [(r'NEXT_.*|NOW_.*|END|MANNER', 'vv-whitecul', 'WhiteCUL', -.02, .98, .95), (r'ARR_.*|DEP', 'vv-aoyama', '青山龍星', -.01, 1.0, .95), (r'G_.*|M_TAKE.*|M_DONE.*|A_(INSERT|OK|TAKE|PAY)', 'vv-metan', '四国めたん', -.03, 1.02, .85), (r'SO_.*|FK_(NEXT|NOW)_.*|FK_END', 'vv-whitecul', 'WhiteCUL', -.02, .98, .95), (r'SP_.*|FK_(ARR|DOOR|DEST).*', 'vv-aoyama', '青山龍星', -.01, 1.0, .95), (r'SM_.*|SG_.*', 'vv-metan', '四国めたん', -.03, 1.02, .85), (r'SH_[1235]r?', 'vv-tsumugi', '春日部つむぎ', -.02, 1.02, 1.1), (r'S_(HI|A.*|BYE)', 'vv-benizakura', '†聖騎士 紅桜†', .01, .95, 1.1)]
same = lambda a: re.sub('[ーあうおいえぁぃぅぇぉっ]', '', a.replace('づ', 'ず').replace('ぢ', 'じ').replace('は', 'わ').replace('へ', 'え').replace('を', 'お'))
L.update({f'SH_4_{n}': {'ja': L['SH_4']['ja'].replace('{円}', str(n))} for n in (1300, 1480, 1250, 1660, 1430)}); WHO.append((r'SH_4_.*', 'vv-tsumugi', '春日部つむぎ', -.02, 1.02, 1.1))
for k, v in L.items():
    w = next((w for w in WHO if re.fullmatch(w[0], k)), None)
    if not w: continue
    _, sp, name, p, sd, it = w; ja = v['ja']; key = line_key(ja); dst = os.path.join(OUT, sp, clip_id(key) + '.m4a')
    if '--force' in sys.argv or not os.path.exists(dst):
        s = sid[(name, 'ノーマル')]; q = json.loads(vv(H, '/audio_query', {'text': written(ja), 'speaker': s})); got = lambda q: hira(''.join(mo['text'] for ap in q['accent_phrases'] for mo in ap['moras'])); want = hira(PUNCT.sub('', reading(ja)))
        if same(got(q)) != same(want): q = json.loads(vv(H, '/audio_query', {'text': reading(ja).replace('じぇいあーるせん', 'ジェイアールセン'), 'speaker': s})); print(k, written(ja), '\n  read', got(q), '\n  want', want)
        q.update(pitchScale=p, speedScale=sd, intonationScale=it); wav = vv(H, '/synthesis', {'speaker': s}, json.dumps(q).encode()); t = os.path.join(WORK, 'tmp.wav'); open(t, 'wb').write(wav); encode(t, dst); n += 1
    m['clips'].setdefault(key, {})[sp] = os.path.relpath(dst, OUT)
save_manifest(m); print(n, 'new clips')
