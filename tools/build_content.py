"""Build Yomichi's curriculum from source data into src/content/curriculum.json.

Sources (tools/data):
  jlpt_n5_words.json, jlpt_n4_words.json  N5/N4 vocabulary (word, reading, meaning)
  vocab_n3_n2.txt                         N3/N2 vocabulary written for Yomichi (readings cross-checked)
  grammar_331.txt                         330 grammar points N5–N2 with an example each
  practice.js                             graded sentences with furigana (shadowing lines)

UniDic (fugashi) gives part of speech, verb class for the conjugator, and furigana for the grammar
examples. Anything it cannot align or that disagrees with a written reading is reported, never guessed.
Run: python3 tools/build_content.py
"""
import json, re, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from jacheck import T, hira, has_kanji, build  # noqa: E402

D = os.path.join(HERE, 'data')
OUT = os.path.join(HERE, '..', 'src', 'content', 'curriculum.json')
issues = []

def word_class(w):
    """conjugation class for the in-game conjugator, from UniDic"""
    toks = list(T(w))
    if w.endswith('する') and len(w) > 2: return 'suru'
    if w in ('する', '為る'): return 'suru'
    if w.endswith('来る') or w == 'くる': return 'kuru'
    if not toks: return None
    f = toks[-1].feature if len(toks) > 1 else toks[0].feature
    pos = f.pos1; ct = f.cType or ''
    if pos == '動詞':
        if ct.startswith('五段'): return 'godan'
        if ct.startswith('上一段') or ct.startswith('下一段'): return 'ichidan'
        if ct.startswith('サ行'): return 'suru'
        if ct.startswith('カ行'): return 'kuru'
    if pos == '形容詞' and len(toks) == 1: return 'i-adj'
    if pos == '形状詞' and len(toks) == 1: return 'na-adj'
    return None

def pos_of(w):
    toks = list(T(w))
    if not toks: return 'other'
    p = toks[-1].feature.pos1 if w.endswith(('する', 'い', 'る', 'う', 'く', 'ぐ', 'す', 'つ', 'ぬ', 'ぶ', 'む')) else toks[0].feature.pos1
    return {'名詞': 'noun', '動詞': 'verb', '形容詞': 'adj', '形状詞': 'adj', '副詞': 'adverb',
            '感動詞': 'expression', '代名詞': 'noun', '連体詞': 'adj', '接続詞': 'conj'}.get(p, 'other')

def unidic_reading(w):
    return ''.join(hira(t.feature.kana) if t.feature.kana and t.feature.kana != '*' else hira(t.surface) for t in T(w))

def word_markup(w, r):
    """furigana markup for a single word given its full reading (okurigana aligned)"""
    if not has_kanji(w): return w
    fur, kana, *_rest = build(w, {})
    if hira(kana) == hira(r): return fur
    # tokenizer read it differently: fall back to whole-word ruby with the list's reading
    m = re.match(r'^(.*?)([ぁ-ん]*)$', w); stem, oku = m.group(1), m.group(2)
    if oku and r.endswith(oku): return f'{stem}{{{r[:-len(oku)]}}}{oku}'
    return f'{w}{{{r}}}'

vocab, seen = [], {}
# entries in the imported N5/N4 lists that JMdict shows are wrong
WORD_FIX = {('伯父', 'おじさん'): ('伯父さん', 'おじさん'), ('お金持ち', 'かねもち'): ('お金持ち', 'おかねもち'),
            ('堅', 'かたい'): ('堅い', 'かたい'), ('真中', 'まんなか'): ('真ん中', 'まんなか')}
