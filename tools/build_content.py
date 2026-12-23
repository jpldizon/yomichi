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
import json, glob, re, sys, os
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
    # (only nouns: a verb like 擦る really is read こする)
    if not w.endswith('る'): r = re.sub(r'\s*[（(]?する[)）]?$', '', r).strip()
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
    fur = word_markup(w, hira(r))
    if '{}' in fur or (re.search(r'[\u4e00-\u9fff]', w) and '{' not in fur): fur = f'{w}{{{hira(r)}}}'   # never empty furigana
    item = {'id': f'v:{w}', 'w': w, 'r': hira(r), 'm': meaning, 'lv': lv, 'pos': pos_of(w), 'fur': fur}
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

# Jonathan Waller's N3/N2 lists (tanos.co.uk, CC BY), with JMdict ids and common spellings from
# stephenmk/yomitan-jlpt-vocab. Added after our own lists, so existing entries and levels win.
import csv as _csv
_waller = 0
# Meanings from open-anki-jlpt-decks (MIT): Waller's glosses are often obscure senses.
_deck = {}
for f in ('deck_n3.csv', 'deck_n2.csv'):
    for row in _csv.DictReader(open(os.path.join(D, f), encoding='utf8')):
        _deck.setdefault((row['expression'].strip(), hira(row['reading'].strip())), row['meaning'].strip())
# Reviewer fixes: old\tnew spelling\t[reading]\t[meaning]  or  old\tDROP\treason
_wfix = {}
if os.path.exists(os.path.join(D, 'waller_fix.tsv')):
    for l in open(os.path.join(D, 'waller_fix.tsv'), encoding='utf8'):
        p_ = l.rstrip('\n').split('\t')
        if len(p_) >= 2 and not l.startswith('#'): _wfix[p_[0].strip()] = [x.strip() for x in p_[1:]]
for lv, f in ((3, 'waller_n3.csv'), (2, 'waller_n2.csv')):
    for row in _csv.DictReader(open(os.path.join(D, f), encoding='utf8')):
        kana, kanji, m = row['kana'].strip(), row['kanji'].strip(), row['waller_definition'].strip()
        m = _deck.get((kanji or kana, hira(kana)), m).replace(', ', ',')
        fx = _wfix.get(f'{kanji or kana}|{hira(kana)}') or _wfix.get(kanji or kana)
        if fx:
            if fx[0] == 'DROP': continue
            if fx[0]: kanji = fx[0] if not re.fullmatch(r'[ぁ-んァ-ンー]+', fx[0]) else ''
            if fx[0] and not kanji: kana = fx[0]
            if len(fx) > 1 and fx[1]: kana = fx[1]
            if len(fx) > 2 and fx[2]: m = fx[2].replace(', ', ',')
        if not kana or not m: continue
        w = kanji or kana
        before = len(vocab)
        add_word(w, kana, m.replace(',', '; ', 1).replace(',', ', '), lv, f)
        _waller += len(vocab) - before

# readings UniDic gets wrong in these sentences (checked by hand)
FIX = {'十個': 'じっこ', '注意深': 'ちゅういぶか', '六十歳': 'ろくじゅっさい', '一点': 'いってん', '第一線': 'だいいっせん', '人手不足': 'ひとでぶそく', '睡眠不足': 'すいみんぶそく', '寝不足': 'ねぶそく', '一晩中': 'ひとばんじゅう', '一日中': 'いちにちじゅう', '一晩': 'ひとばん', '一週間': 'いっしゅうかん', '三十分': 'さんじゅっぷん', '三分': 'さんぷん', '今夜中': 'こんやじゅう', '日曜日': 'にちようび', '火曜日': 'かようび', '水曜日': 'すいようび', '木曜日': 'もくようび', '金曜日': 'きんようび', '土曜日': 'どようび', '誕生日': 'たんじょうび', '古新聞': 'ふるしんぶん', '日本': 'にほん', '一回': 'いっかい', '何時': 'なんじ', '富士山': 'ふじさん', '月曜日': 'げつようび', '洗濯物': 'せんたくもの', '私': 'わたし', '三日月': 'みかづき', '先々月': 'せんせんげつ', '出入り口': 'でいりぐち'}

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

