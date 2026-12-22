// Runs speech recognition off the main thread so the game never freezes while the engine loads or listens.
// Whisper (Transformers.js) and the kuromoji reading dictionary both load here from the CDN, then work offline.

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0';
const MODEL = 'onnx-community/whisper-base';
const KUROMOJI = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/build/kuromoji.js';
const DICT = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/';

type Asr = (pcm: Float32Array, o: object) => Promise<{ text?: string }>;
interface Tok { tokenize(s: string): { surface_form: string; reading?: string }[] }
let asr: Asr | null = null, tok: Tok | null = null, loading = false;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
const toHira = (s: string) => s.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

async function loadDictionary() {
  try {
    const src = await (await fetch(KUROMOJI)).text();
    (0, eval)(src);                                   // UMD build: defines self.kuromoji
    const k = (self as unknown as { kuromoji: { builder(o: { dicPath: string }): { build(cb: (e: unknown, t: Tok) => void): void } } }).kuromoji;
    k.builder({ dicPath: DICT }).build((e, t) => { if (!e) tok = t; });
  } catch { /* optional: the main thread falls back to curriculum readings */ }
}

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
      post({ type: 'ready' });
      void loadDictionary();
    } catch (err) {
      loading = false;
      post({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
  } else if (m.type === 'transcribe') {
    try {
      const t0 = performance.now();
      const out = await asr!(m.pcm, { language: 'japanese', task: 'transcribe' });
      const text = (out.text ?? '').trim();
      const reading = tok ? toHira(tok.tokenize(text).map(t => t.reading && t.reading !== '*' ? t.reading : t.surface_form).join('')) : null;
      post({ type: 'result', id: m.id, text, reading, ms: performance.now() - t0 });
    } catch (err) {
      post({ type: 'result', id: m.id, error: String((err as Error)?.message ?? err) });
    }
  }
};