def add_word(w, r, m, lv, src):
    w = re.sub(r'[（(].*?[)）]', '', w).strip()
    w = re.split(r'[、,/・]', w)[0].strip().lstrip('～〜~')
    r = re.split(r'[、,/・]', r)[0].strip().lstrip('～〜~') if r else ''
    if not w or re.search(r'[A-Za-z0-9]', w): return
    if not r: r = hira(w)
    # imported lists sometimes carry "(する)" in the reading, or the kanji form in the reading column
    if not w.endswith('する'): r = re.sub(r'\s*[（(]?する[)）]?$', '', r).strip()
    if re.search(r'[\u4e00-\u9fff]', r): w, r = (r, w) if not re.search(r'[\u4e00-\u9fff]', w) else (w, hira(w))
    w, r = WORD_FIX.get((w, r), (w, r))
    key = w
    if key in seen:  # keep the lower (official) level
        return
    senses = [x.strip() for x in re.split(r'[;]', m) if x.strip() and '--' not in x]
    meaning = '; '.join(senses[:2]) or re.sub(r'\s*--.*?--\s*', ' ', m).strip(' ,')
    meaning = re.sub(r'\s*,?\s*--.*$', '', meaning)
    meaning = re.sub(r'\s+', ' ', meaning)[:60].rstrip(', ')
    if not meaning: meaning = re.sub(r'\s+', ' ', m.replace('--', '')).strip()[:60]
    item = {'id': f'v:{w}', 'w': w, 'r': hira(r), 'm': meaning, 'lv': lv, 'pos': pos_of(w), 'fur': word_markup(w, hira(r))}
    c = word_class(w)
    if c: item['cls'] = c
    seen[key] = item; vocab.append(item)

for lv, f in ((5, 'jlpt_n5_words.json'), (4, 'jlpt_n4_words.json')):
    for x in json.load(open(os.path.join(D, f))):
        add_word(x['w'], x['r'], x['m'], lv, f)
for line in open(os.path.join(D, 'vocab_n3_n2.txt'), encoding='utf8'):
    line = line.strip()
    if not line or line.startswith('#'): continue
    w, r, m, lv = line.split('|')
    ur = unidic_reading(w)
    if hira(ur) != hira(r): issues.append(f'reading check: {w} written {r}, UniDic {ur}')
    add_word(w, r, m, int(lv), 'vocab_n3_n2')

# readings UniDic gets wrong in these sentences (checked by hand)
FIX = {'十個': 'じっこ', '注意深': 'ちゅういぶか', '六十歳': 'ろくじゅっさい', '一点': 'いってん', '第一線': 'だいいっせん', '人手不足': 'ひとでぶそく', '睡眠不足': 'すいみんぶそく', '寝不足': 'ねぶそく', '一晩中': 'ひとばんじゅう', '一日中': 'いちにちじゅう', '一晩': 'ひとばん', '一週間': 'いっしゅうかん', '三十分': 'さんじゅっぷん', '三分': 'さんぷん', '今夜中': 'こんやじゅう', '日曜日': 'にちようび', '火曜日': 'かようび', '水曜日': 'すいようび', '木曜日': 'もくようび', '金曜日': 'きんようび', '土曜日': 'どようび', '誕生日': 'たんじょうび', '古新聞': 'ふるしんぶん', '日本': 'にほん', '一回': 'いっかい', '何時': 'なんじ', '富士山': 'ふじさん', '月曜日': 'げつようび', '洗濯物': 'せんたくもの', '私': 'わたし'}

# ---------- N3/N2 vocabulary with example sentences (each example also becomes a context sentence) ----------
vocab_examples = []
for f in ('vocab_n3_ex.txt', 'vocab_n2_ex.txt'):
    for line in open(os.path.join(D, f), encoding='utf8'):
        line = line.rstrip('\n')
        if not line or line.startswith('#'): continue
        w, r, m, lv, ex, exen = line.split('|')
        ur = unidic_reading(w)
        if hira(ur) != hira(r): issues.append(f'reading check: {w} written {r}, UniDic {ur}')
        add_word(w, r, m, int(lv), f)
        vocab_examples.append((w, r, int(lv), ex, exen))

# ---------- grammar ----------
grammar = []
for i, line in enumerate(open(os.path.join(D, 'grammar_331.txt'), encoding='utf8')):
    p = line.rstrip('\n').split('|')
    if len(p) < 7: continue
    pat, lv, conn, fn, en, ex, exen = p[:7]
    m = re.search(r'【(.+?)】', ex)
    if not m: issues.append(f'grammar without target: {pat}'); continue
    target = m.group(1)
    plain = ex.replace('【', '').replace('】', '')
    fur, kana, plain2, toks, spans, iss, tokread = build(plain, FIX)
    for s in iss: issues.append(f'grammar {pat}: {s}')
    # mark the target inside the furigana markup by locating its text
    grammar.append({'id': f'g:{pat}', 'pat': pat, 'lv': int(lv), 'conn': conn, 'fn': fn, 'en': en,
                    'ex': fur, 'exPlain': plain, 'target': target, 'exEn': exen})

