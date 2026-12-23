// Hands-free end of a spoken answer: a cheap loudness check on the live mic (no transcription), so the
// answer ends after the player stops talking. Saying 「以上です」 simply ends the answer and the silence after
// it closes the recording; the closer is stripped before grading (see stripCloser).
// Thresholds are first proposals for phone testing (spec appendix: natural hesitation must not submit early).

export interface EndpointOptions {
  silenceMs?: number;      // silence after speech that ends the answer
  noSpeechMs?: number;     // nothing said at all: give up (a retry, never a Japanese mistake)
  maxMs?: number;          // hard cap
  onLevel?: (level: number, speaking: boolean) => void;   // visual feedback (the mic mutes game audio on iPhone)
}
export type EndReason = 'silence' | 'no-speech' | 'max' | 'manual';
export interface Endpoint { done: Promise<EndReason>; stop: () => void; heardMs: () => number }

export function watchEndpoint(stream: MediaStream, o: EndpointOptions = {}): Endpoint {
  const silenceMs = o.silenceMs ?? 1600, noSpeechMs = o.noSpeechMs ?? 7000, maxMs = o.maxMs ?? 14000;
  let resolve!: (r: EndReason) => void;
  const done = new Promise<EndReason>(r => { resolve = r; });
  let ctx: AudioContext | null = null, timer = 0, finished = false, heard = 0;
  const finish = (r: EndReason) => {
    if (finished) return; finished = true;
    clearInterval(timer);
    try { void ctx?.close(); } catch { /* closed */ }
    resolve(r);
  };
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
    an.fftSize = 1024; src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    let floor = 0.01, calib = 0, lastVoice = 0, started = false;
    timer = window.setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length), now = performance.now(), el = now - t0;
      if (el < 300) { floor = calib++ ? (floor * 0.7 + rms * 0.3) : rms; o.onLevel?.(rms, false); return; }   // room noise first
      const speaking = rms > Math.max(0.018, floor * 3.2);
      if (speaking) { heard += 50; lastVoice = now; if (heard >= 250) started = true; }
      else floor = floor * 0.98 + rms * 0.02;       // follow slow changes in room noise
      o.onLevel?.(rms, speaking);
      if (started && now - lastVoice >= silenceMs) finish('silence');
      else if (!started && el >= noSpeechMs) finish('no-speech');
      else if (el >= maxMs) finish('max');
    }, 50);
  } catch { /* no analyser: the cap and the manual button still end it */ timer = window.setTimeout(() => finish('max'), maxMs) as unknown as number; }
  return { done, stop: () => finish('manual'), heardMs: () => heard };
}

/** Remove a trailing spoken closer (以上 / 以上です) from a transcript. Mid-answer 以上 is untouched. */
export function stripCloser(text: string): string {
  return text.replace(/[、。,.\s]*以上(?:です|でございます)?[。．.!！\s]*$/u, '').trim();
}

/** The same for a kana reading (いじょう / いじょうです). */
export function stripCloserReading(r: string): string {
  return r.replace(/[、。\s]*いじょう(?:です|でございます)?[。\s]*$/u, '').trim();
}
