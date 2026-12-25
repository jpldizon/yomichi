// Japanese speech recognition with ReazonSpeech k2 v2 (Apache-2.0, Reazon Human Interaction Lab): a 159M-parameter
// Zipformer transducer trained only on Japanese, run by ONNX Runtime. In our test on the game's own lines it got 50%
// of sentences exactly right in a noisy room, where Whisper base got 8%. This file is the maths around the three
// networks: sound to mel features (the same recipe as Kaldi's, which the model was trained on) and greedy decoding.

import type { InferenceSession, Tensor } from 'onnxruntime-web';

const SR = 16000, WIN = 400, HOP = 160, FFT = 512, MELS = 80;
const melOf = (f: number) => 1127 * Math.log(1 + f / 700);
const WINDOW = Float32Array.from({ length: WIN }, (_, i) => Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)), 0.85));
const BANK = (() => {
  const lo = melOf(20), hi = melOf(SR / 2 - 400), step = (hi - lo) / (MELS + 1);
  return Array.from({ length: MELS }, (_, m) => {
    const a = lo + m * step, b = a + step, c = b + step, w: number[] = []; let first = -1;
    for (let i = 0; i < FFT / 2; i++) { const x = melOf((SR / FFT) * i); if (x > a && x < c) { if (first < 0) first = i; w.push(x <= b ? (x - a) / step : (c - x) / step); } }
    return { first, w: Float32Array.from(w) };
  });
})();
const COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT)), SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / FFT));
function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < FFT; i++) { let bit = FFT >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; const u = im[i]; im[i] = im[j]; im[j] = u; } }
  for (let len = 2; len <= FFT; len <<= 1) for (let i = 0, h = len >> 1, s = FFT / len; i < FFT; i += len) for (let k = 0; k < h; k++) {
    const c = COS[k * s], d = SIN[k * s], p = i + k, q = p + h, x = re[q] * c - im[q] * d, y = re[q] * d + im[q] * c;
    re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
  }
}
/** 16 kHz sound to log-mel features, one row of 80 per 10 ms. */
export function fbank(pcm: Float32Array): { data: Float32Array; frames: number } {
  const n = pcm.length, frames = Math.floor((n + HOP / 2) / HOP), data = new Float32Array(frames * MELS), re = new Float64Array(FFT), im = new Float64Array(FFT);
  const at = (i: number) => { while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - 1 - i; return pcm[i]; };        // mirrored past the ends
  for (let f = 0; f < frames; f++) {
    const s = f * HOP + HOP / 2 - WIN / 2; let mean = 0; re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) mean += re[i] = at(s + i);
    mean /= WIN; for (let i = 0; i < WIN; i++) re[i] -= mean;
    for (let i = WIN - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1];
    re[0] -= 0.97 * re[0]; for (let i = 0; i < WIN; i++) re[i] *= WINDOW[i];
    fft(re, im);
    for (let m = 0; m < MELS; m++) { const b = BANK[m]; let e = 0; for (let k = 0; k < b.w.length; k++) { const i = b.first + k; e += b.w[k] * (re[i] * re[i] + im[i] * im[i]); } data[f * MELS + m] = Math.log(Math.max(e, 1.1920929e-7)); }
  }
  return { data, frames };
}

type Ort = { Tensor: typeof Tensor };
export interface Nets { encoder: InferenceSession; decoder: InferenceSession; joiner: InferenceSession; tokens: string[] }
export const parseTokens = (txt: string): string[] => { const t: string[] = []; for (const l of txt.split('\n')) { const i = l.lastIndexOf('\t') < 0 ? l.lastIndexOf(' ') : l.lastIndexOf('\t'); if (i > 0) t[Number(l.slice(i + 1))] = l.slice(0, i); } return t; };

export async function recognize(ort: Ort, n: Nets, pcm: Float32Array): Promise<string> {
  // half a second of quiet either side: the model misses sounds that start or stop right at the edge
  const x = new Float32Array(pcm.length + SR); x.set(pcm, SR / 2);
  let peak = 0; for (const v of pcm) peak = Math.max(peak, Math.abs(v)); if (peak > 0 && peak < 0.35) { const k = Math.min(8, 0.5 / peak); for (let i = 0; i < x.length; i++) x[i] *= k; }     // quiet speakers
  const { data, frames } = fbank(x), T = ort.Tensor;
  const enc = await n.encoder.run({ x: new T('float32', data, [1, frames, MELS]), x_lens: new T('int64', BigInt64Array.from([BigInt(frames)]), [1]) });
  const out = enc.encoder_out.data as Float32Array, len = Number((enc.encoder_out_lens.data as BigInt64Array)[0]), D = enc.encoder_out.dims[2];
  const ctx = [-1n, 0n]; let text = '';
  const predict = async () => (await n.decoder.run({ y: new T('int64', BigInt64Array.from(ctx.slice(-2)), [1, 2]) })).decoder_out;
  let dec = await predict();
  for (let t = 0; t < len; t++) {
    const logit = (await n.joiner.run({ encoder_out: new T('float32', out.slice(t * D, (t + 1) * D), [1, D]), decoder_out: dec })).logit.data as Float32Array;
    let best = 0; for (let i = 1; i < logit.length; i++) if (logit[i] > logit[best]) best = i;
    if (best === 0) continue;
    const s = n.tokens[best] ?? ''; if (/^<.*>$/.test(s)) continue;
    text += s; ctx.push(BigInt(best)); dec = await predict();
  }
  return text.replace(/▁/g, ' ').trim();
}
