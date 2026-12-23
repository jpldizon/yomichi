// The custom kana flick keyboard (standard Japanese 12-key layout, as on iPhone).
// Tap a key for its あ-column kana; flick left / up / right / down for the い / う / え / お columns.
// The ゛゜小 key cycles the last character through its dakuten, handakuten and small forms (は→ば→ぱ).
// The keyboard can sit centred, or anchored left or right for one-handed play; the choice is kept per device.
// Placeholder look; it is plain HTML so it can sit inside any minigame overlay or the text-input provider.

import type { TextInputProvider, TextRequest } from './textInput';

// [tap, left, up, right, down]
const KEYS: { label: string; out: string[] }[] = [
  { label: 'あ', out: ['あ', 'い', 'う', 'え', 'お'] }, { label: 'か', out: ['か', 'き', 'く', 'け', 'こ'] }, { label: 'さ', out: ['さ', 'し', 'す', 'せ', 'そ'] },
  { label: 'た', out: ['た', 'ち', 'つ', 'て', 'と'] }, { label: 'な', out: ['な', 'に', 'ぬ', 'ね', 'の'] }, { label: 'は', out: ['は', 'ひ', 'ふ', 'へ', 'ほ'] },
  { label: 'ま', out: ['ま', 'み', 'む', 'め', 'も'] }, { label: 'や', out: ['や', '', 'ゆ', '', 'よ'] }, { label: 'ら', out: ['ら', 'り', 'る', 'れ', 'ろ'] },
  { label: '゛゜小', out: ['MOD', '', '', '', ''] }, { label: 'わ', out: ['わ', 'を', 'ん', 'ー', ''] }, { label: '、。', out: ['、', '。', '？', '！', ''] },
];

// one press of ゛゜小 moves a character to the next form in its cycle
const CYCLES = ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つっづ', 'てで', 'とど',
  'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ', 'あぁ', 'いぃ', 'うぅゔ', 'えぇ', 'おぉ', 'やゃ', 'ゆゅ', 'よょ', 'わゎ'];
const NEXT = new Map<string, string>();
for (const c of CYCLES) for (let i = 0; i < c.length; i++) NEXT.set(c[i], c[(i + 1) % c.length]);
/** The next dakuten / handakuten / small form of a kana (unchanged if it has none). */
export const cycleKana = (ch: string) => NEXT.get(ch) ?? ch;

/** Which flick a drag is: 0 tap, 1 left, 2 up, 3 right, 4 down. */
export function flickDir(dx: number, dy: number, threshold = 18): number {
  if (Math.hypot(dx, dy) < threshold) return 0;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : (dy < 0 ? 2 : 4);
}

export type FlickSide = 'center' | 'left' | 'right';
const SIDE_KEY = 'yomichi.flickSide';
export const flickSide = (): FlickSide => { try { return (localStorage.getItem(SIDE_KEY) as FlickSide) || 'center'; } catch { return 'center'; } };
const saveSide = (s: FlickSide) => { try { localStorage.setItem(SIDE_KEY, s); } catch { /* private mode */ } };

export interface FlickOptions { onChange?: (value: string) => void; onSubmit?: (value: string) => void; maxLength?: number; submitLabel?: string }
export interface Flick { el: HTMLElement; value: () => string; set: (v: string) => void; destroy: () => void }

