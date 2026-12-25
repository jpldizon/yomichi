// A conversation at a shop counter: they ask, you answer by tapping a reply or saying it.
import { ja } from './ui';
import { say, stopVoice } from '../audio/voice';
import { toReading, toWritten } from '../language/furigana';
import { settings } from '../core/settings';
import { addClean, cleanVisits, visit, type Reply, type TalkId, type Turn } from '../world/shopTalk';
import type { Recording } from '../speech/service';

const wait = (ms: number) => new Promise<void>(r => window.setTimeout(r, ms));
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** Resolves with whether the visit was finished (not walked out of) and how many slips there were. */
export async function talkPanel(id: TalkId, who: string, voice: string, bowl?: string): Promise<{ finished: boolean; slips: number }> {
  const { turns, order } = visit(id, Math.random, bowl), listenFirst = cleanVisits(id) > 0;
  const el = document.createElement('div'); el.className = 'talk'; el.dataset.menu = '1';
  el.innerHTML = `<div class="talk-order mg-panel"><b>This time</b> ${order.map(o => `<span>${esc(o)}</span>`).join('')}</div>
    <div class="talk-box mg-panel"><div class="talk-who">${esc(who)}<button class="talk-x" aria-label="Leave">✕</button></div><div class="talk-line"></div><div class="talk-msg"></div><div class="talk-replies"></div></div>`;
  document.body.appendChild(el);
  const $ = (q: string) => el.querySelector(q) as HTMLElement, line = $('.talk-line'), msg = $('.talk-msg'), box = $('.talk-replies'), chips = [...el.querySelectorAll('.talk-order span')];
  let quit = false, slips = 0, chip = 0; const left = new Promise<'quit'>(r => $('.talk-x').addEventListener('click', () => { quit = true; r('quit'); }));
  const speech = settings.speakingMode ? await import('../speech/service') : null, canSpeak = !!speech?.speechSupported();
  const show = (t: Turn) => {
    msg.textContent = '';
    if (!t.say) { line.innerHTML = '<i>Your turn to speak first.</i>'; return; }
    const s = t.say, text = (hidden: boolean) => `<button class="talk-play" aria-label="Hear it again">▶</button><div>${hidden ? '<button class="talk-peek">Listen first · show the words</button>' : `<p lang="ja">${ja(s.ja)}</p><button class="talk-en">English</button>`}</div>`;
    const draw = (hidden: boolean) => {
      line.innerHTML = text(hidden); line.querySelector('.talk-play')!.addEventListener('click', () => void say(s.ja, { speaker: voice }));
      line.querySelector('.talk-peek')?.addEventListener('click', () => draw(false));
      line.querySelector('.talk-en')?.addEventListener('click', e => { (e.currentTarget as HTMLElement).outerHTML = `<small>${esc(s.en)}</small>`; });
    };
    draw(listenFirst && t.replies.length > 1); void say(s.ja, { speaker: voice });
  };
  const choose = (t: Turn) => new Promise<Reply>(res => {
    box.innerHTML = t.replies.map((r, i) => `<button class="talk-r mg-panel" data-i="${i}" lang="ja">${ja(r.ja)}</button>`).join('') + (canSpeak ? '<button class="talk-mic mg-panel">🎤 Say it</button>' : '');
    box.querySelectorAll<HTMLElement>('.talk-r').forEach(b => b.addEventListener('click', () => res(t.replies[Number(b.dataset.i)])));
    const mic = box.querySelector<HTMLButtonElement>('.talk-mic'); let rec: Recording | null = null, busy = false;
    mic?.addEventListener('click', async () => {
      if (busy) return; busy = true;
      try {
        if (!rec) { stopVoice(); rec = await speech!.startRecording(8); mic.textContent = '■ Done'; msg.textContent = 'Listening…'; }
        else {
          mic.textContent = '…'; const h = await rec.stop(); rec = null; mic.textContent = '🎤 Say it';
          const g = t.replies.map(r => ({ r, g: speech!.gradeHeard(h, [toWritten(r.ja), toReading(r.ja)]) })).sort((a, b) => Number(b.g.ok) - Number(a.g.ok) || b.g.similarity - a.g.similarity)[0];
          if (g.g.ok) { res(g.r); return; }
          msg.innerHTML = h.text ? `Heard <span lang="ja">${esc(h.text)}</span>. Try once more, or tap a reply.` : 'Didn’t catch that. Try once more, or tap a reply.';
        }
      } catch { rec = null; mic.remove(); msg.textContent = 'The microphone isn’t available. Tap a reply instead.'; }
      busy = false;
    });
  });
  try {
    for (const t of turns) {
      show(t); const asked = t.replies.length > 1 && t.want !== '*';
      if (!t.replies.length) { box.innerHTML = '<button class="talk-r mg-panel">Go on</button>'; if (await Promise.race([left, new Promise<'ok'>(r => box.firstElementChild!.addEventListener('click', () => r('ok')))]) === 'quit') break; continue; }
      if (asked) chips[chip]?.classList.add('now');
      for (;;) {
        const r = await Promise.race([left, choose(t)]); if (r === 'quit') break;
        if (t.want !== '*' && r.means !== t.want) { slips++; msg.innerHTML = `That says “${esc(r.en)}” Check what you want and try again.`; continue; }
        box.innerHTML = `<div class="talk-you" lang="ja">${ja(r.ja)}<small>${esc(r.en)}</small></div>`; msg.textContent = ''; stopVoice();
        if (asked) { chips[chip]?.classList.remove('now'); chips[chip++]?.classList.add('got'); }
        await Promise.race([left, wait(1500)]); break;
      }
      if (quit) break;
    }
    if (!quit && !slips) addClean(id);
  } finally { stopVoice(); speech?.closeMic(); el.remove(); }
  return { finished: !quit, slips };
}
