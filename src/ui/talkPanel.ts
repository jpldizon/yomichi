// A conversation at a shop counter: they ask, you answer by tapping a reply or saying it. Any answer is fine.
import { ja } from './ui';
import { say, stopVoice } from '../audio/voice';
import { toReading, toWritten } from '../language/furigana';
import { primeEar, watchEndpoint } from '../speech/endpoint';
import { hourNow } from '../core/clock';
import { settings } from '../core/settings';
import { addVisit, visitsDone, visit, saidBy, type Reply, type Step, type TalkId } from '../world/shopTalk';

const wait = (ms: number) => new Promise<void>(r => window.setTimeout(r, ms));
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** Resolves true when the conversation was finished, false when you walked out of it. */
export async function talkPanel(id: TalkId, who: string, voice: string, bowl?: string): Promise<boolean> {
  const talk = visit(id, Math.random, bowl, visitsDone(id), hourNow() >= 5 && hourNow() < 11), listenFirst = visitsDone(id) > 0;
  const el = document.createElement('div'); el.className = 'talk'; el.dataset.menu = '1';
  el.innerHTML = `<div class="talk-order mg-panel"><b>Your order</b></div>
    <div class="talk-box mg-panel"><div class="talk-who">${esc(who)}<button class="talk-x" aria-label="Leave">✕</button></div><div class="talk-line"></div><div class="talk-msg"></div><div class="talk-replies"></div></div>`;
  document.body.appendChild(el);
  const $ = (q: string) => el.querySelector(q) as HTMLElement, line = $('.talk-line'), msg = $('.talk-msg'), box = $('.talk-replies'), card = $('.talk-order');
  let quit = false; const left = new Promise<'quit'>(r => $('.talk-x').addEventListener('click', () => { quit = true; r('quit'); }));
  const speech = settings.speakingMode ? await import('../speech/service') : null, canSpeak = !!speech?.speechSupported(); if (canSpeak) void speech!.loadSpeech().catch(() => undefined);
  let saying = 0;
  const show = (t: Step) => {
    saying++;
    msg.textContent = '';
    if (!t.say) { line.innerHTML = '<i>You speak first this time.</i>'; return; }
    const s = t.say, hear = (i = 0, n = ++saying) => { const p = s.parts ?? [s.ja]; if (p[i] && line.isConnected && n === saying) void say(p[i], { speaker: saidBy(s) ?? voice, onEnd: () => hear(i + 1, n) }); };
    const draw = (hidden: boolean) => {
      line.innerHTML = `<button class="talk-play" aria-label="Hear it again">▶</button><div>${hidden ? '<button class="talk-peek">Listen first · show the words</button>' : `<p lang="ja">${ja(s.ja)}</p><button class="talk-en">English</button>`}</div>`;
      line.querySelector('.talk-play')!.addEventListener('click', () => hear());
      line.querySelector('.talk-peek')?.addEventListener('click', () => draw(false));
      line.querySelector('.talk-en')?.addEventListener('click', e => { (e.currentTarget as HTMLElement).outerHTML = `<small>${esc(s.en)}</small>`; });
    };
    draw(listenFirst && t.replies.length > 1); hear();
  };
  const choose = (t: Step) => new Promise<Reply>(res => {
    let over = false; const give = (r: Reply) => { if (!over) { over = true; res(r); } };
    box.innerHTML = t.replies.map((r, i) => `<button class="talk-r mg-panel" data-i="${i}" lang="ja">${ja(r.ja)}</button>`).join('') + (canSpeak ? '<button class="talk-mic mg-panel">🎙 Say it</button>' : '');
    box.querySelectorAll<HTMLElement>('.talk-r').forEach(b => b.addEventListener('click', () => give(t.replies[Number(b.dataset.i)])));
    const mic = box.querySelector<HTMLButtonElement>('.talk-mic'); let stop: (() => void) | null = null, busy = false;
    // one tap: speak, and it goes in by itself when you stop talking (tapping again ends it sooner)
    mic?.addEventListener('click', async () => {
      if (stop) { stop(); return; } if (busy) return; busy = true; primeEar();
      const S = speech!, label = (s: string) => { mic.textContent = s; };
      try {
        stopVoice(); label('Getting ready…'); await S.loadSpeech(); if (!await S.openMic()) throw new Error('mic');
        const rec = await S.startRecording(10), ear = S.micStream(); label('■ Listening · tap when done'); mic.classList.add('on');
        const tapped = new Promise<void>(r => { stop = r; }); await Promise.race([left, tapped, ear ? watchEndpoint(ear, { silenceMs: 1000, noSpeechMs: 6000, maxMs: 9000 }).done : wait(4000)]); stop = null;
        mic.classList.remove('on'); label('One moment…'); const h = await rec.stop(); S.closeMic(); if (over || quit) return;
        const fake = (window as unknown as { yomichiHeard?: (a: string) => string }).yomichiHeard; if (fake) h.text = h.reading = fake(toWritten(t.any[0].ja));      // tests
        const best = t.any.map(r => ({ r, g: S.gradeHeard(h, [toWritten(r.ja), toReading(r.ja)]) })).sort((a, b) => Number(b.g.ok) - Number(a.g.ok) || b.g.similarity - a.g.similarity)[0];
        if (best.g.ok) { give(best.r); return; }
        msg.innerHTML = h.text ? `I heard <span lang="ja">${esc(h.text)}</span>, which doesn’t match a reply. Say it once more, or tap one.` : 'I didn’t hear anything. Say it once more, or tap a reply.'; label('🎙 Say it again');
      } catch { S.closeMic(); stop = null; mic.remove(); msg.textContent = 'The microphone isn’t available. Tap a reply instead.'; }
      busy = false;
    });
  });
  /** The order slip: a pencil circle around one choice in each row. */
  const slip = (f: NonNullable<Step['form']>) => new Promise<string>(res => {
    const got: string[] = f.rows.map(() => ''); line.innerHTML = ''; msg.textContent = '';
    box.innerHTML = `<div class="slip"><h4 lang="ja">${ja(f.title.ja)}</h4><p lang="ja">${ja(f.note.ja)}</p>${f.rows.map((w, i) => `<div class="slip-row" lang="ja"><b>${ja(w.label.ja)}</b><div>${w.opts.map(o => `<button data-r="${i}" data-m="${o.means}">${ja(o.ja)}</button>`).join('')}</div></div>`).join('')}<button class="slip-ok" disabled lang="ja">${ja('できました')}</button></div>`;
    box.querySelectorAll<HTMLButtonElement>('.slip-row button').forEach(b => b.addEventListener('click', () => { const i = Number(b.dataset.r); got[i] = b.dataset.m!; b.parentElement!.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); (box.querySelector('.slip-ok') as HTMLButtonElement).disabled = got.some(g => !g); }));
    box.querySelector('.slip-ok')!.addEventListener('click', () => { box.innerHTML = ''; res(got.join('|')); });
  });
  const tapOn = (label: string) => { box.innerHTML = `<button class="talk-r mg-panel">${label}</button>`; return Promise.race([left, new Promise<'ok'>(r => box.firstElementChild!.addEventListener('click', () => r('ok')))]); };
  try {
    let st = talk.next();
    while (!st.done && !quit) {
      const t = st.value;
      if (t.form) { const got = await Promise.race([left, slip(t.form)]); if (got === 'quit') break; const add = t.order?.(got); if (add) card.insertAdjacentHTML('beforeend', `<span>${esc(add)}</span>`); st = talk.next(got); continue; }
      show(t);
      if (!t.replies.length) { if (await tapOn('Continue') === 'quit') break; st = talk.next(''); continue; }
      const r = await Promise.race([left, choose(t)]); if (r === 'quit') break;
      // straight on: your line and what it meant stay in view for a moment, and a tap skips the wait
      box.innerHTML = `<button class="talk-you" lang="ja">${ja(r.ja)}<small>${esc(r.en)}</small></button>`; msg.textContent = ''; stopVoice();
      const add = t.order?.(r.means); if (add) card.insertAdjacentHTML('beforeend', `<span>${esc(add)}</span>`);
      await Promise.race([left, wait(1400), new Promise<void>(d => box.firstElementChild!.addEventListener('click', () => d()))]);
      st = talk.next(r.means);
    }
    if (!quit) addVisit(id);
  } finally { stopVoice(); speech?.closeMic(); el.remove(); }
  return !quit;
}