/** A keyboard element; place it with `container.appendChild(k.el)`. */
export function flickKeyboard(o: FlickOptions = {}): Flick {
  let value = '';
  const el = document.createElement('div');
  el.className = `flick side-${flickSide()}`;
  el.innerHTML = `
    <div class="fk-bar"><button class="fk-side" data-s="left" aria-label="Keyboard left">◀</button><button class="fk-side" data-s="center" aria-label="Keyboard centre">●</button><button class="fk-side" data-s="right" aria-label="Keyboard right">▶</button></div>
    <div class="fk-grid">
      ${KEYS.map((k, i) => `<button class="fk-key${k.out[0] === 'MOD' ? ' fk-mod' : ''}" data-k="${i}" style="grid-area:k${i}" lang="ja">${k.label}</button>`).join('')}
      <button class="fk-del" style="grid-area:del" aria-label="Delete">⌫</button>
      <button class="fk-ok" style="grid-area:ok">${o.submitLabel ?? '確定'}</button>
    </div>
    <div class="fk-pop" hidden></div>`;
  const pop = el.querySelector<HTMLElement>('.fk-pop')!;
  const emit = () => o.onChange?.(value);
  const type = (ch: string) => {
    if (!ch) return;
    if (ch === 'MOD') { if (value) { value = value.slice(0, -1) + cycleKana(value.slice(-1)); emit(); } return; }
    if (o.maxLength && [...value].length >= o.maxLength) return;
    value += ch; emit();
  };

  const showPop = (key: HTMLElement, out: string[], dir: number) => {
    const r = key.getBoundingClientRect(), host = el.getBoundingClientRect();
    pop.hidden = false;
    pop.style.left = `${r.left - host.left + r.width / 2}px`; pop.style.top = `${r.top - host.top + r.height / 2}px`;
    // centre, left, up, right, down
    pop.innerHTML = out.map((c, i) => c && c !== 'MOD' ? `<span class="p${i}${i === dir ? ' on' : ''}" lang="ja">${c}</span>` : '').join('');
  };

  for (const key of el.querySelectorAll<HTMLElement>('.fk-key')) {
    const out = KEYS[Number(key.dataset.k)].out;
    let sx = 0, sy = 0, dir = 0, id = -1;
    key.addEventListener('pointerdown', e => {
      e.preventDefault(); id = e.pointerId; key.setPointerCapture(id);
      sx = e.clientX; sy = e.clientY; dir = 0; key.classList.add('down');
      if (out[0] !== 'MOD') showPop(key, out, 0);
    });
    key.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const d = flickDir(e.clientX - sx, e.clientY - sy);
      if (d !== dir && (d === 0 || out[d])) { dir = d; if (out[0] !== 'MOD') showPop(key, out, dir); }
    });
    const up = (e: PointerEvent, cancel = false) => {
      if (e.pointerId !== id) return;
      id = -1; key.classList.remove('down'); pop.hidden = true;
      if (!cancel) type(out[dir] || (dir === 0 ? '' : ''));
    };
    key.addEventListener('pointerup', e => up(e));
    key.addEventListener('pointercancel', e => up(e, true));
  }

  // delete: tap removes one, holding repeats
  const del = el.querySelector<HTMLElement>('.fk-del')!;
  let rep = 0, repT = 0;
  const delOne = () => { if (value) { value = [...value].slice(0, -1).join(''); emit(); } };
  del.addEventListener('pointerdown', e => { e.preventDefault(); delOne(); repT = window.setTimeout(() => { rep = window.setInterval(delOne, 90); }, 420); });
  const stop = () => { clearTimeout(repT); clearInterval(rep); };
  del.addEventListener('pointerup', stop); del.addEventListener('pointercancel', stop); del.addEventListener('pointerleave', stop);

  el.querySelector('.fk-ok')!.addEventListener('click', () => o.onSubmit?.(value));
  for (const b of el.querySelectorAll<HTMLElement>('.fk-side')) b.addEventListener('click', () => {
    const s = b.dataset.s as FlickSide; saveSide(s);
    el.classList.remove('side-left', 'side-center', 'side-right'); el.classList.add(`side-${s}`);
    el.dispatchEvent(new CustomEvent('flickside', { bubbles: true, detail: s }));
  });

  return { el, value: () => value, set: v => { value = v; emit(); }, destroy: () => { stop(); el.remove(); } };
}

/** Text-input provider: the flick keyboard for kana answers, the phone keyboard for everything else. */
export class FlickTextInput implements TextInputProvider {
  constructor(private fallback: TextInputProvider) {}
  open(req: TextRequest): Promise<string | null> {
    if (!req.kanaOnly) return this.fallback.open(req);
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'textin flickin';
      box.innerHTML = `${req.prompt ? `<div class="tprompt" lang="ja">${req.prompt}</div>` : ''}<div class="fk-field" lang="ja"></div><button class="tcancel" type="button">Cancel</button>`;
      const field = box.querySelector<HTMLElement>('.fk-field')!;
      const show = (v: string) => { field.textContent = v || (req.placeholder ?? ''); field.classList.toggle('empty', !v); };
      show('');
      const done = (v: string | null) => { k.destroy(); box.remove(); resolve(v); };
      const k = flickKeyboard({ onChange: show, onSubmit: v => done(v.trim() || null), maxLength: req.maxLength });
      box.insertBefore(k.el, box.querySelector('.tcancel'));
      box.querySelector('.tcancel')!.addEventListener('click', () => done(null));
      document.body.appendChild(box);
    });
  }
}
