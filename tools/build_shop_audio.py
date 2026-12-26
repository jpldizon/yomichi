"""Voices for everything said in shops, by the Warlords challengers and by the town's boss, from a local VOICEVOX engine
(http://127.0.0.1:50021). One fitting voice per person: the six voices the game already credits, with pitch, pace and
style changed for age and character. Readings are checked against our furigana. Existing clips are kept.
  python3 tools/build_shop_audio.py [--force]"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_audio import vv, encode, load_manifest, save_manifest, line_key, clip_id, written, reading, hira, PUNCT, OUT, WORK
H = 'http://127.0.0.1:50021'; T = json.load(open('src/content/shopTalk.json')); L = {k: v['ja'] for k, v in T['lines'].items()}
styles = {(s['name'], y['name']): y['id'] for s in json.loads(__import__('urllib.request').request.urlopen(H + '/speakers').read()) for y in s['styles']}
NAME = {'vv-aoyama': '青山龍星', 'vv-tsumugi': '春日部つむぎ', 'vv-kurono': '玄野武宏', 'vv-metan': '四国めたん', 'vv-whitecul': 'WhiteCUL', 'vv-benizakura': '†聖騎士 紅桜†'}
jobs = []
def add(sp, ids, pitch=0.0, speed=1.0, into=1.0, style='ノーマル'):
    for i in ids: jobs.append((sp, L.get(i, i), pitch, speed, into, style))
def pre(*ps): return [k for k in L if re.fullmatch('(' + '|'.join(ps) + r')(b|r|-\w+)?', k)]
add('vv-aoyama', ['R1a', 'R1b', *pre('R2', 'R3', 'R4', 'R5', 'R6'), 'R7r'], 0, 1.05)
prices = re.search(r"PRICES = \[(.*?)\]", open('src/world/shopTalk.ts').read())[1].replace("'", '').replace(' ', '').split(',')
for sp, p, v in (('vv-kurono', 0.0, 1.12), ('vv-whitecul', -0.05, 1.0)):
    add(sp, [k for k in pre('K1', 'K2', 'K3', 'K4', 'K6', 'K7')], p, v)
    add(sp, [L[k].replace('{円}', y) for k in ('K5', 'K5b') for y in prices], p, v)
add('vv-metan', [*pre('T1', 'T2', 'T3', 'T4', 'T5', 'T6'), 'E1', 'E3'], -0.06, 1.08, 1.15)
add('vv-kurono', [*pre('U1', 'U2', 'U3', 'U4', 'U5'), 'R7r', 'E2'], -0.05, 0.9)
add('vv-whitecul', pre('H1', 'H2', 'H3', 'H4', 'H5'), 0, 1.05); add('vv-whitecul', pre('F1', 'F2', 'F3', 'F4'), -0.05, 0.94)
add('vv-kurono', pre('G1', 'G2', 'G3', 'G4', 'G5', 'G6'), 0.02, 1.0); add('vv-kurono', ['K7'], 0, 1.05)
for i, sp, p, v in [('P1','vv-aoyama',0,1), ('P2','vv-tsumugi',0,1), ('P3','vv-benizakura',0,1.08), ('P4','vv-kurono',.04,1.1), ('P5','vv-whitecul',-.05,.95), ('P6','vv-aoyama',-.04,1), ('P7','vv-metan',0,1.1), ('P8','vv-benizakura',-.05,.9),
    ('P9','vv-tsumugi',.02,1.05), ('P10','vv-kurono',0,1.05), ('P11','vv-aoyama',.03,1.08), ('P12','vv-whitecul',.02,1), ('Q1','vv-tsumugi',0,1.1), ('Q2','vv-kurono',.03,1.05), ('Q3','vv-whitecul',-.07,.88), ('Q4','vv-metan',-.03,1.1),
    ('Q5','vv-whitecul',.03,.95), ('Q6','vv-aoyama',-.05,.92), ('Q7','vv-tsumugi',.04,1.15), ('Q8','vv-benizakura',-.06,.88), ('Q9','vv-kurono',.05,.95), ('Q10','vv-metan',-.02,1), ('Q11','vv-aoyama',0,.98), ('Q12','vv-kurono',0,1.08)]: add(sp, [i], p, v)
# what they say back, once you've answered
add('vv-aoyama', ['X13'], 0, 1.05); add('vv-kurono', ['X1', 'X2', 'X3', 'X4', 'X6', 'X7', 'X8'], 0.02, 1.0); add('vv-whitecul', ['X9'], 0, 1.05); add('vv-whitecul', ['X11'], -0.05, 0.94); add('vv-metan', ['X10'], -0.06, 1.08, 1.15)
for sp, p, v in (('vv-kurono', 0.0, 1.12), ('vv-whitecul', -0.05, 1.0)): add(sp, ['X12k', 'X12i', *[L['X12c'].replace('{円}', y) for y in prices]], p, v)
for i in ('B1', 'B2', 'B2b', 'B3'): add('vv-benizakura', [i], -0.1, 1.0, 1.35)
# Shinsekai: the four shops of 25 December
own = lambda k: [i for i in L if re.fullmatch(k + r'\d+\w*', i) or i.startswith(k + 'E')]
yen = {k: v.replace("'", '').replace(' ', '').split(',') for k, v in re.findall(r"(standing|coffee): \[(.*?)\]", open('src/world/shopTalk.ts').read()[open('src/world/shopTalk.ts').read().index('const YEN'):][:400])}
for k, shop, sp, p, v, i in (('S', 'standing', 'vv-tsumugi', -.1, 1.08, 1.2), ('J', '', 'vv-whitecul', -.03, .98, 1.0), ('A', '', 'vv-kurono', .04, 1.12, 1.1), ('C', 'coffee', 'vv-aoyama', -.02, .92, .95)):
    for x in own(k): add(sp, [L[x].replace('{円}', y) for y in yen[shop]] if '{円}' in L[x] else [x], p, v, i)
for who, sp, p, v in (('SP1', 'vv-benizakura', -.06, .9), ('SP2', 'vv-metan', .02, 1.08), ('SP3', 'vv-aoyama', -.05, 1.05), ('JP1', 'vv-benizakura', -.1, .82), ('JP2', 'vv-kurono', .06, 1.1), ('JP3', 'vv-aoyama', .03, 1.05), ('AP1', 'vv-metan', -.03, 1.05), ('AP2', 'vv-benizakura', .02, 1.0), ('AP3', 'vv-kurono', .03, 1.12), ('CP1', 'vv-whitecul', -.08, .86), ('CP2', 'vv-kurono', -.05, .9), ('CP3', 'vv-tsumugi', -.02, 1.0)): add(sp, [who + x for x in 'abc'], p, v)
# walking in, leaving and calling out, in Dotonbori; the teacher and the boss of Shinsekai
for k, sp, p, v, i in (('RE', 'vv-aoyama', 0, 1.05, 1.0), ('TE', 'vv-metan', -.06, 1.08, 1.15), ('UE', 'vv-kurono', -.05, .9, 1.0), ('HE', 'vv-whitecul', 0, 1.05, 1.0), ('FE', 'vv-whitecul', -.05, .94, 1.0), ('GE', 'vv-kurono', .02, 1.0, 1.0), ('KE', 'vv-kurono', 0, 1.12, 1.0), ('KE', 'vv-whitecul', -.05, 1.0, 1.0),
    ('KN', 'vv-metan', -.02, 1.08, 1.25), ('DB', 'vv-whitecul', -.08, 1.02, 1.5), ('NB', 'vv-benizakura', -.12, .84, 1.4)): add(sp, [x for x in L if re.fullmatch(k + r'\d\w*', x)], p, v, i)
add('vv-benizakura', ['DO1'], .02, 1.1, 1.3); add('vv-aoyama', ['DO4'], .02, 1.1, 1.25); add('vv-tsumugi', ['DO2', 'DO3'], 0, 1.1, 1.2)
# Fukuoka (26 December): six shops, their regulars, the old doll master, the teacher and the princess of the river
YEN = open('src/world/shopTalk.ts').read(); YEN = YEN[YEN.index('const YEN'):]; YEN = {k: v.replace("'", '').replace(' ', '').split(',') for k, v in re.findall(r"(\w+): \[(.*?)\]", YEN[:YEN.index(';')])}
OLD = ['HD1m', 'HD6', 'HD6s', 'HD7']
for k, shop, sp, p, v, i in (('YT', 'yatai', 'vv-tsumugi', -.06, 1.08, 1.25), ('HR', 'hakata', 'vv-metan', -.05, 1.0, .8), ('MC', 'market', 'vv-benizakura', -.12, .9, .85), ('NR', 'nightramen', 'vv-kurono', -.04, .86, 1.3), ('HD', 'dolls', 'vv-metan', .03, 1.05, 1.2), ('MN', 'motsunabe', 'vv-whitecul', -.02, .96, 1.05)):
    for x in own(k):
        if x in OLD or x == 'NR2t': continue
        add(sp, [L[x].replace('{円}', y) for y in YEN[shop]] if '{円}' in L[x] else [x], p, v, i)
add('vv-benizakura', OLD, -.1, .84, 1.0)
for i, (w, o) in enumerate(zip(('味{あじ}', 'こってり度{ど}', 'にんにく', 'ねぎ', '麺{めん}'), (T['replies'][f'NRF{n}'] for n in range(1, 6)))): add('vv-kurono', [f"{w}は{q['ja']}{'。' if i == 4 else '、'}" for q in o], -.04, .9, 1.2)
for who, sp, p, v in (('YP1', 'vv-metan', -.05, .98), ('YP2', 'vv-aoyama', -.05, 1.02), ('YP3', 'vv-whitecul', -.07, .88), ('HP1', 'vv-aoyama', 0, 1.1), ('HP2', 'vv-kurono', .04, 1.14), ('HP3', 'vv-whitecul', -.09, .86), ('MP1', 'vv-tsumugi', -.02, 1.12), ('MP2', 'vv-kurono', -.04, .96), ('NP1', 'vv-whitecul', -.03, .95), ('NP2', 'vv-aoyama', .02, .95), ('DP1', 'vv-kurono', .02, .86), ('DP2', 'vv-metan', -.08, .9), ('LP1', 'vv-aoyama', -.06, .92), ('LP2', 'vv-kurono', -.06, .9), ('LP3', 'vv-benizakura', .02, 1.1)): add(sp, [who + x for x in 'abc'], p, v)
add('vv-whitecul', [x for x in L if re.fullmatch(r'MB\d\w*', x)], -.04, .82, 1.5)
of = open('src/learn/ofuda.ts').read(); of = of[of.index('  nakasu: { name'):]; add('vv-aoyama', [re.search(r"greet: '([^']+)'", of)[1], re.search(r"call: '([^']+)'", of)[1]], 0, 1.05, 1.2)
ch = open('src/world/challengers.ts').read()
for who, (sp, p, v) in {'dotonbori-student': ('vv-kurono', .05, 1.12), 'dotonbori-office': ('vv-aoyama', .02, 1.05), 'dotonbori-regular': ('vv-benizakura', -.03, 1.05), 'dotonbori-ramen': ('vv-aoyama', -.03, .95), 'shinsekai-student': ('vv-kurono', .03, 1.12), 'shinsekai-novelist': ('vv-kurono', -.05, .9), 'shinsekai-porter': ('vv-aoyama', -.05, 1.05), 'shinsekai-master': ('vv-benizakura', -.1, .82), 'nakasu-courier': ('vv-kurono', .04, 1.14), 'nakasu-collector': ('vv-metan', -.08, .9), 'nakasu-auctioneer': ('vv-tsumugi', -.02, 1.12), 'nakasu-hostess': ('vv-whitecul', -.07, .88)}.items():
    block = ch[ch.index(f"id: '{who}'"):]; block = block[:block.index("} },")]
    add(sp, re.findall(r"(?:greet|loses|wins): \{ ja: '([^']+)'", block), p, v)
m = load_manifest(); n = 0; odd = []
for sp, ja, pitch, speed, into, style in jobs:
    key = line_key(ja); dst = os.path.join(OUT, sp, clip_id(key) + '.m4a')
    if '--force' in sys.argv or not os.path.exists(dst):
        sid = styles[(NAME[sp], style)]; q = json.loads(vv(H, '/audio_query', {'text': written(ja), 'speaker': sid}))
        got = hira(''.join(mo['text'] for ap in q['accent_phrases'] for mo in ap['moras'])); want = hira(PUNCT.sub('', reading(ja)))
        same = lambda a: re.sub('[ーあうおいえぁぃぅぇぉっ]', '', a.replace('づ', 'ず').replace('ぢ', 'じ').replace('は', 'わ').replace('へ', 'え').replace('を', 'お'))
        if not re.search(r'\d', ja) and same(got) != same(want):
            q2 = json.loads(vv(H, '/audio_query', {'text': reading(ja).replace('てへん', 'テヘン'), 'speaker': sid})); odd.append(f'{sp} {written(ja)}\n   read {got}\n   want {want}\n   kana {hira("".join(mo["text"] for ap in q2["accent_phrases"] for mo in ap["moras"]))}')
            q = q2
        q.update(pitchScale=pitch, speedScale=speed, intonationScale=into); wav = vv(H, '/synthesis', {'speaker': sid}, json.dumps(q).encode())
        tmp = os.path.join(WORK, 'tmp.wav'); open(tmp, 'wb').write(wav); encode(tmp, dst); n += 1
    m['clips'].setdefault(key, {})[sp] = os.path.relpath(dst, OUT)
save_manifest(m); print(n, 'new clips of', len(jobs)); print('\n'.join(odd))
