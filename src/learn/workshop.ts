// Soul Script (一筆入魂), the ofuda workshop at a town's shrine: the Learn activity. A session makes ~6 ofuda; each new word
// becomes one through six steps, each tied to a combat skill:
//   Hear 聴 (listening) · Write 書 (brush, stroke order) · Name 読 (reading, kana ring) · Seal 印 (meaning)
//   Bind 文 (flick keyboard into a blessing line) · Speak 話 (recite; read aloud if Speaking Mode is off)
// Then the ink "dries": every ofuda is set by unassisted recall before the session ends (missed ones come back
// once more), and a closing prayer builds a sentence from the session's words. No failure state: mistakes show
// the answer and return later. Placeholder look (art note at the bottom).

import { ja } from '../ui/ui';
import { say } from '../audio/voice';
import { toHira } from '../language/kana';
import { toWritten } from '../language/furigana';
import { CURRICULUM, type Vocab, type GrammarPoint } from '../content/curriculum';
import KANJI from '../content/kanji_info.json';
import { loadStrokes } from './strokes';
import { brushPad } from './brushPad';
import { soulRoom } from './room';
import { kanaRing } from '../minigames/kotodamaGaeshi';
import { flickKeyboard } from '../ui/flickKeyboard';
import { splitChunks } from '../learning/generator';
import { settings } from '../core/settings';
import { speechSupported, loadSpeech, openMic, closeMic, startRecording, gradeHeard, micStream } from '../speech/service';
import { watchEndpoint, primeEar } from '../speech/endpoint';
import type { PartResult } from '../learning/outcome';
import { nextSession, practiceSession, unsetKeys } from './ofuda';
import { getLearner } from '../learning/session';

export interface WorkshopEvidence { parts: PartResult[]; mode: 'choice' | 'typed' | 'tiles' | 'spoken'; ms: number }
export interface WorkshopResult { made: { key: string; set: boolean }[]; evidence: WorkshopEvidence[]; quit: boolean }

const KI = KANJI as Record<string, { m: string[]; on: string[]; kun: string[]; n: number | null }>;
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const isKanji = (ch: string) => /[\u3400-\u9fff々]/.test(ch);
const readingOk = (typed: string, v: Vocab) => [v.r, ...(v.alt ?? [])].some(r => toHira(typed) === toHira(r));
const gloss = (v: Vocab) => v.m.split(/[;]/)[0].trim();
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const paper = (v: Vocab) => v.pos === 'verb' ? 'red' : v.pos === 'adj-i' || v.pos === 'adj-na' || v.pos.startsWith('adj') ? 'gold' : 'white';
const STEPS = ['聴 Hear', '書 Write', '読 Read', '印 Seal', '綴 Bind', '唱 Recite'];   // reviewed by the language reviewer, 23 Dec

/** How well an ofuda is held now: the weakest recall among its facets (0 = forgotten or never answered). */
function holdOf(key: string): number {
  const L = getLearner(), keys = Object.keys(L.state.items).filter(k => k === key || k.startsWith(key + '|'));
  return keys.length ? Math.min(...keys.map(k => L.recall(k))) : 0;
}