# ---------- sentences ----------
src = open(os.path.join(D, 'practice.js'), encoding='utf8').read()
data = json.loads(src[src.index('{'):src.rstrip().rstrip(';').rindex('}') + 1])
sentences = [{'id': f's:{i}', 'ja': s['ja'], 'en': s['en'], 'lv': s['lv'], 'scene': s.get('scene', ''), 'reg': s.get('reg', ''), **({'g': s['g']} if s.get('g') else {})}
             for i, s in enumerate(data['shadow'])]
# vocabulary examples -> sentences (the word's verified reading must survive in the furigana)
for w, r, lv, ex, exen in vocab_examples:
    plain_ex = re.sub(r'\{[^}]*\}', '', ex)
    stem = re.sub(r'[\u3040-\u309f]+$', '', w) or (w[:-1] if len(w) > 2 else w)
    if stem not in plain_ex: issues.append(f'example lacks {w}: {plain_ex}'); continue
    fur, kana, plain2, toks, spans, iss, tokread = build(ex, FIX)
    for x in iss: issues.append(f'example {plain_ex}: {x}')
    wm = seen[w]['fur'] if w in seen else ''
    first = re.match(r'([\u4e00-\u9fff々]+)\{([^}]*)\}', wm)
    if first and f'{first.group(1)}{{' in fur and f'{first.group(1)}{{{first.group(2)}}}' not in fur and first.group(0) not in fur:
        got = re.search(re.escape(first.group(1)) + r'\{([^}]*)\}', fur)
        issues.append(f'example reading: {w} should be {first.group(2)}, got {got.group(1) if got else "?"} in {plain_ex}')
    reg = 'polite' if re.search(r'(です|ます|ください|ました|ません|でしょう)[。？！]?$', plain_ex) else 'plain'
    sid = f's:v{w}'; k = 2
    while any(x['id'] == sid for x in sentences): sid = f's:v{w}#{k}'; k += 1
    sentences.append({'id': sid, 'ja': fur, 'en': exen, 'lv': seen[w]['lv'] if w in seen else lv, 'scene': 'example', 'reg': reg, 'word': f'v:{w}'})

# N3–N2 sentences written for Yomichi: each is also an extra context for its grammar point
G = {g['pat']: g for g in grammar}
REGS = {'plain', 'polite', 'keigo', 'kansai'}
for i, line in enumerate(open(os.path.join(D, 'sentences_n3_n2.txt'), encoding='utf8')):
    line = line.rstrip('\n')
    if not line or line.startswith('#'): continue
    pat, lv, scene, reg, ex, en = line.split('|')
    m = re.search(r'【(.+?)】', ex)
    if pat not in G: issues.append(f'sentence for unknown grammar point {pat}'); continue
    if reg not in REGS: issues.append(f'unknown register {reg}: {ex}')
    if not m: issues.append(f'sentence without target: {ex}'); continue
    plain = ex.replace('【', '').replace('】', '')
    fur, kana, plain2, toks, spans, iss, tokread = build(ex.replace('【', '').replace('】', ''), FIX)
    for x in iss: issues.append(f'sentence {plain}: {x}')
    if int(lv) != G[pat]['lv']: issues.append(f'level differs from grammar point {pat}: {plain}')
    sentences.append({'id': f's:y{i}', 'ja': fur, 'en': en, 'lv': int(lv), 'scene': scene, 'reg': reg, 'g': pat})
    plain = re.sub(r'\{[^}]*\}', '', plain)
    G[pat].setdefault('ctx', []).append({'ex': fur, 'exPlain': plain, 'target': m.group(1), 'exEn': en, 'reg': reg})

readings = [{'id': f'r:{r["id"]}', 'title': r['title'], 'text': r['text'], 'en': r['en'], 'lv': r['lv'], 'questions': r['questions']} for r in data['readings']]

# ---------- tile boundaries for speaking tiles: phrase ends found by the tokenizer, not by guessing kana ----------
def phrase_cuts(markup):
    written = re.sub(r'\{[^}]*\}', '', markup)
    toks = list(T(written)); cuts = []; pos = 0
    for i, t in enumerate(toks):
        pos = written.find(t.surface, pos) + len(t.surface)
        nxt = toks[i + 1] if i + 1 < len(toks) else None
        if not nxt: break
        p1, n1 = t.feature.pos1, nxt.feature.pos1
        if p1 == '補助記号' and t.surface in '、。': cuts.append(pos); continue
        if p1 == '助詞' and n1 not in ('助詞', '助動詞', '補助記号', '接尾辞') and t.feature.pos2 != '準体助詞':
            cuts.append(pos)
    return cuts
