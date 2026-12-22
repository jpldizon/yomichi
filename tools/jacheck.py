"""Furigana builder + vocabulary/grammar checker for Yomu content."""
import json, re, sys, unicodedata
import fugashi
T = fugashi.Tagger()
C = '/home/claude/yomu2/content/'
KANJI = r'[一-龯々㐀-䶿]'
def hira(s): return ''.join(chr(ord(c)-0x60) if 'ァ'<=c<='ヶ' and c not in 'ヵヶ' else c for c in s)
def is_kana(s): return all(('ぁ'<=c<='ゟ') or ('゠'<=c<='ヿ') for c in s)
def is_kata(s): return all('゠'<=c<='ヿ' for c in s) and s
def has_kanji(s): return re.search(KANJI, s) is not None

# ---------- word lists ----------
FORMS = {}   # form -> level (5 preferred)
READ = {}    # reading -> level
def add(d,k,lv):
    if k and (k not in d or lv > d[k]): d[k]=lv
for lv,f in ((5,'jlpt_n5_words.json'),(4,'jlpt_n4_words.json')):
    for x in json.load(open(C+f)):
        ws = re.split(r'[、,/]', x['w']); rs = re.split(r'[、,/]', x['r']) if x['r'] else []
        for w in ws + rs:
            w = re.sub(r'\(.*?\)|（.*?）|～|~|\s', '', w)
            if not w: continue
            (READ if w in rs or is_kana(w) else FORMS)
            add(FORMS, w, lv)
            if is_kana(w): add(READ, w, lv)
            toks = list(T(w))
            if len(toks)==1:
                add(FORMS, toks[0].feature.lemma, lv); add(FORMS, toks[0].feature.orthBase, lv)
            if len(toks)==2 and toks[0].feature.pos1=='接頭辞':   # お茶 -> 茶 counts too
                add(FORMS, toks[1].feature.lemma, lv)
        for r in rs:
            r = re.sub(r'\(.*?\)|～|\s', '', r); add(READ, r, lv)
# grammatical / function words treated as grammar, not vocabulary
FUNC = set('より 知れる 事 こと 物 もの 為 ため 様 よう 筈 はず 積もり つもり 所 ところ 方 ほう 中 うち 内 そう みたい 位 くらい ぐらい 程 ほど 丈 だけ 許り ばかり 等 など 頃 ころ 達 たち 様 さん ちゃん 君 くん 御 お ご 的 する 為る 居る 有る 在る 成る 来る 行く 仕舞う 置く 見る 上げる 貰う 呉れる くれる'.split())
EXTRA_PROPER = set()   # filled by caller
# ---------- furigana ----------
def align(surface, reading):
    """surface with kanji+kana, reading hiragana -> list of (text, ruby|None)"""
    parts = re.findall(r'(%s+|[^一-龯々㐀-䶿]+)' % KANJI, surface)
    if not any(has_kanji(p) for p in parts): return [(surface,None)]
    pat = ''.join('(.+?)' if has_kanji(p) else '(' + re.escape(hira(p).replace('ヶ','が')) + ')' for p in parts)
    m = re.fullmatch(pat, reading)
    if not m:
        # retry with ヶ as か
        pat2 = ''.join('(.+?)' if has_kanji(p) else '(' + re.escape(hira(p).replace('ヶ','か')) + ')' for p in parts)
        m = re.fullmatch(pat2, reading)
    if not m: return None
    return [(p, m.group(i+1) if has_kanji(p) else None) for i,p in enumerate(parts)]

def parse_src(src):
    """'駅{えき}に...' -> plain text, list of manual spans (start,end,ruby)"""
    plain=''; spans=[]
    for m in re.finditer(r'([^{}]+?)\{([^}]*)\}|([^{}]+?)(?=[^{}]*?(?:\{|$))', src):
        pass
    i=0; out=''
    for m in re.finditer(r'\{([^}]*)\}', src):
        chunk = src[i:m.start()]
        # the kanji run immediately before the brace
        k = re.search(r'%s+$' % KANJI, chunk)
        if not k: raise ValueError('brace without kanji: '+src)
        out += chunk[:k.start()]
        s = len(out); out += k.group(0); spans.append((s, len(out), m.group(1)))
        i = m.end()
    out += src[i:]
    return out, spans

