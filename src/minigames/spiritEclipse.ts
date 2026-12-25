// Spirit Eclipse (発話): the Speaking branch's minigame (recovery).
// A two-polarity shield — gold 陽 (healing) and purple 陰 (cleansing) — sits in the middle of the field.
// Spirit orbs fly in from every side; drag anywhere to rotate the shield so each orb meets its own colour.
// While playing, the player says their Japanese answer. The answer ends hands-free: stop talking (or say
// 「以上です」 and stop); a small Done button is the emergency fallback. Recognition then runs with the field
// frozen, so its latency never costs anything. Unclear audio is a retry, never a Japanese mistake.
// All feedback is visual: the open mic mutes game audio on iPhone. Placeholder visuals (art note at the bottom).

import { absorbs, comboMult, eclipseTune, physicalGrade, type EclipseStats, type Polarity, type SpokenGrade } from './eclipseCore';
import { openMic, closeMic, micStream, startRecording, gradeHeard, loadSpeech, type Heard } from '../speech/service';
import { ja } from '../ui/ui';
import { primeEar, watchEndpoint, stripCloser, stripCloserReading, type EndReason } from '../speech/endpoint';
import { ISSUE_TEXT, type SpeechGrade } from '../speech/grade';

export interface EclipseInput { situation: string; accepted: string[]; level: string; color: string }
export interface EclipseResult {
  technical: null | 'mic' | 'speech' | 'unclear';   // a technical failure: no language evidence at all
  grade: SpokenGrade | null; heard: string; retries: number;
  stats: EclipseStats; physical: number; ms: number; best: boolean;
  assisted: boolean;                                // the answer was in view when they said it
  trusted: boolean;                                 // they told us the recognizer got it wrong: count the recovery, record nothing
}

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const SKILL_KEY = 'yomichi.eclipseSkill';
const loadSkill = () => { try { return Number(localStorage.getItem(SKILL_KEY) ?? 0.25); } catch { return 0.25; } };
const saveSkill = (v: number) => { try { localStorage.setItem(SKILL_KEY, String(Math.max(0, Math.min(1, v)))); } catch { /* private mode */ } };
const pbKey = (tier: number) => `yomichi.eclipsePB.t${tier}`;

interface Orb { pol: Polarity; theta: number; born: number; travel: number; done?: 'absorbed' | 'wrong'; at?: number }