# ---------- Grammar Forge sentences: pieces (dictionary forms), particle slots, conjugated predicate ----------
# Only clean structures are used: 2–4 noun/adverb pieces (each with at most one particle) and one verb or
# i-adjective predicate at the end, so every stage has an unambiguous, checkable answer.
FORGE_PARTICLES = {'は', 'が', 'を', 'に', 'で', 'と', 'へ', 'も', 'から', 'まで', 'より', 'には', 'では', 'へは', 'とは'}
FORM_LABELS = [('ていません', 'polite ている negative', None), ('ていました', 'polite ている past', None), ('ています', 'polite ている', None),
               ('でいます', 'polite ている', None), ('ていた', 'plain ている past', None), ('でいた', 'plain ている past', None), ('ている', 'plain ている', None), ('でいる', 'plain ている', None),
               ('ませんでした', 'polite past negative', 'masendeshita'), ('ました', 'polite past', 'mashita'), ('ません', 'polite negative', 'masen'),
               ('ましょう', "polite 'let's'", 'mashou'), ('ます', 'polite present', 'masu'), ('なかった', 'plain past negative', 'nakatta'),
               ('たい', "'want to'", 'tai'), ('ない', 'plain negative', 'nai'),
               ('た', 'plain past', 'ta'), ('だ', 'plain past', 'ta')]
_UNIT = re.compile(r'([\u3400-\u9fff々〆ヶ0-9０-９]+)\{([^}]*)\}|(.)', re.S)
def markup_slice(markup, a, b):
    """The furigana markup for plain-text characters a..b of a sentence (its checked readings), or None if a reading group is cut."""
    out, pos = [], 0
    for m in _UNIT.finditer(markup):
        txt = m.group(1) or m.group(3); n = len(txt)
        if pos >= a and pos + n <= b: out.append(m.group(0))
        elif pos < b and pos + n > a: return None
        pos += n
    return ''.join(out)

