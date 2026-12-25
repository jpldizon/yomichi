// Hands-free end of a spoken answer: a cheap loudness check on the live mic (no transcription), so the
// answer ends after the player stops talking. Saying 「以上です」 simply ends the answer and the silence after
// it closes the recording; the closer is stripped before grading (see stripCloser).
// Thresholds are first proposals for phone testing (spec appendix: natural hesitation must not submit early).

export interface EndpointOptions {
  silenceMs?: number;      // silence after speech that ends the answer
  noSpeechMs?: number;     // nothing said at all: give up (a retry, never a Japanese mistake)
  maxMs?: number;          // hard cap
  onDeaf?: () => void;
  onLevel?: (level: number, speaking: boolean) => void;   // visual feedback (the mic mutes game audio on iPhone)
}
export type EndReason = 'silence' | 'no-speech' | 'max' | 'manual';
export interface Endpoint { done: Promise<EndReason>; stop: () => void; heardMs: () => number }

/**
 * Is someone talking? Loudness against the room's own level: the quietest moment of the last few seconds. Speech always
 * has gaps, so the room level stays right with a quiet voice, a fan running, or a noise that starts halfway.
 */
export class Ear {
  private recent: { t: number; v: number }[] = []; private smooth = 0; heardMs = 0; lastVoice = 0; started = false; alive = false; speaking = false;
  push(rms: number, now: number, stepMs = 50): boolean {
    if (rms > 1e-6) this.alive = true;
    this.smooth = this.recent.length ? this.smooth * 0.5 + rms * 0.5 : rms;
    this.recent.push({ t: now, v: this.smooth }); while (now - this.recent[0].t > 3000) this.recent.shift();
    const floor = Math.min(...this.recent.map(r => r.v));
    this.speaking = now - this.recent[0].t > 150 && rms > Math.max(0.004, floor * 2.2);
    if (this.speaking) { this.heardMs += stepMs; this.lastVoice = now; if (this.heardMs >= 250) this.started = true; }
    return this.speaking;
  }
}

// Phones only let sound start from a real tap, and a meter that never started reads pure silence. So the meter is switched
// on inside the tap that begins speaking (primeEar) and kept for next time.
let meter: AudioContext | null = null;
export function primeEar() {
  try { const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!meter || meter.state === 'closed') meter = new AC(); if (meter.state !== 'running') void meter.resume(); } catch { meter = null; }
}

/** The mic is off: put the meter to sleep too, or an iPhone thinks the page is still listening. The next tap to speak wakes it. */
export function restMeter() { if (meter && meter.state === 'running') void meter.suspend().catch(() => undefined); }

/** `onDeaf`: the meter isn't getting any sound, so it can't tell when the answer ends: offer a Done button. */
export function watchEndpoint(stream: MediaStream, o: EndpointOptions = {}): Endpoint {
  const silenceMs = o.silenceMs ?? 1600, noSpeechMs = o.noSpeechMs ?? 7000, maxMs = o.maxMs ?? 14000;
  let resolve!: (r: EndReason) => void; const done = new Promise<EndReason>(r => { resolve = r; }), ear = new Ear();
  let timer = 0, finished = false, src: MediaStreamAudioSourceNode | null = null, deaf = false;
  const finish = (r: EndReason) => { if (finished) return; finished = true; clearInterval(timer); try { src?.disconnect(); } catch { /* gone */ } resolve(r); };
  const t0 = performance.now(); let an: AnalyserNode | null = null;
  try { primeEar(); src = meter!.createMediaStreamSource(stream); an = meter!.createAnalyser(); an.fftSize = 1024; src.connect(an); } catch { an = null; }
  const buf = new Float32Array(1024);
  timer = window.setInterval(() => {
    const now = performance.now(), el = now - t0; let rms = 0;
    if (an) { an.getFloatTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]; rms = Math.sqrt(sum / buf.length); }
    ear.push(rms, now); o.onLevel?.(rms, ear.speaking);
    if (!ear.alive) { if (el > 1500 && !deaf) { deaf = true; o.onDeaf?.(); if (meter && meter.state !== 'running') void meter.resume().catch(() => undefined); } if (el >= maxMs) finish('max'); return; }
    if (ear.started && now - ear.lastVoice >= silenceMs) finish('silence');
    else if (!ear.started && el >= noSpeechMs) finish('no-speech');
    else if (el >= maxMs) finish('max');
  }, 50);
  return { done, stop: () => finish('manual'), heardMs: () => ear.heardMs };
}

/** Cut the wait before and after the words, and bring a quiet voice up, before it goes to the recognizer. */
export function tidySpeech(pcm: Float32Array, rate = 16000): Float32Array {
  const n = Math.round(rate * 0.03), f = Math.floor(pcm.length / n); if (f < 12) return pcm;
  const e = new Float32Array(f); for (let i = 0; i < f; i++) { let s = 0; for (let k = i * n; k < (i + 1) * n; k++) s += pcm[k] * pcm[k]; e[i] = Math.sqrt(s / n); }
  const sorted = Float32Array.from(e).sort(), floor = sorted[Math.floor(f * 0.1)], loud = sorted[Math.floor(f * 0.98)], cut = Math.max(floor * 2, floor + (loud - floor) * 0.12);
  let a = 0, b = f - 1; if (loud > floor * 2.5) { while (a < b && !(e[a] > cut && e[a + 1] > cut)) a++; while (b > a && !(e[b] > cut && e[b - 1] > cut)) b--; }
  const pad = Math.round(rate * 0.4), out = pcm.slice(Math.max(0, a * n - pad), Math.min(pcm.length, (b + 1) * n + pad)); if (out.length < rate * 0.4) return pcm;
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); const g = peak > 0 ? Math.min(20, 0.6 / peak) : 1; if (g > 1) for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

/** Remove a trailing spoken closer (以上 / 以上です) from a transcript. Mid-answer 以上 is untouched. */
export function stripCloser(text: string): string {
  return text.replace(/[、。,.\s]*以上(?:です|でございます)?[。．.!！\s]*$/u, '').trim();
}

/** The same for a kana reading (いじょう / いじょうです). */
export function stripCloserReading(r: string): string {
  return r.replace(/[、。\s]*いじょう(?:です|でございます)?[。\s]*$/u, '').trim();
}
