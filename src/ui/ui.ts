import { BRANCHES, branchById, type BranchId } from '../combat/branches';
import { ABILITIES, type Challenge } from '../combat/content';
import { ISSUE_TEXT } from '../speech/grade';
import { say, unlockAudio, stopVoice, audioManifest, sampleLine } from '../audio/voice';
import { loadSpeech, speechState, speechProgress, speechEngine, speechSupported, startRecording, gradeHeard, openMic, closeMic, type Recording } from '../speech/service';
import { knowsKanjiRun, getLearner, resetLearning } from '../learning/session';
import { domainReports, b1Report } from '../learning/proficiency';
import { settings, saveSettings } from '../core/settings';

// HTML layer over the canvas: Japanese text, prompts, challenge panels,
// HP bars, title cards and settings. Placeholder look, pending gate V4.

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** 漢字{よみ} → ruby; [word] → highlighted target without furigana. */
export function ja(s: string, readings = false): string {
  return esc(s)
    .replace(/\[([^\]]+)\]/g, (_, w) => `<mark>${w.replace(/\{[^}]*\}/g, '')}</mark>`)
    // furigana fades over words you have learned
    .replace(/([\u4e00-\u9fff々]+)\{([^}]+)\}/g, (_, k: string, r: string) => !readings && knowsKanjiRun(k) ? k : `<ruby>${k}<rt>${r}</rt></ruby>`);
}