def forge_of(sent):
    plain = re.sub(r'\{[^}]*\}', '', sent['ja'])
    if not plain.endswith('。') or plain.count('。') > 1: return None
    allt = list(T(plain[:-1])); start = {}; q = 0
    for t in allt: q = plain.find(t.surface, q); start[id(t)] = q; q += len(t.surface)
    toks = [t for t in allt if t.surface not in ('、',)]
    if not toks: return None
    # predicate: the last verb or i-adjective; a て+いる/ある tail belongs to the verb before it
    idx = [i for i, t in enumerate(toks) if t.feature.pos1 in ('動詞', '形容詞')]
    if not idx: return None
    p = idx[-1]
    if toks[p].feature.pos2 == '非自立可能' and toks[p].feature.orthBase in ('いる', '居る', 'ある', '有る') and p >= 2 and toks[p - 1].surface in ('て', 'で'):
        p = p - 2 if toks[p - 2].feature.pos1 == '動詞' else p
    tail = toks[p + 1:]
    if any(t.feature.pos1 not in ('助動詞', '動詞') and t.surface not in ('て', 'で') for t in tail): return None
    main = toks[p]
    suru_noun = ''
    if main.feature.pos1 == '動詞' and main.feature.orthBase in ('為る', 'する') and p > 0 and toks[p - 1].feature.pos1 == '名詞' and 'サ変' in (toks[p - 1].feature.pos3 or ''):
        suru_noun = toks[p - 1].surface; p -= 1              # 勉強します → 勉強する
    elif main.feature.pos1 == '動詞' and main.feature.pos2 == '非自立可能' and p > 0 and toks[p - 1].feature.pos1 == '名詞': return None
    chunks, cur, curp = [], [], ''
    def close():
        nonlocal cur, curp
        if cur: chunks.append((''.join(t.surface for t in cur), curp, cur))
        cur, curp = [], ''
    pre = toks[:p]
    for i, t in enumerate(pre):
        f = t.feature
        nxt = pre[i + 1] if i + 1 < len(pre) else None
        # modifiers stay with their noun: この本, 赤い車, 静かな部屋
        if f.pos1 == '連体詞' or (f.pos1 == '形容詞' and nxt is not None and nxt.feature.pos1 == '名詞') or f.pos1 == '形状詞':
            close(); cur.append(t); continue
        if f.pos1 == '助動詞' and t.surface == 'な' and cur and cur[-1].feature.pos1 == '形状詞':
            cur.append(t); continue
        if f.pos1 in ('名詞', '代名詞', '接頭辞', '接尾辞'):
            if curp: close()
            if cur and cur[-1].surface in ('ごろ', '頃', 'ころ') and f.pos1 != '接尾辞': close()
            if cur and cur[-1].feature.pos3 == '副詞可能' and cur[-1].feature.pos1 == '名詞' and f.pos1 == '名詞' and len(cur) == 1 and f.pos2 != '数詞': close()
            cur.append(t)
        elif f.pos1 == '副詞':
            close(); cur.append(t)
            close()
        elif f.pos1 == '助詞' and f.pos2 in ('格助詞', '係助詞', '副助詞') and cur:
            curp += t.surface
            if curp not in FORGE_PARTICLES and not any(x.startswith(curp) for x in FORGE_PARTICLES): return None
        else: return None
    close()
    if any(w.endswith(('こと', 'うえ', 'ところ', 'わけ')) for w, _, _ in chunks) or main.feature.orthBase in ('限る',): return None
    if any(w in ('一段', '一層', 'それ') and prt == 'と' for w, prt, _ in chunks) or main.feature.orthBase in ('過ぎる',) and any(prt == 'に' for _, prt, _ in chunks): return None
    if not 2 <= len(chunks) <= 4 or any(c[1] and c[1] not in FORGE_PARTICLES for c in chunks): return None
    if not any(c[1] for c in chunks): return None
    if any(c[2] and c[2][-1].feature.pos1 == '形状詞' and not c[1] for c in chunks): return None   # a bare na-adjective piece is a predicate, not a piece
    dict_form = (suru_noun + 'する') if suru_noun else main.feature.orthBase
    if dict_form == '為る': dict_form = 'する'
    conj = ''.join(t.surface for t in toks[p:])
    a0 = start[id(toks[p])]
    conj_m = markup_slice(sent['ja'], a0, len(plain) - 1)
    if conj_m is None: return None
    conj_r = re.sub(r'[\u3400-\u9fff々〆ヶ0-9０-９]+\{([^}]*)\}', r'\1', conj_m)
    label = next(((lab, key) for end, lab, key in FORM_LABELS if conj.endswith(end)), None)
    if label and any(t.feature.pos1 == '助動詞' and t.feature.orthBase in ('れる', 'られる') for t in toks[p + 1:]):
        label = ('passive ' + label[0], None)
    if conj == dict_form: label = ('plain present', None)
    if main.feature.pos1 == '形容詞' and conj.endswith('です'): label = ('polite' + (' past' if 'かった' in conj else ''), None)
    if not label: return None
    fur = lambda w: seen[w]['fur'] if w in seen else build(w, FIX)[0].replace('言{ゆ}う', '言{い}う')
    groups = re.findall(r'[\u3400-\u9fff々〆ヶ0-9０-９]+\{[^}]*\}', conj_m)
    runs = re.findall(r'[\u3400-\u9fff々〆ヶ]+', dict_form)
    if runs and len(runs) == len(groups) and all(g.startswith(r + '{') for r, g in zip(runs, groups)):
        it = iter(groups); dict_m = re.sub(r'[\u3400-\u9fff々〆ヶ]+', lambda m: next(it), dict_form)
    elif not runs: dict_m = dict_form
    else: return None   # irregular stem (来る) or a reading we can't carry over: skip rather than guess
    def piece_markup(w, c):
        a = start[id(c[0])]; b = start[id(c[-1])] + len(c[-1].surface)
        return markup_slice(sent['ja'], a, b) or fur(w)
    pieces = [{'w': piece_markup(w, c), 'p': prt, 'adv': c[0].feature.pos1 == '副詞' or c[0].feature.pos3 == '副詞可能'} for w, prt, c in chunks]
    motion = dict_form in ('行く', '来る', '帰る', '戻る', '向かう', '出かける')
    return {'id': 'f:' + sent['id'], 'lv': sent['lv'], 'en': sent['en'], 'reg': sent.get('reg', ''), 'pieces': pieces,
            'pred': {'dict': dict_m, 'conj': conj, 'conjR': conj_r, 'label': label[0], 'form': label[1], 'verb': f'v:{dict_form}' if dict_form in seen else None, 'motion': motion}}
forge = [f for f in (forge_of(x) for x in sentences) if f]

