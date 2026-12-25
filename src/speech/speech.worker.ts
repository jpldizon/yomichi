// Runs speech recognition off the main thread so the game never freezes while the engine loads or listens.
// Main engine: ReazonSpeech (Japanese only, reazon.ts), served with the game and kept in its own cache. If a phone can't
// run it, service.ts asks for the smaller Whisper base (Transformers.js from the CDN) instead. No dictionary: iPhones kill workers that
// use too much memory, so transcript readings come from the curriculum on the main thread instead.

import * as ort from 'onnxruntime-web/wasm';
import FILES from './reazonFiles.json';
import { parseTokens, recognize, type Nets } from './reazon';

const CACHE = 'speech-reazon-1';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0';
const MODEL = 'onnx-community/whisper-base';

type Asr = (pcm: Float32Array, o: object) => Promise<{ text?: string }>;
let asr: Asr | null = null, loading = false;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

/** Fetch one file's parts (kept for offline use) and unpack them into a single buffer. */
async function file(base: string, name: keyof typeof FILES, got: (n: number) => void): Promise<Uint8Array> {
  const f = FILES[name], out = new Uint8Array(f.size); let at = 0;
  const cache = await caches.open(CACHE).catch(() => null);
  for (const [part, size] of f.parts as [string, number][]) {
    const url = `${base}speech/${part}`; let res = await cache?.match(url);
    if (!res) {
      const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`Couldn't download the speech engine (${r.status})`);
      const chunks: Uint8Array<ArrayBuffer>[] = [], rd = r.body.getReader(); let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got(value.length); }
      if (n !== size) throw new Error('The speech download was cut short');
      res = new Response(new Blob(chunks)); try { await cache?.put(url, res.clone()); } catch { /* storage full: still works this time */ }
    } else got(size);
    const rd = res.body!.pipeThrough(new DecompressionStream('gzip')).getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, at); at += value.length; }
  }
  if (at !== f.size) throw new Error('The speech files are damaged'); return out;
}
async function loadReazon(base: string): Promise<Asr> {
  const total = Object.values(FILES).reduce((a, f) => a + f.parts.reduce((b, p) => b + Number(p[1]), 0), 0); let have = 0;
  const got = (n: number) => { have += n; post({ type: 'progress', f: have / total }); };
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await file(base, 'runtime', got) as Uint8Array<ArrayBuffer>;
  const net = async (n: 'encoder' | 'decoder' | 'joiner') => ort.InferenceSession.create(await file(base, n, got), { executionProviders: ['wasm'], enableCpuMemArena: n !== 'encoder' });
  const tokens = parseTokens(new TextDecoder().decode(await file(base, 'tokens', got)));
  const nets: Nets = { encoder: await net('encoder'), decoder: await net('decoder'), joiner: await net('joiner'), tokens };
  return async pcm => ({ text: await recognize(ort, nets, pcm) });
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'load') {
    if (asr) return post({ type: 'ready' });
    if (loading) return;
    loading = true;
    try {
      if (m.engine === 'reazon') {
        asr = await loadReazon(m.base);
        await asr(new Float32Array(8000), {});           // warm-up
        post({ type: 'ready' }); void caches.delete('transformers-cache').catch(() => undefined);      // the old engine's 80 MB
        return;
      }
      const lib = await import(/* @vite-ignore */ LIB);
      lib.env.allowLocalModels = false;
      const files: Record<string, [number, number]> = {};
      asr = await lib.pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm',
        progress_callback: (p: { status: string; file: string; loaded: number; total: number }) => {
          if (p.status !== 'progress' || !p.total) return;
          files[p.file] = [p.loaded, p.total];
          const v = Object.values(files);
          post({ type: 'progress', f: v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0) });
        } }) as Asr;
      // warm-up on half a second of silence, so the first real answer isn't slowed by compiling
      try { await asr(new Float32Array(8000), { language: 'japanese', task: 'transcribe' }); } catch { /* fine */ }
      post({ type: 'ready' });
    } catch (err) {
      loading = false;
      post({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
  } else if (m.type === 'transcribe') {
    try {
      const t0 = performance.now();
      const out = await asr!(m.pcm, { language: 'japanese', task: 'transcribe' });
      const text = (out.text ?? '').trim();
      post({ type: 'result', id: m.id, text, ms: performance.now() - t0 });
    } catch (err) {
      post({ type: 'result', id: m.id, error: String((err as Error)?.message ?? err) });
    }
  }
};
