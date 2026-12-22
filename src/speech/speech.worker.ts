// Runs speech recognition off the main thread so the game never freezes while the engine loads or listens.
// Whisper (Transformers.js) loads here from the CDN, then works offline. No dictionary: iPhones kill workers that
// use too much memory, so transcript readings come from the curriculum on the main thread instead.

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0';
const MODEL = 'onnx-community/whisper-base';

type Asr = (pcm: Float32Array, o: object) => Promise<{ text?: string }>;
let asr: Asr | null = null, loading = false;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'load') {
    if (asr) return post({ type: 'ready' });
    if (loading) return;
    loading = true;
    try {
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
