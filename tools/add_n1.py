"""N1 words and grammar (written and checked by the language reviewer, 25 Dec 2026; there is no official JLPT list, so the level is
a judgement). Run after build_content.py, then run build_strokes.py: python3 tools/add_n1.py"""
import ast, glob, json, re
P = 'src/content/curriculum.json'; c = json.loads(open(P, encoding='utf8').read().replace('言{ゆ}', '言{い}'))
c['vocab'] = [v for v in c['vocab'] if v['lv'] != 1]; c['grammar'] = [g for g in c['grammar'] if int(g['lv']) != 1]
have = {v['w'] for v in c['vocab']}
for f in sorted(glob.glob('tools/data/n1/n1_vocab_*.json')):
    for v in json.load(open(f, encoding='utf8')): assert v['w'] not in have, v['w']; have.add(v['w']); c['vocab'].append(v)
c['grammar'] += json.load(open('tools/data/n1/n1_grammar.json', encoding='utf8'))
ids = [x['id'] for x in c['vocab'] + c['grammar'] + c['sentences']]; assert len(ids) == len(set(ids))
src = open('tools/build_content.py', encoding='utf8').read(); fn = next(n for n in ast.parse(src).body if getattr(n, 'name', '') == 'kanji_lookalikes'); ns = {}
exec(ast.get_source_segment(src, fn), ns); c['kanjiLook'] = ns['kanji_lookalikes']({ch for v in c['vocab'] for ch in v['w'] if re.match(r'[\u4e00-\u9fff]', ch)})
json.dump(c, open(P, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(len(c['vocab']), 'words,', len(c['grammar']), 'grammar points,', len(c['kanjiLook']), 'kanji')
