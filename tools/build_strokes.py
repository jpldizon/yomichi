"""Stroke-order and kanji data for the Ofuda Workshop.

- public/strokes/<hex>.json  per character (kanji used in the curriculum, all kana): stroke paths in drawing
  order and the top-level components. Source: KanjiVG (c) Ulrich Apel, CC BY-SA 3.0, https://kanjivg.tagaini.net
- src/content/kanji_info.json  meanings and on/kun readings for curriculum kanji and their components.
  Source: KANJIDIC2 (EDRDG, CC BY-SA 4.0) via the KANJIDIC-derived fields of davidluzgouveia/kanji-data
  (WaniKani fields are not used).
"""
import json, re, zipfile, pathlib, xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
KVG = ROOT / 'tools/data/kanjivg/kanjivg-20240807-main.zip'
DIC = json.load(open(ROOT / 'tools/data/kanjidic-derived.json', encoding='utf-8'))
cur = json.load(open(ROOT / 'src/content/curriculum.json', encoding='utf-8'))
NS = '{http://kanjivg.tagaini.net}'
is_kanji = lambda ch: '\u3400' <= ch <= '\u9fff' or ch in '々'

chars = set()
for v in cur['vocab']: chars.update(ch for ch in v['w'] if is_kanji(ch))
kana = [chr(c) for c in range(0x3041, 0x3097)] + [chr(c) for c in range(0x30a1, 0x30fb)] + ['ー']
out = ROOT / 'public/strokes'; out.mkdir(parents=True, exist_ok=True)
info, missing, comps_needed = {}, [], set()
with zipfile.ZipFile(KVG) as z:
    names = set(z.namelist())
    for ch in sorted(chars) + kana:
        fn = f'kanji/{ord(ch):05x}.svg'
        if fn not in names: missing.append(ch); continue
        root = ET.fromstring(re.sub(r'<!DOCTYPE[^\]]*\]>', '', z.read(fn).decode('utf-8')).replace('<svg ', '<svg xmlns:kvg="http://kanjivg.tagaini.net" ', 1))
        paths = [p.get('d') for p in root.iter('{http://www.w3.org/2000/svg}path')]
        main = root.find(".//{http://www.w3.org/2000/svg}g[@id='kvg:%05x']" % ord(ch))
        comps = []
        if main is not None and is_kanji(ch):
            for g in main.findall('{http://www.w3.org/2000/svg}g'):
                e = g.get(NS + 'element')
                n = len(list(g.iter('{http://www.w3.org/2000/svg}path')))
                if e and n:
                    o = g.get(NS + 'original') or e
                    comps.append({'e': e, 'o': o, 'n': n}); comps_needed.add(o)
                elif n:
                    comps.append({'e': '', 'o': '', 'n': n})
            if len(comps) == 1: comps = []          # a single part isn't a breakdown
        json.dump({'s': paths, 'c': comps}, open(out / f'{ord(ch):x}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for ch in sorted(chars | comps_needed):
    d = DIC.get(ch)
    if not d: continue
    info[ch] = {'m': (d.get('meanings') or [])[:3], 'on': (d.get('readings_on') or [])[:3], 'kun': (d.get('readings_kun') or [])[:4], 'n': d.get('strokes'), 'jlpt': d.get('jlpt_new')}
json.dump(info, open(ROOT / 'src/content/kanji_info.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('strokes', len(chars) + len(kana) - len(missing), 'missing', ''.join(missing), '| kanji info', len(info))
