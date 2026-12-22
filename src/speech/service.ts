// Reusable offline speech service: microphone → 16 kHz audio → Whisper base (on the phone, no server)
// → transcript + kana reading → grade against the expected answers. Any challenge, conversation or
// practical situation can call listenAndGrade(); the Speaking combat minigame is not designed yet.
// First use downloads the engine (~80 MB) and dictionary (~17 MB); after that everything works offline.

import { gradeSpeech, type SpeechGrade } from './grade';
import { toKanaReading } from './reading';

// recognition runs in a worker so the game stays responsive while the engine loads (~80 MB) or listens
let worker: Worker | null = null, ready = false, loading: Promise<void> | null = null, nextId = 1;
const pending = new Map<number, (r: { text?: string; reading?: string | null; ms?: number; error?: string }) => void>();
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
  return worker;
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
    pending.set(id, r => r.error ? reject(new Error(r.error)) : resolve({ text: r.text ?? '', reading: r.reading ?? toKanaReading(r.text ?? ''), ms: r.ms ?? 0 }));
    getWorker().postMessage({ type: 'transcribe', id, pcm }, [pcm.buffer]);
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

export async function startRecording(maxSeconds = 8): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const rec = new MediaRecorder(stream), chunks: Blob[] = [];
  rec.ondataavailable = e => chunks.push(e.data);
  const done = new Promise<Blob>(res => { rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(new Blob(chunks, { type: rec.mimeType })); }; });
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
