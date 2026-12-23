// Reusable offline speech service: microphone → 16 kHz audio → Whisper base (on the phone, no server)
// → transcript + kana reading → grade against the expected answers. Any challenge, conversation or
// practical situation can call listenAndGrade(); the Speaking combat minigame is not designed yet.
// First use downloads the engine (~80 MB) and dictionary (~17 MB); after that everything works offline.

import { gradeSpeech, type SpeechGrade } from './grade';
import { toKanaReading } from './reading';

// recognition runs in a worker so the game stays responsive while the engine loads (~80 MB) or listens
let worker: Worker | null = null, ready = false, loading: Promise<void> | null = null, nextId = 1;
const pending = new Map<number, (r: { text?: string; ms?: number; error?: string }) => void>();
const progressFns = new Set<(f: number) => void>();

export type SpeechState = 'idle' | 'loading' | 'ready' | 'failed';
let state: SpeechState = 'idle', lastError = '', lastProgress = 0;
export const speechState = () => state;
export const speechError = () => lastError;
export const speechProgress = () => lastProgress;
export const speechSupported = () => typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined' && typeof Worker !== 'undefined';

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'progress') { lastProgress = m.f; progressFns.forEach(f => f(m.f)); }
    else if (m.type === 'result') { pending.get(m.id)?.(m); pending.delete(m.id); }
  };
  worker.onerror = () => resetWorker('The speech engine stopped. It will restart; try again.');
  return worker;
}

/** If the worker dies or hangs (iOS can kill it), fail anything waiting and start fresh next time. */
function resetWorker(reason: string) {
  for (const done of pending.values()) done({ error: reason });
  pending.clear();
  worker?.terminate(); worker = null; ready = false; loading = null; state = 'idle';
  void loadSpeech().catch(() => undefined);     // reload in the background (from cache: a few seconds)
}

/** Start (or join) loading the recognizer in the background. Never blocks the game. */
export function loadSpeech(onProgress?: (f: number) => void): Promise<void> {
  if (onProgress) progressFns.add(onProgress);
  if (ready) return Promise.resolve();
  return loading ??= new Promise<void>((resolve, reject) => {
    state = 'loading';
    const w = getWorker();
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'ready') { ready = true; state = 'ready'; w.removeEventListener('message', onMsg); resolve(); }
      if (e.data.type === 'error') { state = 'failed'; lastError = e.data.message; loading = null; w.removeEventListener('message', onMsg); reject(new Error(e.data.message)); }
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ type: 'load' });
  });
}

function transcribe(pcm: Float32Array): Promise<{ text: string; reading: string; ms: number }> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    // the speech test took ~1.7 s per phrase; anything near 20 s means the engine is stuck
    const timer = window.setTimeout(() => resetWorker('Recognition took too long. Try again.'), 20000);
    pending.set(id, r => { window.clearTimeout(timer); if (r.error) reject(new Error(r.error)); else resolve({ text: r.text ?? '', reading: toKanaReading(r.text ?? ''), ms: r.ms ?? 0 }); });
    const copy = new Float32Array(pcm);           // audio buffers can't always be transferred on iOS
    getWorker().postMessage({ type: 'transcribe', id, pcm: copy }, [copy.buffer]);
  });
}

async function toPcm16k(blob: Blob): Promise<Float32Array> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx(); const audio = await ctx.decodeAudioData(await blob.arrayBuffer()); void ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * 16000)), 16000);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

/** A recording in progress; call stop() (e.g. on the second tap) to get the transcript. */
export interface Recording { stop(): Promise<Heard> }
export interface Heard { text: string; reading: string; seconds: number; ms: number }

// The mic opens when a fight starts (permission is asked then, never mid-challenge) and closes when it ends.
let held: MediaStream | null = null;
// raw mic, like the speech test: noise suppression and echo cancellation distort speech for Whisper
const getMic = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
let micGen = 0;   // a close that happens while the mic is still opening wins
export async function openMic(): Promise<boolean> {
  if (held?.active) return true;
  const gen = ++micGen;
  try {
    const s = await getMic();
    if (gen !== micGen) { s.getTracks().forEach(t => t.stop()); return false; }
    held = s; return true;
  } catch { held = null; return false; }
}
/** The open mic stream (for the hands-free end-of-answer check), if any. */
export const micStream = (): MediaStream | null => held?.active ? held : null;
export function closeMic() { micGen++; held?.getTracks().forEach(t => t.stop()); held = null; }

export async function startRecording(maxSeconds = 8): Promise<Recording> {
  const own = !held?.active;
  const stream = own ? await getMic() : held!;
  const rec = new MediaRecorder(stream), chunks: Blob[] = [];
  rec.ondataavailable = e => chunks.push(e.data);
  const done = new Promise<Blob>(res => { rec.onstop = () => { if (own) stream.getTracks().forEach(t => t.stop()); res(new Blob(chunks, { type: rec.mimeType })); }; });
  // short pause after starting so the first syllable isn't clipped (the spike lost one that way)
  rec.start();
  const cap = window.setTimeout(() => rec.state === 'recording' && rec.stop(), maxSeconds * 1000);
  return {
    async stop() {
      await new Promise(r => window.setTimeout(r, 250));      // keep the tail of the last word
      window.clearTimeout(cap); if (rec.state === 'recording') rec.stop();
      const pcm = await toPcm16k(await done);
      const seconds = pcm.length / 16000;
      await loadSpeech();
      const r = await transcribe(pcm);
      return { text: r.text, reading: r.reading, seconds, ms: r.ms };
    },
  };
}

/** Grade what was heard. Too-short audio or a transcript unlike every option counts as uncertain (retry). */
export function gradeHeard(h: Heard, accepted: string[], wrong: string[] = []): SpeechGrade {
  if (h.seconds < 0.4) return { ok: false, uncertain: true, similarity: 0, nearestWrong: 0 };
  return gradeSpeech([h.text, h.reading], accepted, wrong);
}
