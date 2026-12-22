// Reusable offline speech service: microphone → 16 kHz audio → Whisper base (on the phone, no server)
// → transcript + kana reading → grade against the expected answers. Any challenge, conversation or
// practical situation can call listenAndGrade(); the Speaking combat minigame is not designed yet.
// First use downloads the engine (~80 MB) and dictionary (~17 MB); after that everything works offline.

import { gradeSpeech, type SpeechGrade } from './grade';
import { loadReadingDictionary, toKanaReading } from './reading';

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0';
const MODEL = 'onnx-community/whisper-base';

type Asr = (pcm: Float32Array, o: object) => Promise<{ text?: string }>;
let asr: Asr | null = null, loading: Promise<void> | null = null;

export type SpeechState = 'idle' | 'loading' | 'ready' | 'failed';
let state: SpeechState = 'idle', lastError = '';
export const speechState = () => state;
export const speechError = () => lastError;
export const speechSupported = () => typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';

/** Load the recognizer and reading dictionary. onProgress gets 0–1 while downloading. */
export function loadSpeech(onProgress?: (f: number) => void): Promise<void> {
  if (asr) return Promise.resolve();
  return loading ??= (async () => {
    state = 'loading';
    try {
      const lib = await import(/* @vite-ignore */ LIB);
      lib.env.allowLocalModels = false;
      const files: Record<string, [number, number]> = {};
      const [pipe] = await Promise.all([
        lib.pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm',
          progress_callback: (p: { status: string; file: string; loaded: number; total: number }) => {
            if (p.status !== 'progress' || !p.total) return;
            files[p.file] = [p.loaded, p.total];
            const v = Object.values(files); onProgress?.(v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0));
          } }),
        loadReadingDictionary().catch(() => undefined), // optional: curriculum readings are the fallback
      ]);
      asr = pipe as Asr; state = 'ready';
    } catch (e) {
      state = 'failed'; lastError = String((e as Error)?.message ?? e); loading = null; throw e;
    }
  })();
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
      if (!asr) await loadSpeech();
      const t0 = performance.now();
      const out = await asr!(pcm, { language: 'japanese', task: 'transcribe' });
      const text = (out.text ?? '').trim();
      return { text, reading: toKanaReading(text), seconds: pcm.length / 16000, ms: performance.now() - t0 };
    },
  };
}

/** Grade what was heard. Too-short audio or a transcript unlike every option counts as uncertain (retry). */
export function gradeHeard(h: Heard, accepted: string[], wrong: string[] = []): SpeechGrade {
  if (h.seconds < 0.4) return { ok: false, uncertain: true, similarity: 0, nearestWrong: 0 };
  return gradeSpeech([h.text, h.reading], accepted, wrong);
}