# ---------- Ofuda Workshop: a "blessing" sentence for each word (the Bind step) ----------
# The shortest checked sentence at a fitting level that uses the word (by lemma), with the word's span blanked
# and the kana of the span as the answer, so a conjugated form (飲みます) is typed as it appears.
GOOD_TAILS = ('ます', 'ました', 'ません', 'ませんでした', 'ない', 'なかった', 'たい', 'です', 'でした', 'た', 'だ')
def blessing_index():
    cands = {}
    for snt in sentences:
        plain = re.sub(r'\{[^}]*\}', '', snt['ja'])
        if len(plain) > 24 or plain.count('。') > 1: continue
        allt = list(T(plain)); q = 0; start = {}
        for t in allt: q = plain.find(t.surface, q); start[id(t)] = q; q += len(t.surface)
        for i, t in enumerate(allt):
            lem = t.feature.orthBase or t.surface
            j = i + 1
            if t.feature.pos1 in ('動詞', '形容詞'):
                while j < len(allt) and (allt[j].feature.pos1 == '助動詞' or allt[j].surface in ('て', 'で', 'た', 'だ')): j += 1
                surf = ''.join(x.surface for x in allt[i:j])
                # beginner-friendly forms only: dictionary form or a standard polite/plain ending, and nothing verb-like after it
                if not (surf == lem or surf.endswith(GOOD_TAILS)): continue
                if j < len(allt) and allt[j].feature.pos1 in ('動詞', '形容詞', '助動詞'): continue
            a = start[id(t)]; b = start[id(allt[j - 1])] + len(allt[j - 1].surface)
            score = len(plain) + (12 if snt['lv'] < 5 else 0) * 0 + (8 if snt.get('reg') == 'casual' else 0)
            for key in {lem, t.surface}:
                prev = cands.get(key)
                lvpen = 0
                if prev is None or score < prev[0]:
                    cands[key] = (score, snt, a, b)
    return cands
_BL = blessing_index()
def blessing_for(v):
    c = _BL.get(v['w'])
    if not c: return None
    _, snt, a, b = c
    if snt['lv'] < v['lv'] - 1: return None          # the sentence is two levels harder than the word: skip
    span = markup_slice(snt['ja'], a, b)
    if span is None: return None
    before = markup_slice(snt['ja'], 0, a); after = markup_slice(snt['ja'], b, len(re.sub(r'\{[^}]*\}', '', snt['ja'])))
    if before is None or after is None: return None
    ans = re.sub(r'[\u3400-\u9fff々〆ヶ0-9０-９]+\{([^}]*)\}', r'\1', span)
    if re.search(r'[\u3400-\u9fff]', ans): return None      # a kanji without a reading group: skip
    return {'pre': before, 'post': after, 'ans': hira(ans), 'surf': re.sub(r'\{[^}]*\}', '', span), 'en': snt['en'], 'sid': snt['id']}
for v in vocab:
    bl = blessing_for(v)
    if bl: v['bl'] = bl

# words with two equally common readings (language review, 23 Dec): accept either when typed
ALT_READ = {'頬': ['ほお', 'ほほ'], '二十歳': ['はたち', 'にじゅっさい'], '毎月': ['まいげつ', 'まいつき'], '毎年': ['まいねん', 'まいとし'], '昨夜': ['ゆうべ', 'さくや'], '今日': ['こんにち'] * 0}
for v in vocab:
    alt = [a for a in ALT_READ.get(v['w'], []) if a != v['r']]
    if alt: v['alt'] = alt

# blessing sentences written by the language reviewer (tools/data/blessings/out*.tsv) fill the gaps; they go
# through the same furigana build, reading fixes and form rules as every other sentence
def span_blessing(markup, en, w):
    plain = re.sub(r'\{[^}]*\}', '', markup)
    allt = list(T(plain)); q = 0; start = {}
    for t in allt: q = plain.find(t.surface, q); start[id(t)] = q; q += len(t.surface)
    for i, t in enumerate(allt):
        if (t.feature.orthBase or t.surface) != w and t.surface != w:
            # multi-token words (e.g. 日曜日 split by the tokenizer): match by surface run
            if not plain[start[id(t)]:].startswith(w) or len(t.surface) >= len(w): continue
            k = i; acc = ''
            while k < len(allt) and len(acc) < len(w): acc += allt[k].surface; k += 1
            if acc != w: continue
            a = start[id(t)]; b = a + len(w)
        else:
            j = i + 1
            if t.feature.pos1 in ('動詞', '形容詞'):
                while j < len(allt) and (allt[j].feature.pos1 == '助動詞' or allt[j].surface in ('て', 'で', 'た', 'だ')): j += 1
                surf = ''.join(x.surface for x in allt[i:j])
                if not (surf == (t.feature.orthBase or t.surface) or surf.endswith(GOOD_TAILS)): continue
            a = start[id(t)]; b = start[id(allt[j - 1])] + len(allt[j - 1].surface)
        span = markup_slice(markup, a, b); before = markup_slice(markup, 0, a); after = markup_slice(markup, b, len(plain))
        if span is None or before is None or after is None: return None
        ans = re.sub(r'[\u3400-\u9fff々〆ヶ0-9０-９]+\{([^}]*)\}', r'\1', span)
        if re.search(r'[\u3400-\u9fff]', ans): return None
        return {'pre': before, 'post': after, 'ans': hira(ans), 'surf': re.sub(r'\{[^}]*\}', '', span), 'en': en, 'sid': 'bl:' + w}
    return None
