#!/usr/bin/env python3
"""
Offline audio pipeline: natural Japanese clips for listening and NPC lines, several speakers per line.

  python tools/build_audio.py script                 -> tools/audio/script.csv (lines to record: id, text, reading, level, register)
  python tools/build_audio.py import DIR SPEAKER     -> DIR/<id>.wav|m4a|mp3 recordings of SPEAKER, converted and registered
  python tools/build_audio.py voicevox 3,13,2        -> clips from a local VOICEVOX engine (http://127.0.0.1:50021), one set per style id
  python tools/build_audio.py import-ordered DIR SPEAKER  -> files exported from the VOICEVOX app (numbered, in pilot order)
  python tools/build_audio.py status                 -> coverage per speaker

Speakers are described in tools/audio/speakers.json ({"id": {"name", "gender", "age", "region", "source", "credit"}}).
Clips go to public/audio/<speaker>/<hash>.m4a (AAC mono, loudness-normalised); public/audio/manifest.json maps
each line (by its written text, furigana removed) to its clips. The game plays a clip when there is one and the
phone's voice otherwise, so lines can be covered gradually. Runs incrementally: existing clips are skipped.

VOICEVOX readings are checked against the curriculum's verified furigana; mismatches are re-synthesised from the
verified kana and listed in tools/audio/review.txt for a listen. Each VOICEVOX voice has its own terms of use and
needs a credit (e.g. "VOICEVOX:ずんだもん"); put it in speakers.json.
"""
import csv, hashlib, json, os, re, subprocess, sys, unicodedata, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CURR = os.path.join(ROOT, 'src/content/curriculum.json')
OUT = os.path.join(ROOT, 'public/audio')
MANIFEST = os.path.join(OUT, 'manifest.json')
WORK = os.path.join(ROOT, 'tools/audio')
SPEAKERS = os.path.join(WORK, 'speakers.json')
os.makedirs(WORK, exist_ok=True)

FURI = re.compile(r'\{[^}]*\}')
PUNCT = re.compile(r'[\s、。，．！？!?「」『』…・]')
def written(m): return FURI.sub('', m)
def line_key(m): return PUNCT.sub('', unicodedata.normalize('NFKC', written(m)))        # same as src/audio/voice.ts lineKey
def reading(m):
    # 漢字{よみ}: the braces apply to the trailing kanji run
    return re.sub(r'[\u4e00-\u9fff々]+\{([^}]*)\}', r'\1', m)