/** mode 'make': the town's next new ofuda. 'practice': ofuda already set, weakest first, without the first-look card and brushwork. */
export function ofudaWorkshop(town = 'dotonbori', mode: 'make' | 'practice' = 'make'): Promise<WorkshopResult> {
  const practice = mode === 'practice';
  const items = practice ? practiceSession(holdOf) : nextSession(town);
  const words = items.flatMap(it => it.kind === 'word' ? [it.v] : []);
  const root = document.createElement('div');
  root.id = 'workshop';
  root.innerHTML = `
    <div class="ow-top"><div class="ow-shrine">一筆入魂 Soul Script${practice ? ' · Practice' : ''}</div>
      <div class="ow-rack">${items.map((it, i) => `<span class="ow-slot${it.kind === 'scroll' ? ' scroll' : ''}" data-i="${i}" lang="ja">${esc(it.kind === 'word' ? it.v.w : it.g.pat)}</span>`).join('')}</div>
      <button class="ow-quit" aria-label="Leave">✕</button></div>
    <div class="ow-side"><div class="ow-steps"></div>
    <div class="ow-stage"></div>
    <div class="ow-msg"></div></div>`;
  document.body.appendChild(root);
  const room = soulRoom(root); requestAnimationFrame(() => room.view('desk'));      // from the doorway to the desk
  requestAnimationFrame(() => root.classList.add('open'));
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const stage = $('.ow-stage'), msg = $('.ow-msg'), stepsEl = $('.ow-steps');
  const slot = (i: number, cls: string) => { const el = root.querySelector<HTMLElement>(`.ow-slot[data-i="${i}"]`); if (el) { el.className = `ow-slot ${cls}`; el.title = cls === 'drying' ? '乾燥中 drying' : cls === 'set' ? 'set' : ''; } };
  const evidence: WorkshopEvidence[] = [];
  const log = (v: Vocab, facet: string, ok: boolean, mode: WorkshopEvidence['mode'], ms = 0, key = `vocab|${v.id}`) =>
    evidence.push({ parts: [{ key, ok, sig: `ofuda-${facet}` }], mode, ms });
  const steps = (active: number) => { stepsEl.innerHTML = STEPS.map((s, i) => `<span class="${practice && i === 1 ? 'skip' : i < active ? 'done' : i === active ? 'on' : ''}">${s}</span>`).join(''); };
  const clear = () => { stage.innerHTML = ''; msg.innerHTML = ''; stage.scrollTop = 0; };
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  const button = (label: string, cls = '') => new Promise<void>(r => {
    const b = document.createElement('button'); b.className = `ow-go mg-panel ${cls}`; b.textContent = label;
    b.addEventListener('click', () => { b.remove(); r(); }, { once: true }); stage.appendChild(b);
  });
  let quitting = false;
  const quit = new Promise<void>(r => $('.ow-quit').addEventListener('click', () => { quitting = true; r(); }));

  /** Pick one of several options (buttons); resolves with the index. */
  const choose = (opts: string[], cls = '') => new Promise<number>(r => {
    const box = document.createElement('div'); box.className = `ow-opts ${cls}`;
    box.innerHTML = opts.map((o, i) => `<button class="ow-opt mg-panel" data-i="${i}" lang="ja">${o}</button>`).join('');
    box.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('.ow-opt'); if (b) r(Number(b.dataset.i)); });
    stage.appendChild(box);
  });
  const mark = (i: number, right: number) => stage.querySelectorAll<HTMLElement>('.ow-opt').forEach(b => {
    const j = Number(b.dataset.i); if (j === right) b.classList.add('right'); else if (j === i) b.classList.add('wrong'); else b.classList.add('dim');
  });
  const others = (v: Vocab, n: number) => shuffle([...words.filter(w => w.id !== v.id), ...shuffle(CURRICULUM.vocab.filter(x => x.lv === 5 && x.m && x.id !== v.id)).slice(0, 6)]).slice(0, n);

  /** Type an answer on the flick keyboard; resolves with the text. */
  const type = (prompt: string) => new Promise<string>(r => {
    const box = document.createElement('div'); box.className = 'ow-type';
    box.innerHTML = `<div class="ow-typed" lang="ja"><span class="ph">${prompt}</span></div><div class="ow-keys"></div>`;
    stage.appendChild(box);
    const field = box.querySelector<HTMLElement>('.ow-typed')!;
    const kb = flickKeyboard({ maxLength: 16, onChange: v => { field.innerHTML = v ? esc(v) : `<span class="ph">${prompt}</span>`; }, onSubmit: v => { if (!v) return; kb.destroy(); r(v); } });
    box.querySelector('.ow-keys')!.appendChild(kb.el);
  });

  /** Recite a line (answers keep their furigana, so a transcript in kana counts too): with Speaking Mode, recorded and checked; otherwise read aloud (no evidence). */
  const recite = async (lineMarkup: string, answer: string): Promise<boolean | null> => {
    if (lineMarkup) stage.insertAdjacentHTML('beforeend', `<div class="ow-line" lang="ja"><span>${ja(lineMarkup)}</span></div>`);
    if (!(settings.speakingMode && speechSupported())) {
      msg.textContent = 'Read it aloud. (Speaking Mode is off, so this isn’t checked.)';
      await button('I said it'); return null;
    }
    let again = false;                                                   // they already tapped Try again: record straight away
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!again) await button(attempt ? '🎙 Try again' : '🎙 Recite'); again = false; primeEar();
      msg.textContent = 'Getting ready…';
      try { await loadSpeech(); } catch { msg.textContent = 'Speech recognition isn’t available right now.'; await button('Continue'); return null; }
      if (!await openMic()) { msg.textContent = 'The microphone isn’t available.'; await button('Continue'); return null; }
      const rec = await startRecording(10);
      msg.textContent = 'Speak now · pause to finish';
      const s = micStream();
      if (s) await watchEndpoint(s, { silenceMs: 1300, noSpeechMs: 6000, maxMs: 10000 }).done; else await wait(4000);
      msg.textContent = 'Listening…';
      let heard; try { heard = await rec.stop(); } catch { heard = null; }
      closeMic();
      if (!heard) continue;
      const fake = (window as unknown as { yomichiHeard?: (answer: string) => string }).yomichiHeard; if (fake) { heard.text = fake(toWritten(answer)); heard.reading = heard.text; }      // tests
      const g = gradeHeard(heard, [answer]);
      if (g.uncertain) { msg.innerHTML = `That wasn’t clear${heard.text ? ` · heard <span lang="ja">${esc(heard.text)}</span>` : ''}. Try again.`; continue; }
      if (g.ok) { msg.innerHTML = `<b class="good">Empowered</b> · heard <span lang="ja">${esc(heard.text)}</span>`; await wait(900); return true; }
      // the engine can be the one that got it wrong: a miss gets another go, and you can overrule it (then nothing is recorded either way)
      msg.innerHTML = `<b class="bad">Not quite</b> · heard <span lang="ja">${esc(heard.text)}</span>`;
      const row = document.createElement('div'); row.className = 'ow-again'; row.innerHTML = `${attempt < 2 ? '<button class="ow-go mg-panel" data-a="again">🎙 Try again</button>' : ''}<button class="ow-go mg-panel" data-a="said">I said it right</button><button class="ow-go mg-panel" data-a="miss">I missed it</button>`; stage.appendChild(row);
      const a = await new Promise<string>(r => row.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b) r(b.dataset.a!); })); row.remove();
      if (a === 'said') { msg.textContent = 'Okay, taking your word for it.'; await wait(700); return null; }
      if (a === 'miss') return false;
      again = true;
    }
    msg.textContent = 'Let’s move on; it will come back.'; await wait(900); return null;
  };

  // ---------- one ofuda ----------
  const makeOfuda = async (v: Vocab, i: number) => {
    slot(i, 'inking');
    root.dataset.cur = JSON.stringify({ w: v.w, r: v.r, g: gloss(v), ans: v.bl?.ans ?? v.r });   // for the test harness
    const kanji = [...v.w].filter(isKanji);
    // first exposure: the word, its sound, its meaning, its kanji and an example
    clear(); steps(-1); room.view('desk'); room.charm(practice ? '' : v.w, { dim: true });
    if (!practice) {
    const parts = kanji.map(ch => {
      const k = KI[ch];
      return `<div class="ow-kanji"><b lang="ja">${ch}</b><div><div class="ow-km">${esc((k?.m ?? []).slice(0, 2).join(', ') || '')}</div>
        <div class="ow-kr" lang="ja">${k?.on.length ? `音 ${esc(k.on.join('・'))}` : ''} ${k?.kun.length ? `訓 ${esc(k.kun.slice(0, 3).map(r => r.replace(/\.(.+)$/, '($1)').replace(/^-|-$/g, '')).join('・'))}` : ''}</div><div class="ow-kc" data-ch="${ch}"></div></div></div>`;
    }).join('');
    stage.innerHTML = `<div class="ow-card intro">
      <div class="ow-paper ${paper(v)}"><span lang="ja">${ja(v.fur)}</span></div>
      <div class="ow-mean">${esc(gloss(v))} <small>${esc(v.pos)}</small> <button class="ow-hear" aria-label="Hear it">▶</button></div>
      ${parts}
      ${v.bl ? `<div class="ow-ex"><span lang="ja">${ja(v.bl.pre)}<u>${ja(v.bl.surf)}</u>${ja(v.bl.post)}</span><small>${esc(v.bl.en)}</small></div>` : ''}
    </div>`;
    // kanji components (KanjiVG): 亻 person + 木 tree
    for (const ch of kanji) void loadStrokes(ch).then(d => {
      const el = stage.querySelector<HTMLElement>(`.ow-kc[data-ch="${ch}"]`);
      if (!el || !d?.c.length) return;
      el.innerHTML = 'parts: ' + d.c.filter(c => c.e).map(c => `<span lang="ja">${c.e}</span> ${esc(KI[c.o]?.m[0] ?? KI[c.e]?.m[0] ?? '')}`).join(' + ');
    });
    stage.querySelector('.ow-hear')!.addEventListener('click', () => void say(v.w));
    void say(v.w);
    await button('Make the ofuda');
    }

    // 1 Hear
    clear(); steps(0); room.charm(''); msg.textContent = 'Listen, then pick what you heard.';
    const hearOpts = shuffle([v, ...others(v, 2)]);
    stage.insertAdjacentHTML('beforeend', `<button class="ow-big-hear mg-panel">▶ Hear again</button>`);
    stage.querySelector('.ow-big-hear')!.addEventListener('click', () => void say(v.w));
    await wait(200); void say(v.w);
    let t0 = performance.now();
    const h = await choose(hearOpts.map(o => esc(o.w)));
    const hr = hearOpts.indexOf(v); mark(h, hr); log(v, 'hear', h === hr, 'choice', performance.now() - t0, `vocab|${v.id}|listen`);
    await wait(h === hr ? 600 : 1400);

    // 2 Write (practice skips the brushwork)
    if (!practice) {
    clear(); steps(1); room.view('write');
    const toWrite = kanji.length ? kanji : [...v.w].filter(ch => ch !== 'ー');
    let assisted = 0;
    for (const ch of toWrite) {
      const d = await loadStrokes(ch);
      if (!d) continue;
      stage.innerHTML = `<div class="ow-wword" lang="ja">${[...v.w].map(c => c === ch ? `<b>${c}</b>` : c).join('')} <small>${esc(gloss(v))}</small></div>`;
      msg.textContent = 'Trace each stroke from the red dot, in order.';
      const r = await brushPad(room.pad(), ch, d, (g, combo) => {
        msg.innerHTML = g === 'perfect' ? `<b class="gold">Perfect stroke</b>${combo >= 2 ? ` ×${combo}` : ''}` : g === 'good' || g === 'ok' ? '<b class="good">Good</b>'
          : g === 'reversed' ? '<b class="bad">Other direction: start at the red dot</b>' : '<b class="bad">Try that stroke again</b>';
      });
      assisted += r.assisted;
    }
    log(v, 'write', true, 'tiles');      // tracing a model is guided practice, never recall
    room.view('desk'); room.charm(v.w);
    msg.textContent = assisted ? 'Inked (the brush helped with a stroke).' : 'Inked.';
    await wait(500);
    }

    // 3 Name: the reading on the kana ring, word shown without furigana
    clear(); steps(2); room.charm(v.w); msg.textContent = 'Trace its reading.';
    t0 = performance.now();
    const named = await kanaRing(stage, { w: v.w, r: v.r });
    log(v, 'name', named, 'tiles', performance.now() - t0, `vocab|${v.id}|kana`);
    if (!named) await wait(300);

    // 4 Seal: the meaning
    clear(); steps(3);
    stage.innerHTML = `<div class="ow-seal-word" lang="ja">${esc(v.w)}</div>`;
    msg.textContent = 'Stamp the seal on its meaning.';
    const sealOpts = shuffle([v, ...others(v, 2).filter(o => gloss(o) !== gloss(v))]).slice(0, 3);
    if (!sealOpts.includes(v)) sealOpts[0] = v;
    t0 = performance.now();
    const s = await choose(sealOpts.map(o => esc(gloss(o))), 'seal');
    const sr = sealOpts.indexOf(v); mark(s, sr); log(v, 'seal', s === sr, 'choice', performance.now() - t0);
    room.charm(v.w, { stamp: true });
    await wait(s === sr ? 600 : 1400);

    // 5 Bind: write it into the blessing line with the flick keyboard
    clear(); steps(4);
    t0 = performance.now();
    if (v.bl) {
      const blank = v.bl.hint ? `${esc(v.bl.ans[0])}＿＿` : '＿＿';   // first kana when a synonym could also fit
      stage.innerHTML = `<div class="ow-bless"><span lang="ja">${ja(v.bl.pre)}<span class="ow-blank">${blank}</span>${ja(v.bl.post)}</span><small>${esc(v.bl.en)}</small></div>`;
      msg.innerHTML = `Bind <b lang="ja">${esc(v.w)}</b> into the blessing, in the form it takes here.`;
      const typed = await type('type it in kana');
      const ok = toHira(typed) === v.bl.ans || typed === v.bl.surf || (v.bl.alts ?? []).includes(toHira(typed));
      log(v, 'bind', ok, 'typed', performance.now() - t0, `vocab|${v.id}|use`);
      stage.querySelector('.ow-blank')!.outerHTML = `<span class="ow-blank ${ok ? 'right' : 'wrong'}" lang="ja">${ja(v.bl.surf.length ? v.bl.surf : v.bl.ans)}</span>`;
      stage.querySelector('.ow-type')?.remove();
      msg.innerHTML = ok ? '<b class="good">Bound</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(v.bl.ans)}</span> here`;
      await wait(ok ? 800 : 1800);
    } else {
      stage.innerHTML = `<div class="ow-seal-word" lang="ja">${esc(v.w)}</div>`;
      msg.textContent = 'Write its name on the ofuda.';
      const typed = await type('its reading, in kana');
      const ok = readingOk(typed, v);
      log(v, 'bind', ok, 'typed', performance.now() - t0, `vocab|${v.id}|kana`);
      stage.querySelector('.ow-type')?.remove();
      msg.innerHTML = ok ? '<b class="good">Bound</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(v.r)}</span>`;
      await wait(ok ? 700 : 1600);
    }

    // 6 Speak
    clear(); steps(5);
    const line = v.bl ? v.bl.pre + v.bl.surf + v.bl.post : v.fur;
    const spoke = await recite(line, line);
    if (spoke !== null) log(v, 'speak', spoke, 'spoken', 0, `vocab|${v.id}|spoken`);
    steps(6);
    slot(i, 'drying');
    msg.innerHTML = practice ? `<b class="gold">Renewed</b> · <span lang="ja">${esc(v.w)}</span>` : `<b class="gold">Ofuda made</b> <span lang="ja">${ja('御札{おふだ}')}</span> · <span lang="ja">${esc(v.w)}</span> is drying`;
    await wait(800);
  };

  // ---------- a grammar scroll (巻物): the pattern, how it attaches, examples; then the same six steps ----------
  const blankOf = (markup: string, target: string) => {
    const plain = toWritten(markup), at = plain.indexOf(target);
    if (at < 0) return null;
    // rebuild around the target in the plain text, keeping furigana for the rest
    let pos = 0, pre = '', post = '';
    for (const m of markup.matchAll(/([\u3400-\u9fff々〆ヶ0-9０-９]+)\{([^}]*)\}|(.)/gs)) {
      const txt = m[1] ?? m[3] ?? ''; const n = txt.length;
      if (pos + n <= at) pre += m[0]; else if (pos >= at + target.length) post += m[0]; else if (pos < at || pos + n > at + target.length) return null;
      pos += n;
    }
    return { pre, post };
  };
  const scrollExamples = (g: GrammarPoint) => [{ ja: g.ex, en: g.exEn }, ...(g.scroll?.ex ?? [])];
  const RULES: Record<string, string> = { 'V:m': 'verb ます-stem', 'V:d': 'verb dictionary form', 'V:te': 'verb て-form', 'V:ta': 'verb た-form', 'V:nai': 'verb ない-form', 'V:p': 'plain form', 'N:n': 'noun', 'N:no': 'noun + の', 'A:d': 'adjective' };
  const makeScroll = async (g: GrammarPoint, i: number) => {
    slot(i, 'inking'); room.view('desk'); room.charm(g.pat, { dim: true });
    const exs = scrollExamples(g);
    const plainEx = toWritten(g.ex);
    root.dataset.cur = JSON.stringify({ w: g.target, r: toHira(g.target), g: g.en, ans: toHira(g.target), ex: g.exEn, scroll: true });
    clear(); steps(-1);
    const rule = g.scroll?.rule ?? g.conn.split(',').map(c => RULES[c] ?? c).join(' / ') + ' + ' + g.pat.replace(/^～/, '');
    stage.innerHTML = `<div class="ow-card intro scroll">
      <div class="ow-paper scroll"><span lang="ja">${esc(g.pat)}</span></div>
      <div class="ow-mean">${esc(g.en)} <small>grammar</small> <button class="ow-hear" aria-label="Hear the example">▶</button></div>
      <div class="ow-rule">${esc(rule)}</div>
      ${exs.map(e => `<div class="ow-ex"><span lang="ja">${ja(e.ja)}</span><small>${esc(e.en)}</small></div>`).join('')}
    </div>`;
    stage.querySelector('.ow-hear')!.addEventListener('click', () => void say(plainEx));
    void say(plainEx);
    await button('Make the scroll');

    // 聴 Hear: what did the example mean?
    clear(); steps(0); room.charm(''); msg.textContent = 'Listen, then pick what it means.';
    stage.insertAdjacentHTML('beforeend', `<button class="ow-big-hear mg-panel">▶ Hear again</button>`);
    stage.querySelector('.ow-big-hear')!.addEventListener('click', () => void say(plainEx));
    await wait(200); void say(plainEx);
    const othersG = shuffle(CURRICULUM.grammar.filter(x => x.id !== g.id && Number(x.lv) === 5 && x.exEn !== g.exEn)).slice(0, 2);
    const hOpts = shuffle([g.exEn, ...othersG.map(x => x.exEn)]);
    let t0 = performance.now();
    const h = await choose(hOpts.map(esc), 'seal');
    mark(h, hOpts.indexOf(g.exEn)); log0(g, 'hear', h === hOpts.indexOf(g.exEn), 'choice', performance.now() - t0, 'listen');
    await wait(h === hOpts.indexOf(g.exEn) ? 600 : 1400);

    // 書 Write: put the example back together, piece by piece
    clear(); steps(1);
    const chunks = splitChunks(g.ex);
    if (chunks.length >= 2) {
      msg.innerHTML = `Build it: <b>${esc(g.exEn)}</b>`;
      const ok = await buildTiles(chunks);
      log0(g, 'build', ok, 'tiles', 0, 'build');
    }

    // 読 Read: the pattern's kana on the ring
    clear(); steps(2); room.charm(g.pat); msg.textContent = 'Trace the pattern.';
    t0 = performance.now();
    const named = await kanaRing(stage, { w: g.pat, r: toHira(g.target) });
    log0(g, 'name', named, 'tiles', performance.now() - t0, 'form');

    // 印 Seal: what the pattern means
    clear(); steps(3);
    stage.innerHTML = `<div class="ow-seal-word" lang="ja">${esc(g.pat)}</div>`;
    msg.textContent = 'Stamp the seal on its meaning.';
    const sOpts = shuffle([g.en, ...shuffle(CURRICULUM.grammar.filter(x => x.id !== g.id && Number(x.lv) >= 4 && x.en !== g.en)).slice(0, 2).map(x => x.en)]);
    t0 = performance.now();
    const sc = await choose(sOpts.map(esc), 'seal');
    mark(sc, sOpts.indexOf(g.en)); log0(g, 'seal', sc === sOpts.indexOf(g.en), 'choice', performance.now() - t0);
    room.charm(g.pat, { stamp: true });
    await wait(sc === sOpts.indexOf(g.en) ? 600 : 1400);

    // 綴 Bind: write the pattern into a new sentence
    clear(); steps(4);
    const bindEx = exs[1] ?? exs[0], bl = blankOf(bindEx.ja, g.target);
    t0 = performance.now();
    if (bl) {
      stage.innerHTML = `<div class="ow-bless"><span lang="ja">${ja(bl.pre)}<span class="ow-blank">＿＿</span>${ja(bl.post)}</span><small>${esc(bindEx.en)}</small></div>`;
      msg.innerHTML = `Bind <b lang="ja">${esc(g.pat)}</b> into the blessing.`;
      const typed = await type('type it in kana');
      const ok = toHira(typed) === toHira(g.target) || typed === g.target;
      log0(g, 'bind', ok, 'typed', performance.now() - t0, 'use');
      stage.querySelector('.ow-blank')!.outerHTML = `<span class="ow-blank ${ok ? 'right' : 'wrong'}" lang="ja">${esc(g.target)}</span>`;
      stage.querySelector('.ow-type')?.remove();
      msg.innerHTML = ok ? '<b class="good">Bound</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(g.target)}</span>`;
      await wait(ok ? 800 : 1800);
    }

    // 唱 Recite
    clear(); steps(5);
    const spoke = await recite(g.ex, g.ex);
    if (spoke !== null) log0(g, 'speak', spoke, 'spoken', 0, 'spoken');
    steps(6); slot(i, 'drying');
    msg.innerHTML = `<b class="gold">Scroll made</b> · <span lang="ja">${esc(g.pat)}</span> is drying`;
    await wait(800);
  };
  const setScroll = async (g: GrammarPoint, i: number): Promise<boolean> => {
    clear(); steps(-1); room.charm('');
    const exs = scrollExamples(g), e = [exs[2], ...exs].find(x => x && blankOf(x.ja, g.target)) ?? exs[0], bl = blankOf(e.ja, g.target);
    root.dataset.cur = JSON.stringify({ w: g.target, r: toHira(g.target), g: g.en, ans: toHira(g.target), set: true, scroll: true });
    if (!bl) {                                                          // no example contains the bare pattern: recall its meaning instead
      const opts = shuffle([g, ...shuffle(CURRICULUM.grammar.filter(x => x.lv === g.lv && x.en !== g.en)).slice(0, 3)]), t1 = performance.now();
      stage.innerHTML = `<div class="ow-bless"><span lang="ja">${esc(g.pat)}</span></div>`; msg.textContent = 'Set the ink: what does this pattern mean?';
      const n = await choose(opts.map(o => esc(o.en)), 'en'), right = opts.indexOf(g); mark(n, right); log0(g, 'set', n === right, 'choice', performance.now() - t1);
      room.charm(g.pat, { stamp: n === right, dim: n !== right }); slot(i, n === right ? 'set' : 'drying'); await wait(n === right ? 700 : 1700); return n === right;
    }
    stage.innerHTML = `<div class="ow-bless"><span lang="ja">${ja(bl.pre)}<span class="ow-blank">＿＿</span>${ja(bl.post)}</span><small>${esc(e.en)}</small></div>`;
    msg.innerHTML = `Set the ink: fill in the pattern that means <b>${esc(g.en)}</b>, no other help this time.`;
    const t0 = performance.now();
    const typed = await type('in kana');
    const ok = toHira(typed) === toHira(g.target) || typed === g.target;
    log0(g, 'set', ok, 'typed', performance.now() - t0, 'use');
    stage.querySelector('.ow-type')?.remove();
    room.charm(g.pat, { stamp: ok, dim: !ok });
    msg.innerHTML = ok ? '<b class="good">Set</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(g.target)}</span>; it will come back`;
    slot(i, ok ? 'set' : 'drying');
    await wait(ok ? 700 : 1700);
    return ok;
  };
  const log0 = (g: GrammarPoint, facet: string, ok: boolean, mode: WorkshopEvidence['mode'], ms = 0, sub = '') =>
    evidence.push({ parts: [{ key: `grammar|${g.id}${sub ? '|' + sub : ''}`, ok, sig: `scroll-${facet}` }], mode, ms });
  /** Tap chunks into order; resolves with whether the order was the original. */
  const buildTiles = (chunks: string[]) => new Promise<boolean>(r => {
    stage.innerHTML = `<div class="ow-pray" lang="ja"></div><div class="ow-tiles"></div>`;
    const built: number[] = [], line = stage.querySelector<HTMLElement>('.ow-pray')!, tray = stage.querySelector<HTMLElement>('.ow-tiles')!;
    const order = shuffle(chunks.map((_, i) => i));
    if (order.every((v, i) => v === i) && order.length > 1) [order[0], order[1]] = [order[1], order[0]];
    const draw = () => {
      line.innerHTML = built.map(i => `<span>${ja(chunks[i])}</span>`).join('') || '<span class="ph">tap the pieces in order</span>';
      tray.innerHTML = order.filter(i => !built.includes(i)).map(i => `<button class="ow-tile mg-panel" data-i="${i}" lang="ja">${ja(chunks[i])}</button>`).join('');
    };
    draw();
    tray.addEventListener('click', async e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.ow-tile'); if (!b) return;
      built.push(Number(b.dataset.i)); draw();
      if (built.length < chunks.length) return;
      const ok = built.every((v, i) => v === i);
      line.classList.add(ok ? 'right' : 'wrong');
      if (!ok) line.innerHTML = chunks.map(c => `<span>${ja(c)}</span>`).join('');
      await wait(ok ? 600 : 1600); r(ok);
    });
  });

  // ---------- setting the ink: unassisted recall after the other words ----------
  const setInk = async (v: Vocab, i: number): Promise<boolean> => {
    clear(); steps(-1); room.charm([...v.w].some(isKanji) ? v.w : '', { dim: true });
    root.dataset.cur = JSON.stringify({ w: v.w, r: v.r, g: gloss(v), ans: v.r, set: true });
    const t0 = performance.now();
    if ([...v.w].some(isKanji)) {
      stage.innerHTML = `<div class="ow-seal-word" lang="ja">${esc(v.w)}</div>`;
      msg.textContent = 'Set the ink: type its reading, no help this time.';
      const typed = await type('reading in kana');
      const ok = readingOk(typed, v);
      log(v, 'set', ok, 'typed', performance.now() - t0, `vocab|${v.id}|kana`);
      stage.querySelector('.ow-type')?.remove();
      msg.innerHTML = ok ? '<b class="good">Set</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(v.r)}</span>; it will come back`; room.charm(v.w, { stamp: ok, dim: !ok });
      slot(i, ok ? 'set' : 'drying');
      await wait(ok ? 700 : 1700);
      return ok;
    }
    stage.innerHTML = `<div class="ow-seal-word en">${esc(gloss(v))}</div>`;
    msg.textContent = 'Set the ink: write the word for this, no help this time.';
    const typed = await type('the word in kana');
    const ok = readingOk(typed, v);
    log(v, 'set', ok, 'typed', performance.now() - t0, `vocab|${v.id}|recall`);
    stage.querySelector('.ow-type')?.remove();
    msg.innerHTML = ok ? '<b class="good">Set</b>' : `<b class="bad">It’s</b> <span lang="ja">${esc(v.w)}</span>; it will come back`; room.charm(v.w, { stamp: ok, dim: !ok });
    slot(i, ok ? 'set' : 'drying');
    await wait(ok ? 700 : 1700);
    return ok;
  };

  // ---------- the closing prayer: build a sentence from the session's words, then say it ----------
  const prayer = async () => {
    const cand = CURRICULUM.sentences.filter(s => s.lv >= 4 && s.cut && toWritten(s.ja).length <= 22)
      .map(s => ({ s, n: words.filter(v => toWritten(s.ja).includes(v.w) || (v.bl && toWritten(s.ja).includes(v.bl.surf))).length }))
      .filter(x => x.n >= 1).sort((a, b) => b.n - a.n || toWritten(a.s.ja).length - toWritten(b.s.ja).length);
    const pick = cand[0]?.s;
    if (!pick) return;
    clear(); steps(-1); room.charm('');
    const chunks = splitChunks(pick.ja, pick.cut);
    if (chunks.length < 2) return;
    msg.innerHTML = `祈り The prayer · build it: <b>${esc(pick.en)}</b>`;
    stage.innerHTML = `<div class="ow-pray" lang="ja"></div><div class="ow-tiles"></div>`;
    const built: number[] = [], line = stage.querySelector<HTMLElement>('.ow-pray')!, tray = stage.querySelector<HTMLElement>('.ow-tiles')!;
    const order = shuffle(chunks.map((_, i) => i));
    const drawTiles = () => {
      line.innerHTML = built.map(i => `<span>${ja(chunks[i])}</span>`).join('') || '<span class="ph">tap the pieces in order</span>';
      tray.innerHTML = order.filter(i => !built.includes(i)).map(i => `<button class="ow-tile mg-panel" data-i="${i}" lang="ja">${ja(chunks[i])}</button>`).join('');
    };
    drawTiles();
    await new Promise<void>(r => tray.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.ow-tile'); if (!b) return;
      built.push(Number(b.dataset.i)); drawTiles(); if (built.length === chunks.length) r();
    }));
    const ok = built.every((v, i) => v === i);
    line.classList.add(ok ? 'right' : 'wrong');
    if (!ok) line.innerHTML = chunks.map(c => `<span>${ja(c)}</span>`).join('');
    await wait(ok ? 600 : 1600);
    tray.remove();
    await recite('', pick.ja);
  };

  return new Promise(resolve => {
    const done = (quit: boolean, made: { key: string; set: boolean }[]) => {
      closeMic(); root.classList.remove('open'); setTimeout(() => { room.destroy(); root.remove(); }, 200);
      resolve({ made, evidence, quit });
    };
    void quit.then(() => done(true, []));
    void (async () => {
      const made: { key: string; set: boolean }[] = [];
      for (let i = 0; i < items.length; i++) {
        if (quitting) return;
        const it = items[i];
        if (it.kind === 'word') await makeOfuda(it.v, i); else if (!practice) await makeScroll(it.g, i);
        made.push({ key: it.key, set: false });
      }
      // the ink dries: set each one (shuffled); a miss comes back once more at the end
      const setOne = (i: number) => { const it = items[i]; return it.kind === 'word' ? setInk(it.v, i) : setScroll(it.g, i); };
      const again: number[] = [];
      for (const i of shuffle(items.map((_, i) => i))) { if (quitting) return; if (await setOne(i)) made[i].set = true; else again.push(i); }
      for (const i of again) { if (quitting) return; if (await setOne(i)) made[i].set = true; }
      // ofuda from earlier sessions whose ink never set get another try now
      const byId = new Map(CURRICULUM.vocab.map(v => [`vocab|${v.id}`, v]));
      for (const k of unsetKeys().filter(k => !made.some(m => m.key === k)).slice(0, 3)) {
        const v = byId.get(k); if (!v || quitting) continue;
        if (await setInk(v, -1)) made.push({ key: k, set: true });
      }
      if (quitting) return;
      await prayer();
      if (quitting) return;
      clear(); steps(-1); room.charm('一筆入魂', { stamp: true });
      stage.innerHTML = `<div class="ow-card done"><div class="ow-done-t">${items.length} ofuda ${practice ? 'practised' : 'made'}</div>
        <div class="ow-done-list">${items.map((it, i) => `<span class="${made[i].set ? 'set' : 'drying'}${it.kind === 'scroll' ? ' scroll' : ''}" lang="ja">${esc(it.kind === 'word' ? it.v.w : it.g.pat)}<small>${esc(it.kind === 'word' ? gloss(it.v) : it.g.en)}</small></span>`).join('')}</div>
        <div class="ow-done-n">${made.some(m => m.set) ? 'The set ones are ready for battle.' : ''} ${made.some(m => !m.set) ? (practice ? 'The faint ones slipped: practice them again soon (they stay ready for battle).' : 'The faint ones aren’t ready yet: they come back next session.') : ''}</div></div>`;
      await button('Finish');
      done(false, made);
    })();
  });
}

/* Art (placeholder now; one consolidated request later): workshop scene, ofuda papers (white / red / gold /
   scroll), drying rack, brush and ink strokes, seal stamp, prayer, keeper portrait. */