_authored = 0; _rejected = []
for fn in sorted(glob.glob(os.path.join(os.path.dirname(__file__), 'data/blessings/out*.tsv'))):
    for line in open(fn, encoding='utf-8'):
        parts = line.rstrip('\n').split('\t')
        if len(parts) < 3 or parts[1].strip() in ('', 'SKIP'): continue
        w, ja, en = parts[0].strip(), parts[1].strip(), parts[2].strip()
        v = seen.get(w)
        if not v or 'bl' in v: continue
        markup = build(ja, FIX)[0]
        bl = span_blessing(markup, en, w)
        # HINT: a close synonym could also fill the blank, so the first kana is shown
        if bl and len(parts) > 3 and parts[3].strip() == 'HINT': bl['hint'] = 1
        if bl: v['bl'] = bl; _authored += 1
        else: _rejected.append(w)
# answers a player may naturally type instead (language review): accepted in the Bind step
BLESS_ALT = {'やはり': ['やっぱり'], '一度': ['いっかい'], '看護婦': ['かんごし']}
for v in vocab:
    if 'bl' in v and v['w'] in BLESS_ALT and v['bl']['ans'] == v['r']: v['bl']['alts'] = BLESS_ALT[v['w']]
print('Waller words added', _waller)
print('authored blessings', _authored, '| rejected by form rules', len(_rejected), ' '.join(_rejected[:20]))

# grammar scrolls: the reviewer's rule line and two more examples per N5 point
for _gs in sorted(glob.glob(os.path.join(os.path.dirname(__file__), 'data/blessings/grammar_*_out.tsv'))):
    gby = {g['id']: g for g in grammar}
    for line in open(_gs, encoding='utf-8'):
        p2 = line.rstrip('\n').split('\t')
        if len(p2) < 6 or p2[0] not in gby: continue
        g = gby[p2[0]]
        exs = [{'ja': build(p2[2], FIX)[0], 'en': p2[3]}, {'ja': build(p2[4], FIX)[0], 'en': p2[5]}]
        g['scroll'] = {'rule': p2[1], 'ex': [e for e in exs if re.sub(r'\{[^}]*\}', '', e['ja']).count(g['target']) == 1]}
    print('grammar scrolls', sum(1 for g in grammar if 'scroll' in g))

# ---------- combat eligibility: the kanji words each item needs ----------
# Every content word written with kanji (by dictionary form). Combat only uses an item when all of them are words
# the player has made into set ofuda (Learn -> Combat -> Review). Proper nouns (names, places) don't count.
def kanji_words(markup):
    plain = re.sub(r'\{[^}]*\}', '', markup)
    out = []
    for t in T(plain):
        f = t.feature
        if f.pos1 not in ('名詞', '動詞', '形容詞', '副詞', '形状詞', '代名詞', '連体詞', '接頭辞', '接尾辞') or f.pos2 == '固有名詞': continue
        lem = f.orthBase or t.surface
        if re.search(r'[\u3400-\u9fff]', t.surface) and lem not in out: out.append(lem)
    return out
for x in sentences: x['kw'] = kanji_words(x['ja'])
for r in readings:
    r['kw'] = kanji_words(r['text'] + ''.join(q['q'] + ''.join(q['choices']) for q in r['questions']))
for g in grammar:
    g['kw'] = kanji_words(g['ex'])
    for c2 in g.get('ctx', []): c2['kw'] = kanji_words(c2['ex'])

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
json.dump({'vocab': vocab, 'grammar': grammar, 'sentences': sentences, 'readings': readings, 'kanjiLook': look, 'forge': forge}, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

def count(xs, k='lv'):
    c = {}
    for x in xs: c[x[k]] = c.get(x[k], 0) + 1
    return dict(sorted(c.items(), reverse=True))
print('vocab', len(vocab), count(vocab), '| with conjugation class', sum(1 for v in vocab if 'cls' in v))
print('grammar', len(grammar), count(grammar))
print('sentences', len(sentences), count(sentences), '| readings', len(readings))
print('forge sentences', len(forge), count(forge))
print('blessings', sum(1 for v in vocab if 'bl' in v), 'of', len(vocab), '| N5', sum(1 for v in vocab if 'bl' in v and v['lv'] == 5), 'of', sum(1 for v in vocab if v['lv'] == 5))
print('kanji look-alikes for', len(look), 'kanji, e.g.', {k: look[k][:4] for k in ['駅', '雨', '待', '晴', '話'] if k in look})
print('size', os.path.getsize(OUT) // 1024, 'KB')
print(f'{len(issues)} issues')
for s in issues[:60]: print('  ', s)