def hira(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヴ' else c for c in s.replace('ヶ', 'が').replace('ヵ', 'か'))
def clip_id(key): return hashlib.sha1(key.encode()).hexdigest()[:12]

def lines():
    c = json.load(open(CURR, encoding='utf8'))
    seen, out = set(), []
    def add(m, lv, reg, src):
        k = line_key(m)
        if k and k not in seen: seen.add(k); out.append({'id': clip_id(k), 'key': k, 'text': written(m), 'reading': reading(m), 'lv': lv, 'reg': reg, 'src': src})
    for s in c['sentences']: add(s['ja'], s['lv'], s.get('reg', ''), s['id'])
    for g in c['grammar']:
        for x in [g] + g.get('ctx', []): add(x['ex'], g['lv'], x.get('reg', ''), g['id'])
    for v in c['vocab']: add(v['fur'], v['lv'], 'word', v['id'])
    # workshop: blessing lines (the answer span is stored plain, its kana in ans) and scroll examples
    for v in c['vocab']:
        b = v.get('bl')
        if not b: continue
        k = line_key(b['pre'] + b['surf'] + b['post'])
        if k and k not in seen:
            seen.add(k); out.append({'id': clip_id(k), 'key': k, 'text': written(b['pre']) + b['surf'] + written(b['post']),
                                     'reading': reading(b['pre']) + b['ans'] + reading(b['post']), 'lv': v['lv'], 'reg': '', 'src': b['sid']})
    for g in c['grammar']:
        for x in (g.get('scroll') or {}).get('ex', []): add(x['ja'], g['lv'], '', g['id'])
    return out

def load_manifest():
    try: return json.load(open(MANIFEST, encoding='utf8'))
    except FileNotFoundError: return {'v': 1, 'speakers': {}, 'clips': {}}
def save_manifest(m):
    os.makedirs(OUT, exist_ok=True)
    try: m['speakers'].update(json.load(open(SPEAKERS, encoding='utf8')))
    except FileNotFoundError: pass
    json.dump(m, open(MANIFEST, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

def encode(src, dst):
    """Any audio -> AAC mono 48 kHz, trimmed silence, loudness-normalised (-18 LUFS) so voices sit level."""
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    af = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-1.5:LRA=11,apad=pad_dur=0.15'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', af, '-ac', '1', '-ar', '48000', '-c:a', 'aac', '-b:a', '64k', dst], check=True)

def register(m, line, speaker, path):
    m['clips'].setdefault(line['key'], {})[speaker] = os.path.relpath(path, OUT).replace(os.sep, '/')

def cmd_script():
    rows = lines(); path = os.path.join(WORK, 'script.csv')
    with open(path, 'w', newline='', encoding='utf8') as f:
        w = csv.writer(f); w.writerow(['id', 'text', 'reading', 'level', 'register', 'source'])
        for r in rows: w.writerow([r['id'], r['text'], r['reading'], f"N{r['lv']}", r['reg'], r['src']])
    print(f'{len(rows)} lines -> {path}. Name each recording <id>.wav (or .m4a/.mp3) and run: import DIR SPEAKER')

def cmd_import(folder, speaker):
    m = load_manifest(); by_id = {l['id']: l for l in lines()}; n = 0; unknown = []
    for f in sorted(os.listdir(folder)):
        stem, ext = os.path.splitext(f)
        if ext.lower() not in ('.wav', '.m4a', '.mp3', '.flac', '.ogg'): continue
        line = by_id.get(stem)
        if not line: unknown.append(f); continue
        dst = os.path.join(OUT, speaker, line['id'] + '.m4a'); encode(os.path.join(folder, f), dst); register(m, line, speaker, dst); n += 1
    save_manifest(m)
    print(f'{n} clips imported for {speaker}' + (f'; {len(unknown)} files with unknown ids, e.g. {unknown[:3]}' if unknown else ''))

def cmd_import_ordered(folder, speaker, order_csv=os.path.join(WORK, 'pilot', 'pilot_order.csv')):
    """VOICEVOX app export: files numbered in line order (001_…wav). The nth file is the nth line of order_csv."""
    rows = list(csv.DictReader(open(order_csv, encoding='utf8')))
    files = sorted(f for f in os.listdir(folder) if os.path.splitext(f)[1].lower() in ('.wav', '.m4a', '.mp3'))
    if len(files) != len(rows): print(f'warning: {len(files)} files for {len(rows)} lines; matching by order up to the shorter')
    m = load_manifest(); n = 0
    for f, r in zip(files, rows):
        line = {'id': r['id'], 'key': r['key']}
        dst = os.path.join(OUT, speaker, r['id'] + '.m4a'); encode(os.path.join(folder, f), dst); register(m, line, speaker, dst); n += 1
    save_manifest(m); print(f'{n} clips imported for {speaker}')

def vv(host, path, params, body=None):
    url = f'{host}{path}?{urllib.parse.urlencode(params)}'
    req = urllib.request.Request(url, data=body if body is not None else b'', method='POST', headers={'Content-Type': 'application/json'})
    return urllib.request.urlopen(req, timeout=120).read()

def cmd_voicevox(styles, host='http://127.0.0.1:50021', limit=None):
    m = load_manifest(); rows = lines()[: int(limit) if limit else None]; review = []
    for style in [s.strip() for s in styles.split(',') if s.strip()]:
        speaker = f'vv{style}'; done = 0
        for line in rows:
            dst = os.path.join(OUT, speaker, line['id'] + '.m4a')
            if os.path.exists(dst): register(m, line, speaker, dst); continue
            q = json.loads(vv(host, '/audio_query', {'text': line['text'], 'speaker': style}))
            got = hira(''.join(mo['text'] for ap in q['accent_phrases'] for mo in ap['moras']))
            want = hira(PUNCT.sub('', line['reading']))
            if got.replace('ー', '') != want.replace('ー', ''):
                # VOICEVOX misread a word: rebuild from the verified kana (AquesTalk-style kana input)
                review.append(f"{speaker}\t{line['id']}\t{line['text']}\tVOICEVOX {got}\tverified {want}")
                kana = ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in want)
                q['accent_phrases'] = json.loads(vv(host, '/accent_phrases', {'text': kana, 'speaker': style, 'is_kana': 'false'}))
            wav = vv(host, '/synthesis', {'speaker': style}, json.dumps(q).encode())
            tmp = os.path.join(WORK, 'tmp.wav'); open(tmp, 'wb').write(wav)
            encode(tmp, dst); register(m, line, speaker, dst); done += 1
            if done % 50 == 0: save_manifest(m); print(f'  {speaker}: {done} new clips')
        print(f'{speaker}: {done} new clips')
    save_manifest(m)
    if review:
        open(os.path.join(WORK, 'review.txt'), 'w', encoding='utf8').write('\n'.join(review) + '\n')
        print(f'{len(review)} lines where VOICEVOX read differently; regenerated from verified kana, listed in tools/audio/review.txt')