export function spiritEclipse(c: EclipseInput): Promise<EclipseResult> {
  const skill = loadSkill(), T = eclipseTune(skill);
  const pbStore = (() => { try { return Number(localStorage.getItem(pbKey(T.tier)) ?? 0); } catch { return 0; } })();
  const root = document.createElement('div');
  root.id = 'eclipse';
  root.style.setProperty('--c', c.color);
  root.innerHTML = `
    <div class="se-banner mg-banner"><span class="se-tag">発話 Spirit Eclipse <span class="lvl">${c.level}</span></span>
      <div class="se-q">${esc(c.situation)}</div></div>
    <div class="se-hud"><span class="se-score">0</span><span class="se-combo"></span><span class="se-pb">best ${pbStore.toLocaleString()}</span></div>
    <div class="se-field"><canvas></canvas><div class="se-center"></div></div>
    <div class="se-foot"><div class="se-status">Tap the shield to begin, then speak while you play</div><button class="se-done" hidden>Done</button></div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('open'));
  const $ = <E extends HTMLElement>(q: string) => root.querySelector<E>(q)!;
  const canvas = $<HTMLCanvasElement>('canvas'), field = $('.se-field'), status = $('.se-status'), doneBtn = $<HTMLButtonElement>('.se-done');
  const scoreEl = $('.se-score'), comboEl = $('.se-combo'), center = $('.se-center');
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0, R = 0, FR = 0;
  const size = () => {
    const r = field.getBoundingClientRect(); W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * 0.2; FR = Math.hypot(W, H) / 2;
  };
  size();
  const orbR = () => Math.max(9, R * 0.17);

  return new Promise(resolve => {
    const stats: EclipseStats = { arrived: 0, absorbed: 0, wrong: 0, maxCombo: 0, gold: 0, purple: 0, score: 0 };
    let phi = -Math.PI / 2;               // gold half faces up at the start
    let combo = 0, orbs: Orb[] = [], phase: 'ready' | 'play' | 'judge' | 'end' = 'ready';
    let clock = 0, lastFrame = performance.now(), nextSpawn = 0, lastArrival = -1e9;
    let level = 0, speaking = false, retries = 0, raf = 0, t0 = 0;
    let bursts: { x: number; y: number; t: number; col: string; good: boolean }[] = [];

    // ---------- shield rotation: drag anywhere, relative to the shield centre ----------
    let starting = false;
    let dragAng: number | null = null, pid = -1;
    const angAt = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - H / 2, e.clientX - r.left - W / 2); };
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault(); pid = e.pointerId; canvas.setPointerCapture(pid); dragAng = angAt(e);
    });
    // begin on the tap's end, not its start: phones only switch sound on for a finished tap
    for (const e of ['touchend', 'click']) field.addEventListener(e, () => { if (phase === 'ready' && !starting) { primeEar(); void begin(); } });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== pid || dragAng === null || phase === 'judge') return;
      const a = angAt(e); let d = a - dragAng;
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      phi += d; dragAng = a;
    });
    const up = (e: PointerEvent) => { if (e.pointerId === pid) { dragAng = null; pid = -1; } };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

    // ---------- speaking ----------
    let stopEndpoint: (() => void) | null = null;
    doneBtn.addEventListener('click', () => stopEndpoint?.());

    // test harness only (?test): no mic or model; Done "hears" the first accepted answer
    const fake = (window as unknown as { eclipseFake?: string }).eclipseFake;
    const listen = async (): Promise<{ heard: Heard; reason: EndReason } | null> => {
      if (fake !== undefined) {
        doneBtn.hidden = false; status.innerHTML = 'Speak now · pause or say 「以上です」 to finish';
        const reason = await new Promise<EndReason>(r => { stopEndpoint = () => r('manual'); });
        stopEndpoint = null; doneBtn.hidden = true; phase = 'judge'; status.textContent = 'Listening…'; root.classList.add('judging');
        await wait(600);
        const text = fake || c.accepted[0].replace(/\{[^}]*\}/g, '');
        return { heard: { text, reading: text, seconds: 2, ms: 600 }, reason };
      }
      const rec = await startRecording(46);
      phase = 'play'; lastFrame = performance.now();
      const stream = micStream();
      const ep = stream ? watchEndpoint(stream, { noSpeechMs: 40000, maxMs: 45000, onDeaf: () => { status.innerHTML = `Speak now · tap Done when you finish${shown ? `<br>Say: ${model}` : ''}`; }, onLevel: (lv, sp) => { level = lv; speaking = sp; } }) : null;
      stopEndpoint = ep ? ep.stop : null;
      doneBtn.hidden = false;
      status.innerHTML = `Speak now · pause to finish${shown ? `<br>Say: ${model}` : ''}`;
      const reason: EndReason = ep ? await ep.done : await new Promise<EndReason>(r => { stopEndpoint = () => r('manual'); window.setTimeout(() => r('max'), 12000); });
      stopEndpoint = null; doneBtn.hidden = true; speaking = false;
      phase = 'judge';                                   // freeze the field while recognition runs
      status.textContent = 'Listening…';
      root.classList.add('judging');
      try { return { heard: await rec.stop(), reason }; } catch { return null; }
    };

    const grade = (h: Heard): SpeechGrade => {
      const plain = gradeHeard(h, c.accepted);
      const stripped = gradeHeard({ ...h, text: stripCloser(h.text), reading: stripCloserReading(h.reading) }, c.accepted);
      // the closer is not graded; a real 以上 inside the answer survives because the better reading wins
      if (stripped.ok) return stripped;
      if (plain.ok) return plain;
      if (stripped.uncertain !== plain.uncertain) return stripped.uncertain ? plain : stripped;
      return stripped.similarity >= plain.similarity ? stripped : plain;
    };

    const begin = async () => {
      if (starting) return; starting = true;
      center.textContent = '';
      // orbs only start once the mic is actually recording, so every second of play is also listening time
      if (fake === undefined) {
        status.textContent = loadPct < 1 ? `Loading speech recognition… ${Math.round(loadPct * 100)}%` : 'Opening the microphone…';
        const model = await speechLoad;
        if (!model) { finish('speech', null, ''); return; }
        status.textContent = 'Opening the microphone…';
        if (!await openMic()) { finish('mic', null, ''); return; }
      }
      t0 = performance.now();
      for (;;) {
        root.classList.remove('judging');
        if (fake !== undefined) { phase = 'play'; lastFrame = performance.now(); }
        const r = await listen();
        if (!r) { finish('speech', null, ''); return; }
        // whatever the loudness check thought, what was recorded is what counts (JP, 25 Dec: it never heard him)
        const g = grade(r.heard), heard = r.reason === 'no-speech' && g.uncertain ? '' : stripCloser(r.heard.text);      // a recognizer can make a word out of plain silence
        if (g.ok) {
          status.innerHTML = `<b class="good">Clear</b> · heard <span lang="ja">${esc(heard)}</span>`; await wait(1500);
          finish(null, shown ? 'partial' : 'correct', r.heard.text); return;      // said with the answer in view: worth some recovery, recorded as helped
        }
        const near = !g.uncertain && g.similarity >= 0.6; if (heard) shown = true;
        const why = heard && g.issue && !g.uncertain ? ` · ${ISSUE_TEXT[g.issue]}` : '';
        status.innerHTML = `${heard ? `${near ? '<b class="mid">Nearly</b> · ' : ''}I heard <span lang="ja">${esc(heard)}</span>${why}` : 'I didn’t catch any words.'}${shown ? `<br>One way to say it: ${model}` : ''}`;
        for (let a = ''; a !== 'again';) {
          a = await askNext(heard ? [['again', '🎙 Try again'], ['said', 'I said it right'], ['skip', 'Move on']] : [['again', '🎙 Try again'], ...(shown ? [] : [['show', 'Show me how to say it'] as [string, string]]), ['skip', 'Move on']]);
          if (a === 'show') { shown = true; status.innerHTML = `Say: ${model}`; }
          if (a === 'said') { trusted = true; finish(null, 'partial', r.heard.text); return; }
          if (a === 'skip') { if (heard && !g.uncertain) finish(null, near ? 'partial' : 'wrong', r.heard.text); else finish('unclear', null, r.heard.text); return; }
        }
        retries++;
      }
    };
    let shown = false, trusted = false; const model = `<span lang="ja">${ja(c.accepted[0])}</span>`;
    const askNext = (opts: [string, string][]) => new Promise<string>(res => {
      const row = document.createElement('div'); row.className = 'se-next'; row.innerHTML = opts.map(([a, t]) => `<button class="mg-panel" data-a="${a}">${t}</button>`).join('');
      status.after(row); row.querySelectorAll<HTMLElement>('button').forEach(b => b.addEventListener('click', () => { if (b.dataset.a === 'again') primeEar(); row.remove(); res(b.dataset.a!); }));
    });

    const finish = (technical: EclipseResult['technical'], lang: SpokenGrade | null, heard: string) => {
      if (phase === 'end') return;
      phase = 'end'; cancelAnimationFrame(raf);
      closeMic();                                          // iPhone: an open mic keeps game audio in call mode
      window.removeEventListener('resize', size);
      const physical = physicalGrade(stats);
      if (stats.arrived >= 3) saveSkill(skill + (physical - 0.7) * 0.15);
      const best = stats.score > pbStore;
      if (best) { try { localStorage.setItem(pbKey(T.tier), String(stats.score)); } catch { /* private */ } }
      root.classList.remove('open');
      window.setTimeout(() => root.remove(), 200);
      resolve({ technical, grade: lang, heard, retries, stats, physical, ms: performance.now() - t0, best, assisted: shown, trusted });
    };

    // ---------- orbs ----------
    const spawn = () => {
      const travel = (1 - (R + orbR()) / FR) / T.speed * 1000;
      if (clock + travel - lastArrival < 420) { nextSpawn = clock + 120; return; }   // never two impacts at once
      const pol: Polarity = Math.random() < 0.5 ? 'gold' : 'purple';
      orbs.push({ pol, theta: Math.random() * Math.PI * 2 - Math.PI, born: clock, travel });
      lastArrival = clock + travel;
      nextSpawn = clock + T.gapMs * (0.8 + Math.random() * 0.5);
    };
    const pos = (o: Orb) => {
      const k = Math.min(1, (clock - o.born) / o.travel), d = FR - (FR - R - orbR()) * k;
      return { x: W / 2 + Math.cos(o.theta) * d, y: H / 2 + Math.sin(o.theta) * d, k };
    };

    const frame = (now: number) => {
      const dt = Math.min(50, now - lastFrame); lastFrame = now;
      if (phase === 'play') {
        clock += dt;
        if (clock >= nextSpawn) spawn();
        for (const o of orbs) {
          if (o.done) continue;
          if (clock - o.born >= o.travel) {
            stats.arrived++;
            const p = pos(o);
            if (absorbs(o.pol, o.theta, phi)) {
              combo++; stats.absorbed++; stats[o.pol]++; stats.maxCombo = Math.max(stats.maxCombo, combo);
              stats.score += Math.round(100 * comboMult(combo)); o.done = 'absorbed';
              bursts.push({ x: p.x, y: p.y, t: now, col: o.pol === 'gold' ? '#ffd76a' : '#b98cff', good: true });
            } else {
              combo = 0; stats.wrong++; o.done = 'wrong';
              bursts.push({ x: p.x, y: p.y, t: now, col: '#ff6a55', good: false });
            }
            o.at = now;
            scoreEl.textContent = stats.score.toLocaleString();
            comboEl.textContent = combo >= 2 ? `×${combo} combo${comboMult(combo) > 1 ? ` · ×${comboMult(combo)}` : ''}` : '';
          }
        }
        orbs = orbs.filter(o => !o.done || now - (o.at ?? now) < 10);
      }
      draw(now);
      raf = requestAnimationFrame(frame);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2;
      // mic level ring (visual feedback: the open mic mutes game audio on iPhone)
      if (phase === 'play' || phase === 'judge') {
        const lv = Math.min(1, level * 12);
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.25 + lv * 0.35), 0, 7);
        ctx.strokeStyle = speaking ? 'rgba(140,230,255,.55)' : 'rgba(255,255,255,.12)'; ctx.lineWidth = 2 + lv * 4; ctx.stroke();
      }
      // shield: two halves
      const half = (from: number, col: string, glyph: string) => {
        ctx.save();
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, from, from + Math.PI); ctx.closePath();
        const g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R); g.addColorStop(0, col + '55'); g.addColorStop(1, col + 'dd');
        ctx.fillStyle = g; ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke();
        const mid = from + Math.PI / 2;
        ctx.shadowBlur = 0; ctx.fillStyle = '#1a1020'; ctx.font = `700 ${R * 0.42}px "Hiragino Mincho ProN", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(glyph, cx + Math.cos(mid) * R * 0.55, cy + Math.sin(mid) * R * 0.55);
        ctx.restore();
      };
      half(phi - Math.PI / 2, '#f2c14e', '陽');
      half(phi + Math.PI / 2, '#9a6bff', '陰');
      // orbs: colour and symbol
      for (const o of orbs) {
        if (o.done) continue;
        const p = pos(o), r = orbR(), col = o.pol === 'gold' ? '#ffd76a' : '#b98cff';
        ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = '#1a1020'; ctx.font = `700 ${r * 1.1}px "Hiragino Mincho ProN", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(o.pol === 'gold' ? '陽' : '陰', p.x, p.y + 1); ctx.restore();
      }
      bursts = bursts.filter(b => now - b.t < 380);
      for (const b of bursts) {
        const k = (now - b.t) / 380;
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = b.col; ctx.lineWidth = b.good ? 4 : 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, orbR() * (1 + k * (b.good ? 2.2 : 1.2)), 0, 7); ctx.stroke();
        if (!b.good) { ctx.beginPath(); ctx.moveTo(b.x - 8, b.y - 8); ctx.lineTo(b.x + 8, b.y + 8); ctx.moveTo(b.x + 8, b.y - 8); ctx.lineTo(b.x - 8, b.y + 8); ctx.stroke(); }
        ctx.restore();
      }
      if (phase === 'judge') { ctx.fillStyle = 'rgba(6,4,10,.35)'; ctx.fillRect(0, 0, W, H); }
    };

    // the speech model loads in the background while the player reads the prompt
    let loadPct = 0;
    const speechLoad = fake !== undefined ? Promise.resolve(true) : loadSpeech(f => {
      loadPct = f;
      if (starting && phase === 'ready') status.textContent = `Loading speech recognition… ${Math.round(f * 100)}%`;
    }).then(() => { loadPct = 1; return true; }, () => false);
    window.addEventListener('resize', size);
    raf = requestAnimationFrame(frame);
  });
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/* Art (placeholder now; one consolidated request later): dual-polarity shield (gold 陽 / purple 陰 halves,
   rotatable around its centre, seam marking), gold and purple orbs with symbols, absorption burst per
   colour, wrong-polarity crack, combo counter frame, recovery (gold) and cleansing (purple) effects on
   the protagonist, mic-level ring. */