def build(src, overrides, pre=None):
    """returns furigana text, kana reading, token list, issues"""
    # apply global overrides (only on text outside manual braces)
    plain, spans = pre if pre else parse_src(src)
    spans = list(spans)
    for w, r in overrides.items():
        for mm in re.finditer(re.escape(w), plain):
            a,b = mm.span()
            if any(not (b<=s or a>=e) for s,e,_ in spans): continue
            spans.append((a,b,r))
    spans.sort()
    toks = list(T(plain)); pos=0; segs=[]; issues=[]; tokinfo=[]
    for t in toks:
        s = plain.find(t.surface, pos); e = s+len(t.surface); pos=e
        f=t.feature; tokinfo.append((s,e,t))
        if any(not (e<=a or s>=b) for a,b,_ in spans):
            segs.append(('MAN', s, e)); continue
        if not has_kanji(t.surface): segs.append((t.surface,None,(s,e),False)); continue
        rd = hira(f.kana or '')
        al = align(t.surface, rd) if rd and rd!='*' else None
        if al is None: issues.append(f'ALIGN? {t.surface}/{rd}'); al=[(t.surface, rd or '?')]
        whole = bool(re.fullmatch(KANJI+'+', t.surface))
        for x,r in al: segs.append((x,r,(s,e),whole))
    # emit, merging adjacent kanji-only auto segments and handling manual spans
    out=''; done_man=set(); last_kanji_ruby=False
    man_at = {a:(a,b,r) for a,b,r in spans}
    i=0; res=[]
    for sg in segs:
        if sg[0]=='MAN':
            _,s,e = sg
            # emit plain chars s..e, inserting manual rubies
            j=s; buf=''
            def flush(buf):
                if not buf: return
                if not has_kanji(buf): res.append([buf,None,True]); return
                for tt in T(buf):
                    rd2 = hira(tt.feature.kana or '')
                    al2 = align(tt.surface, rd2) if has_kanji(tt.surface) and rd2 else [(tt.surface,None)]
                    if al2 is None: issues.append('ALIGN? '+tt.surface); al2=[(tt.surface,rd2)]
                    for x,r in al2: res.append([x,r,True])
            while j<e:
                if j in man_at and j not in done_man:
                    flush(buf); buf=''
                    a,b,r = man_at[j]; res.append([plain[a:b], r, True]); done_man.add(j); j=b
                elif any(a<=j<b for a,b,_ in spans): j+=1
                else:
                    buf+=plain[j]; j+=1
            flush(buf)
            continue
        x,r,_,whole = sg
        if r and whole and res and res[-1][1] and res[-1][2]=='W':
            res[-1][0]+=x; res[-1][1]+=r
        else: res.append([x,r,'W' if whole else False])
    for x,r,_ in res:
        if has_kanji(x) and not r: issues.append('UNRUBIED-SEG '+x)
    fur = ''.join(x+('{'+r+'}' if r else '') for x,r,_ in res)
    # kana reading of whole: use rubies + kana chars
    kana = ''.join(hira(r) if r else hira(x) for x,r,_ in res)
    # format check: every kanji run followed by {
    if re.search(KANJI+r'(?![一-龯々㐀-䶿{])', fur): issues.append('UNRUBIED kanji: '+fur)
    # cross-check manual rubies against tokenizer reading
    tokread = ''.join(hira(t.feature.kana) if t.feature.kana and t.feature.kana!='*' else hira(t.surface) for t in toks)
    return fur, kana, plain, toks, spans, issues, tokread

CONTENT_POS = {'名詞','動詞','形容詞','形状詞','副詞','連体詞','接続詞','感動詞','代名詞','接頭辞','接尾辞'}
def word_level(t):
    f=t.feature; cands=[f.lemma, f.orthBase, t.surface]
    for c in cands:
        if c in FORMS: return FORMS[c], c
    if is_kana(t.surface):
        for c in (hira(f.kanaBase or ''), t.surface, hira(t.surface)):
            if c in READ: return READ[c], c+'(kana)'
    return None, None

def kana_len(kana):
    return len([c for c in kana if ('ぁ'<=c<='ゟ') or ('゠'<=c<='ヿ')])