/** Answer options: readings on all of them, or on none once every word there is learned. One bare word among them would give the answer away. */
export function jaOptions(opts: string[]): string[] {
  const all = opts.every(o => [...o.matchAll(/([\u4e00-\u9fff々]+)\{/g)].every(m => knowsKanjiRun(m[1])));
  return opts.map(o => ja(o, !all));
}

export interface ChallengeResult { correct: boolean; ms: number; spoken: boolean; }

export class UI {
  private toastTimer = 0;

  constructor(onSettingsChange: () => void) {
    if (location.search.includes("test")) (window as unknown as { yomichiUI: UI }).yomichiUI = this;
    $('#pips').innerHTML = BRANCHES.map(b =>
      `<div class="pip" data-b="${b.id}" style="--c:${hex(b.color)}"><span>${b.mark}</span><i></i><i></i><i></i></div>`).join('');
    this.buildSettings(onSettingsChange);
  }

  mode(m: 'street' | 'combat') { document.body.dataset.mode = m; }

  // ---------- prompts and HUD ----------
  banner(html: string | null, color?: number) {
    const el = $('#banner');
    if (!html) { el.classList.remove('show'); return; }
    el.innerHTML = html;
    el.style.setProperty('--c', color ? hex(color) : '#f2efe6');
    el.classList.add('show');
  }

  sliceKanaText(kana: string) {
    return settings.instructions === 'ja' ? `「<b lang="ja">${kana}</b>」を<ruby>斬<rt>き</rt></ruby>れ` : `Slice <b lang="ja">${kana}</b>`;
  }
  /** Kanji defense prompt: the reading OR the meaning, never both, never in parentheses. */
  /** The defense prompt names the reading OR the meaning (the learner model alternates them), never both. */
  sliceKanjiText(reading: string, meaning: string, by: 'reading' | 'meaning' = Math.random() < 0.5 ? 'reading' : 'meaning') {
    if (settings.instructions === 'ja') return by === 'reading'
      ? `「<b lang="ja">${reading}</b>」を<ruby>斬<rt>き</rt></ruby>れ`
      : `「<b>${meaning}</b>」の<ruby>漢字<rt>かんじ</rt></ruby>を<ruby>斬<rt>き</rt></ruby>れ`;
    return by === 'meaning' ? `Slice <b>${meaning}</b>` : `Slice <b lang="ja">${reading}</b>`;
  }

  progress(counts: Record<BranchId, number>, armed: BranchId | null) {
    for (const el of document.querySelectorAll<HTMLElement>('.pip')) {
      const b = el.dataset.b as BranchId;
      el.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < counts[b]));
      el.classList.toggle('armed', armed === b);
    }
  }

  hp(who: 'player' | 'enemy', hp: number, max: number, name?: string) {
    const el = $(who === 'player' ? '#php' : '#ehp');
    if (name !== undefined) el.querySelector('.name')!.innerHTML = name;
    (el.querySelector('.fill') as HTMLElement).style.width = `${Math.max(0, 82.4 * hp / max)}%`;
    el.querySelector('.num')!.textContent = `${Math.max(0, hp)} / ${max}`;
  }

  toast(msg: string, ms = 1500) {
    const el = $('#toast');
    el.innerHTML = msg; el.dataset.msg = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Let a message that is still up go after `ms`; a newer message is left alone. */
  toastUntil(msg: string, ms: number) {
    const el = $('#toast'); if (el.dataset.msg !== msg) return;
    clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Full-screen card for intros and results. Resolves when tapped (or after ms if no button). */
  card(html: string, button?: string, ms = 0): Promise<void> {
    const el = $('#card');
    el.innerHTML = `<div class="inner">${html}${button ? `<button>${button}</button>` : ''}</div>`;
    el.classList.add('show');
    return new Promise(res => {
      const done = () => { el.classList.remove('show'); res(); };
      if (button) el.querySelector('button')!.addEventListener('click', done, { once: true });
      else window.setTimeout(done, ms);
    });
  }

  // ---------- challenges ----------
  challenge(c: Challenge): Promise<ChallengeResult> {
    const panel = $('#challenge');
    const b = branchById(c.branch);
    const ab = ABILITIES[c.branch];
    panel.style.setProperty('--c', hex(b.color));
    const head = `<div class="ctag">${b.mark} ${ab.name} <span class="lvl">${c.level}</span></div>`;
    panel.classList.add('open');
    const started = performance.now();

    return new Promise(resolve => {
      const finish = (correct: boolean, spoken = false) => {
        closeMic(); stopVoice();                                   // mic only stays open during a speaking challenge
        panel.classList.remove('open');
        panel.innerHTML = '';
        resolve({ correct, ms: performance.now() - started, spoken });
      };
      const choices = (opts: string[]) =>
        `<div class="copts">${jaOptions(opts).map((o, i) => `<button data-i="${i}" lang="ja">${o}</button>`).join('')}</div>`;
      const bindChoices = (answer: number) =>
        panel.querySelectorAll<HTMLButtonElement>('.copts button').forEach(btn =>
          btn.addEventListener('click', () => {
            const ok = Number(btn.dataset.i) === answer;
            btn.classList.add(ok ? 'right' : 'wrong');
            // a wrong answer shows the right one before moving on, so the miss teaches something
            if (!ok) panel.querySelector<HTMLButtonElement>(`.copts button[data-i="${answer}"]`)?.classList.add('right');
            panel.querySelectorAll<HTMLButtonElement>('.copts button').forEach(b => b.disabled = true);
            window.setTimeout(() => finish(ok), ok ? 260 : 1300);
          }, { once: true }));

      if (c.kind === 'choice') {
        panel.innerHTML = `${head}<div class="cq">${c.question}</div><div class="cprompt" lang="ja">${ja(c.prompt)}</div>${choices(c.options)}`;
        bindChoices(c.answer);
      } else if (c.kind === 'listen') {
        panel.innerHTML = `${head}<div class="cq">${c.question}</div><button class="play">▶ Play again</button>${choices(c.options)}`;
        const playBtn = panel.querySelector('.play') as HTMLElement;
        let lastVoice: string | undefined;
        // replays use another speaker when there are several, so the ear learns more than one voice
        const play = () => { unlockAudio(); playBtn.classList.remove('pulse'); void say(c.audio, { avoid: lastVoice }).then(v => { lastVoice = v; }); };
        playBtn.addEventListener('click', play);
        play();
        window.setTimeout(() => { try { if (!speechSynthesis.speaking && !speechSynthesis.pending) playBtn.classList.add('pulse'); } catch { /* none */ } }, 900);
        bindChoices(c.answer);
      } else {
        this.speakChallenge(panel, head, c, finish);
      }
    });
  }

  private speakChallenge(panel: HTMLElement, head: string, c: Extract<Challenge, { kind: 'speak' }>, finish: (ok: boolean, spoken?: boolean) => void) {
    const tiles = () => {
      closeMic();
      // Speaking Mode off: build the same response from tiles (tests the same knowledge, silently)
      const picked: number[] = [];
      panel.innerHTML = `${head}<div class="cprompt small" lang="ja">${ja(c.situation)}</div>
        <div class="built" lang="ja"></div><div class="tiles">${c.tiles.map((t, i) => `<button data-i="${i}" lang="ja">${ja(t)}</button>`).join('')}</div>
        <button class="undo">Undo</button>`;
      const built = panel.querySelector('.built') as HTMLElement;
      const draw = () => { built.innerHTML = picked.map(i => ja(c.tiles[i])).join(' ') || '<span class="dim">tap tiles in order</span>'; };
      draw();
      panel.querySelectorAll<HTMLButtonElement>('.tiles button').forEach(btn => btn.addEventListener('click', () => {
        const i = Number(btn.dataset.i);
        if (picked.includes(i)) return;
        picked.push(i); btn.disabled = true; draw();
        if (picked.length === c.order.length) {
          const ok = picked.every((p, k) => p === c.order[k]);
          built.classList.add(ok ? 'right' : 'wrong');
          if (!ok) built.innerHTML = c.order.map(i => ja(c.tiles[i])).join(' ');
          window.setTimeout(() => finish(ok), ok ? 380 : 1500);
        }
      }));
      panel.querySelector('.undo')!.addEventListener('click', () => {
        const i = picked.pop();
        if (i !== undefined) (panel.querySelector(`.tiles button[data-i="${i}"]`) as HTMLButtonElement).disabled = false;
        draw();
      });
    };
    if (!settings.speakingMode || !speechSupported()) {
      if (settings.speakingMode) this.toast('The microphone isn’t available here, so using tiles');
      tiles();
      return;
    }
    // never wait on the engine mid-fight: until it's downloaded, use tiles and keep loading in the background
    if (speechState() !== 'ready') {
      if (speechState() === 'failed') this.toast('Speech engine couldn’t download. Connect to Wi-Fi once; using tiles');
      else { void loadSpeech().catch(() => undefined); this.toast(`Speech engine downloading (${Math.round(speechProgress() * 100)}%), using tiles for now`); }
      tiles();
      return;
    }
    // Speaking Mode on: offline Whisper via the speech service. Temporary UI: the Speaking minigame isn't designed yet.
    panel.innerHTML = `${head}<div class="cprompt small" lang="ja">${ja(c.situation)}</div>
      <button class="mic">🎤 Tap, speak, tap again</button><div class="heard dim" lang="ja"></div><button class="undo">Use tiles instead</button>`;
    const heard = panel.querySelector('.heard') as HTMLElement, mic = panel.querySelector('.mic') as HTMLButtonElement;
    panel.querySelector('.undo')!.addEventListener('click', tiles);
    void openMic();                                   // open now so the first tap records instantly
    let rec: Recording | null = null, tries = 0;
    mic.addEventListener('click', async () => {
      if (rec) {
        const r = rec; rec = null; mic.disabled = true; heard.textContent = 'Recognising…';
        try {
          const h = await r.stop(), g = gradeHeard(h, c.accepted);
          heard.textContent = h.text || '…';
          if (g.uncertain) {                          // unclear audio is never graded: retry, then fall back to tiles
            if (++tries >= 3) { this.toast('Couldn’t hear clearly, so switching to tiles'); tiles(); return; }
            heard.innerHTML = `「${h.text || '…'}」<br><small>Didn’t catch ${g.missing ? `「${g.missing}」` : 'that'} clearly. Try again.</small>`;
            mic.disabled = false; mic.textContent = '🎤 Tap, speak, tap again'; return;
          }
          heard.classList.add(g.ok ? 'right' : 'wrong');
          // closeness of the transcript (debugging aid), never a pronunciation score
          const pct = `<small>transcript ${Math.round(g.similarity * 100)}% close</small>`;
          heard.innerHTML = g.ok ? `「${h.text}」<br>${pct}`
            : `「${h.text}」 ${pct}<br><small>${g.issue ? ISSUE_TEXT[g.issue] : ''}</small><br><small lang="ja">${ja(c.accepted[0])}</small>`;
          window.setTimeout(() => finish(g.ok, true), g.ok ? 600 : 1600);
        } catch (err) {
          heard.textContent = (err as Error)?.message?.startsWith('Recognition') || (err as Error)?.message?.startsWith('The speech')
            ? `${(err as Error).message} Or use tiles.` : 'Something went wrong with the microphone. Try again, or use tiles.';
          mic.disabled = false; mic.textContent = '🎤 Tap, speak, tap again';
          if (speechState() !== 'ready') { this.toast('Speech engine restarting, using tiles'); tiles(); }
        }
        return;
      }
      try { rec = await startRecording(); mic.textContent = '■ Tap when done'; heard.textContent = 'Listening…'; }
      catch { heard.textContent = 'Microphone permission is needed for Speaking Mode.'; }
    });
  }

  // ---------- settings ----------
  private buildSettings(onChange: () => void) {
    const box = $('#settings');
    const row = (id: string, label: string, on: boolean) => `<label><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
    box.innerHTML = `<h3>Your Japanese</h3><div id="prof"></div>
      <h3 style="margin-top:22px">Settings</h3>
      ${row('s-ja', 'Instructions in Japanese (「は」を斬れ)', settings.instructions === 'ja')}
      <label>Kana prompt <select id="s-kana">
        <option value="romaji">Romaji → slice the kana (ra → ら)</option>
        <option value="reverse">Kana → slice the romaji (ら → ra)</option>
        <option value="script">Katakana → slice the hiragana (ラ → ら)</option></select></label>
      ${row('s-speak', 'Speaking Mode (use the microphone)', settings.speakingMode)}<div id="s-speech" class="note"></div>
      ${row('s-left', 'Left-handed joystick in the street', settings.leftHanded)}
      ${row('s-play', 'Playtest mode (answers don’t count as progress)', settings.playtest)}
      <button id="s-reset" type="button" class="danger">Reset learning progress</button>
      <h3 style="margin-top:22px">Voices</h3><div id="s-voices" class="note">Loading…</div>
      <div class="note" style="margin-top:14px">Stroke order: <a href="https://kanjivg.tagaini.net" target="_blank" rel="noopener">KanjiVG</a> by Ulrich Apel (CC BY-SA 3.0). Kanji meanings and readings: KANJIDIC2, EDRDG (CC BY-SA 4.0). N3/N2 word lists: Jonathan Waller, tanos.co.uk (CC BY); meanings from open-anki-jlpt-decks by Jamie Sinclair (MIT). Town maps: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors (ODbL).</div>
      <div class="ver"><span id="s-ver">Version ${buildLabel(__BUILD__)}</span>
        <button id="s-update" type="button">Check for updates</button><div id="s-upd" class="note"></div></div>
      <button id="s-close">Back</button>`;
    $('#s-update').addEventListener('click', () => void this.checkForUpdate());
    void this.renderVoices();
    const bind = (id: string, fn: (v: boolean) => void) =>
      ($('#' + id) as HTMLInputElement).addEventListener('change', e => { fn((e.target as HTMLInputElement).checked); saveSettings(); onChange(); });
    bind('s-ja', v => settings.instructions = v ? 'ja' : 'en');
    bind('s-speak', v => { settings.speakingMode = v; if (v) this.prepareSpeech(); });
    if (settings.speakingMode) this.prepareSpeech();
    bind('s-left', v => settings.leftHanded = v);
    bind('s-play', v => settings.playtest = v);
    const reset = $('#s-reset') as HTMLButtonElement;
    let armed = 0;
    reset.addEventListener('click', () => {
      if (!armed) { reset.textContent = 'Tap again to erase all progress'; armed = window.setTimeout(() => { armed = 0; reset.textContent = 'Reset learning progress'; }, 3000); return; }
      clearTimeout(armed); armed = 0;
      void Promise.all([resetLearning(), import('../learn/ofuda').then(m => m.resetOfuda())]).then(() => { reset.textContent = 'Progress erased'; this.renderProficiency(); });
    });
    const sel = $('#s-kana') as HTMLSelectElement;
    sel.value = settings.kanaPrompt;
    sel.addEventListener('change', () => { settings.kanaPrompt = sel.value as typeof settings.kanaPrompt; saveSettings(); onChange(); });
    $('#s-close').addEventListener('click', () => box.classList.remove('open'));
    $('#gear').addEventListener('pointerdown', e => { e.stopPropagation(); box.classList.toggle('open'); if (box.classList.contains('open')) this.renderProficiency(); });
  }

  /** Voice credits (required by each voice's terms) with a sample button per voice. */
  private async renderVoices() {
    const box = document.getElementById('s-voices'); if (!box) return;
    const m = await audioManifest(); const ids = Object.keys(m.speakers);
    if (!ids.length) { box.textContent = 'Listening uses the phone’s built-in voice for now.'; return; }
    box.innerHTML = ids.map(id => `<div class="vrow"><button type="button" data-v="${id}" aria-label="Play a sample">▶</button>
      <span lang="ja">${m.speakers[id].name}</span><small>${m.speakers[id].credit ?? ''}</small></div>`).join('')
      + '<p class="note">Lines without a recorded clip still use the phone’s voice.</p>';
    box.querySelectorAll<HTMLButtonElement>('button[data-v]').forEach(b => b.addEventListener('click', () => {
      unlockAudio();
      const line = sampleLine(b.dataset.v!); if (line) void say(line, { speaker: b.dataset.v! });
    }));
  }

  /** Compare this copy's build with the one on the server; offer to update. */
  private async checkForUpdate() {
    const out = $('#s-upd'), btn = $('#s-update') as HTMLButtonElement;
    out.textContent = 'Checking…'; btn.disabled = true;
    try {
      const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const { build } = await r.json() as { build: string };
      if (build === __BUILD__) { out.textContent = 'You’re on the latest version.'; btn.disabled = false; return; }
      out.innerHTML = `New version available (${buildLabel(build)}). <button id="s-apply" type="button">Update now</button>`;
      $('#s-apply').addEventListener('click', () => void applyUpdate(out));
    } catch {
      out.textContent = 'Couldn’t reach the server (offline?). Try again when connected.';
    }
    btn.disabled = false;
  }

  /** Download the offline speech engine in the background, showing progress under the setting. */
  private prepareSpeech() {
    const note = () => document.getElementById('s-speech');
    const show = (t: string) => { const n = note(); if (n) n.textContent = t; };
    if (!speechSupported()) return show('The microphone isn’t available in this browser.');
    const done = () => show(speechEngine() === 'reazon' ? '✓ New Japanese speech engine is installed and working. Nothing else to download.' : 'This phone couldn’t run the new Japanese speech engine, so the older, less accurate one is in use.');
    if (speechState() === 'ready') return done();
    show('Downloading the offline speech engine (about 130 MB, first time only; Wi-Fi recommended)…');
    loadSpeech(f => show(`Downloading the offline speech engine: ${Math.round(f * 100)}% (first time only)`))
      .then(done)
      .catch(() => show('Download failed. Check the connection and toggle Speaking Mode again.'));
  }

  /** N2 readiness per domain and B1 communication, shown separately; speed is listed apart. */
  private renderProficiency() {
    const L = getLearner(), reps = domainReports(L), b1 = b1Report(L);
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const cell = (c: { total: number; learned: number }) => c.total
      ? `<td><div class="pbar"><i style="width:${pct(c.learned / c.total)}"></i></div><span>${c.learned}/${c.total}</span></td>` : '<td class="dim">–</td>';
    const rows = reps.map(r => `<tr><th>${r.label}<small>${r.estimate}</small></th>${r.levels.map(cell).join('')}<td class="ready">${pct(r.readiness)}</td></tr>`).join('');
    const speed = reps.filter(r => r.fluencyMs).map(r => `${r.label} ${(r.fluencyMs! / 1000).toFixed(1)} s`).join(' · ') || 'no answers yet';
    $('#prof').innerHTML = `
      <p class="note">JLPT N2 readiness: what you've learned at each level (learned = remembered for at least a day). The JLPT doesn't test speaking, so speaking is below with communication.</p>
      <table class="ptab"><tr><th></th><th>N5</th><th>N4</th><th>N3</th><th>N2</th><th>N1</th><th>N2 ready</th></tr>${rows}</table>
      <p class="note" style="margin-top:12px"><b>CEFR B1 communication</b> (measured separately): ${b1.measured ? `${pct(b1.success)} success over ${b1.tasks} practical tasks` : `not measured yet. It comes from practical situations and conversations (${b1.tasks} so far; 20 needed)`}.
        <br>Speaking: ${b1.spokenMastered} of ${b1.speakingItems} phrases mastered by voice (tiles and typing never count).</p>
      <p class="note">Answer speed, not part of proficiency: ${speed}.</p>`;
  }
}

/** Placeholder listening audio via the phone's Japanese voice. Final game uses pre-generated clips. */
// iOS quirks: an utterance with no live reference can be garbage-collected mid-sentence, and speak()
// straight after cancel() gets cut off. Keep a reference and leave a short gap after cancelling.
let current: SpeechSynthesisUtterance | null = null;
export function speak(text: string): void {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; u.rate = 0.92;
    const v = speechSynthesis.getVoices().find(v => v.lang.startsWith('ja'));
    if (v) u.voice = v;
    u.onend = u.onerror = () => { if (current === u) current = null; };
    current = u;
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if (busy) speechSynthesis.cancel();
    window.setTimeout(() => { if (current !== u) return; speechSynthesis.resume(); speechSynthesis.speak(u); }, busy ? 150 : 0);
  } catch { /* no speech synthesis */ }
}

/**
 * iOS only lets speech start from a tap. The challenge opens from a slash (a drag), so the first clip
 * was silent. Unlock speech with a silent utterance on the first tap anywhere, and load voices early.
 */
export function unlockSpeechOnFirstTap() {
  try { speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices()); } catch { /* none */ }
  const unlock = () => {
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ja-JP'; speechSynthesis.speak(u); } catch { /* none */ }
    unlockAudio();
    window.removeEventListener('touchend', unlock); window.removeEventListener('click', unlock);
  };
  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('click', unlock);
}

/** Build id (base-36 timestamp) as a readable local date and time. */
function buildLabel(build: string): string {
  const t = parseInt(build, 36);
  return Number.isFinite(t) ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : build;
}

/** Fetch the new service worker and files, then reload into the new version. Saves first. */
async function applyUpdate(out: HTMLElement) {
  out.textContent = 'Updating…';
  try { await (window as unknown as { yomichiLearning?: { saveNow(): Promise<void> } }).yomichiLearning?.saveNow(); } catch { /* keep going */ }
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (reg) {
    const swapped = new Promise<void>(res => navigator.serviceWorker.addEventListener('controllerchange', () => res(), { once: true }));
    try { await reg.update(); } catch { /* offline: fall through to reload */ }
    await Promise.race([swapped, new Promise(r => setTimeout(r, 8000))]);
  }
  location.reload();
}
