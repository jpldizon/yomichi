import json, sys, gzip
src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding='utf8'))
idx = {}
for w in d['words']:
    kana = [k['text'] for k in w['kana']]
    for k in w['kanji']:
        rs = [x['text'] for x in w['kana'] if '*' in x.get('appliesToKanji', ['*']) or k['text'] in x.get('appliesToKanji', [])]
        idx.setdefault(k['text'], set()).update(rs or kana)
    for r in kana: idx.setdefault(r, set()).add(r)
json.dump({k: sorted(v) for k, v in idx.items()}, gzip.open(out, 'wt', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(d.get('dictDate'), len(d['words']), 'entries ->', len(idx), 'forms')