for s_ in sentences: s_['cut'] = phrase_cuts(s_['ja'])

# ---------- dictionary check (JMdict): readings that aren't real for that word anywhere are flagged ----------
import gzip
_jm = os.path.join(D, 'jmdict_readings.json.gz')
JM = json.load(gzip.open(_jm, 'rt', encoding='utf8')) if os.path.exists(_jm) else {}
if not JM: issues.append('JMdict index missing: run tools/fetch_jmdict.sh to enable the dictionary check')
def jm_ok(form, reading):
    rs = JM.get(form)
    return None if rs is None else hira(reading) in {hira(r) for r in rs}
for v in vocab:
    ok = jm_ok(v['w'], v['r'])
    if ok is False: issues.append(f"JMdict: {v['w']} read {v['r']}, dictionary has {'/'.join(JM[v['w']][:4])}")
SEG = re.compile(r'([\u4e00-\u9fff々]+)\{([^}]*)\}([\u3040-\u309f]{0,3})')
for x in sentences:
    for m in SEG.finditer(x['ja']):
        run, rd, oku = m.groups()
        # fine if any dictionary form here (the run alone, or with some okurigana) allows this reading;
        # flagged only when known forms exist and none of them does
        checks = [jm_ok(run + oku[:n], rd + oku[:n]) for n in range(len(oku) + 1)]
        if False in checks and True not in checks and len(run) > 1:
            issues.append(f"JMdict: {run}{{{rd}}}{oku} in {x['id']} — dictionary: {'/'.join((JM.get(run) or [])[:4])}")

# ---------- kanji look-alikes (for the kanji defense's decoys) ----------
# Render every kanji in the vocabulary with a Japanese font and compare the shapes: blurred bitmaps,
# cosine similarity. Decoys are drawn from kanji the curriculum teaches, so they are real characters.
def kanji_lookalikes(chars, top=6):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 56, index=0)  # JP face
    chars = sorted(chars); vecs = []
    for ch in chars:
        im = Image.new('L', (64, 64), 0); d = ImageDraw.Draw(im)
        d.text((32, 34), ch, font=font, fill=255, anchor='mm')
        a = np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32).ravel()
        a -= a.mean(); n = np.linalg.norm(a); vecs.append(a / n if n else a)
    M = np.stack(vecs); S = M @ M.T; np.fill_diagonal(S, -1)
    out = {}
    for i, ch in enumerate(chars):
        idx = np.argsort(-S[i])[:top]
        out[ch] = [chars[j] for j in idx]
    return out
KCH = sorted({ch for v in vocab for ch in v['w'] if re.match(r'[\u4e00-\u9fff]', ch)})
look = kanji_lookalikes(KCH)

# 明日 is あす in formal speech (forecasts, announcements) but あした in casual speech
for x in sentences:
    if x.get('reg') in ('plain', 'kansai'): x['ja'] = x['ja'].replace('明日{あす}', '明日{あした}')
_ids = [x['id'] for x in vocab + grammar + sentences]
for d_ in sorted({i for i in _ids if _ids.count(i) > 1}): issues.append(f'duplicate id: {d_}')
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'vocab': vocab, 'grammar': grammar, 'sentences': sentences, 'readings': readings, 'kanjiLook': look}, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

def count(xs, k='lv'):
    c = {}
    for x in xs: c[x[k]] = c.get(x[k], 0) + 1
    return dict(sorted(c.items(), reverse=True))
print('vocab', len(vocab), count(vocab), '| with conjugation class', sum(1 for v in vocab if 'cls' in v))
print('grammar', len(grammar), count(grammar))
print('sentences', len(sentences), count(sentences), '| readings', len(readings))
print('kanji look-alikes for', len(look), 'kanji, e.g.', {k: look[k][:4] for k in ['駅', '雨', '待', '晴', '話'] if k in look})
print('size', os.path.getsize(OUT) // 1024, 'KB')
print(f'{len(issues)} issues')
for s in issues[:60]: print('  ', s)