def cmd_status():
    m = load_manifest(); total = len(lines()); per = {}
    for clips in m['clips'].values():
        for s in clips: per[s] = per.get(s, 0) + 1
    print(f'{total} lines; covered by any speaker: {sum(1 for c in m["clips"].values() if c)}')
    for s, n in sorted(per.items()): print(f'  {s}: {n} ({100 * n // max(total, 1)}%)')

def cmd_import_zip(zpath):
    """Zip of <speaker>/<id>.mp3 made in the browser from VOICEVOX -> loudness-normalised mp3 (24 kHz mono 64k), registered."""
    import zipfile, tempfile
    from concurrent.futures import ThreadPoolExecutor
    keys = {r['id']: r for r in lines()}
    m = load_manifest(); tmp = tempfile.mkdtemp(); jobs = []
    with zipfile.ZipFile(zpath) as z:
        for n in z.namelist():
            spk, f = n.split('/'); cid = f.rsplit('.', 1)[0]
            if cid not in keys: continue
            src = os.path.join(tmp, spk + '_' + f); open(src, 'wb').write(z.read(n))
            jobs.append((src, os.path.join(OUT, spk, cid + '.mp3'), spk, keys[cid]))
    af = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-1.5:LRA=11,apad=pad_dur=0.15'
    def run(j):
        src, dst, spk, line = j; os.makedirs(os.path.dirname(dst), exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', af, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '64k', dst], check=True)
        return j
    with ThreadPoolExecutor(4) as ex:
        for i, (src, dst, spk, line) in enumerate(ex.map(run, jobs)):
            register(m, line, spk, dst)
            if i % 1000 == 0: print(i, 'of', len(jobs), flush=True)
    save_manifest(m); print(len(jobs), 'clips imported')

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(0)
    {'script': lambda: cmd_script(), 'import': lambda: cmd_import(a[1], a[2]),
     'voicevox': lambda: cmd_voicevox(a[1], *(a[2:])), 'import-ordered': lambda: cmd_import_ordered(a[1], a[2], *(a[3:])), 'status': lambda: cmd_status(), 'import-zip': lambda: cmd_import_zip(a[1])}[a[0]]()
