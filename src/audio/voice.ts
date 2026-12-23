// Spoken Japanese for listening and NPC lines. Uses recorded or pre-generated clips when the audio
// manifest has one (several speakers per line), otherwise falls back to the phone's built-in voice.
// Clips are fetched on first play and kept by the service worker for offline use.

import { speak as phoneVoice } from '../ui/ui';
import { toWritten, toReading } from '../language/furigana';

declare const __BUILD__: string;
export interface Speaker { name: string; gender?: 'f' | 'm'; age?: string; region?: string; source: string; credit?: string; gainDb?: number }
export interface AudioManifest { v: 1; speakers: Record<string, Speaker>; clips: Record<string, Record<string, string>> }

let manifest: AudioManifest = { v: 1, speakers: {}, clips: {} };
let loaded: Promise<void> | null = null;
let ctx: AudioContext | null = null, playing: AudioBufferSourceNode | null = null, limiter: DynamicsCompressorNode | null = null;
// voices are matched for loudness by a per-speaker gain; a limiter catches the occasional peak so nothing clips
function output(c: AudioContext): AudioNode {
  if (!limiter) {
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    limiter.connect(c.destination);
  }
  return limiter;
}
const buffers = new Map<string, Promise<AudioBuffer>>();

/** Key a line by its written text (furigana and punctuation removed), so any copy of a sentence finds its clips. */
export const lineKey = (text: string) => toWritten(text).normalize('NFKC').replace(/[\s、。，．！？!?「」『』…・]/g, '');

export function loadAudioManifest(): Promise<void> {
  return loaded ??= fetch(`./audio/manifest.json?v=${__BUILD__}`).then(r => r.ok ? r.json() : null)
    .then((m: AudioManifest | null) => { if (m?.v === 1) manifest = m; }).catch(() => undefined);
}

export async function audioManifest(): Promise<AudioManifest> { await loadAudioManifest(); return manifest; }
/** A random line this speaker has a clip for (for previews). */
export function sampleLine(speaker: string): string | undefined {
  const keys = Object.keys(manifest.clips).filter(k => manifest.clips[k][speaker]);
  return keys[Math.floor(Math.random() * keys.length)];
}
export const speakersFor = (text: string) => Object.keys(manifest.clips[lineKey(text)] ?? {});
export const hasClip = (text: string) => speakersFor(text).length > 0;

function audioCtx(): AudioContext {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return ctx ??= new Ctx();
}
/** iOS only starts audio from a tap: call on the first tap anywhere. */
// iOS can leave the context 'suspended' or 'interrupted' (after the phone's speech voice or the mic); resuming
// only works reliably inside a tap, so every play button calls this synchronously before anything async
export function unlockAudio() { try { const c = audioCtx(); if (c.state !== 'running') void c.resume(); } catch { /* no audio */ } }

function buffer(file: string): Promise<AudioBuffer> {
  let b = buffers.get(file);
  if (!b) {
    b = fetch(`./audio/${file}`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then(a => audioCtx().decodeAudioData(a));
    b.catch(() => buffers.delete(file));
    buffers.set(file, b);
  }
  return b;
}

export interface SayOptions { speaker?: string; rate?: number; avoid?: string }
/**
 * Speak a line. With clips: the requested speaker, else a random one (not `avoid`, so a replay can be a
 * different voice when wanted). Resolves with the speaker used, or 'phone' for the fallback voice.
 */
export async function say(text: string, o: SayOptions = {}): Promise<string> {
  await loadAudioManifest();
  const clips = manifest.clips[lineKey(text)];
  const ids = clips ? Object.keys(clips) : [];
  if (!ids.length) { phoneVoice(toReading(text)); return 'phone'; }
  const pool = ids.filter(i => i !== o.avoid);
  const id = o.speaker && clips![o.speaker] ? o.speaker : (pool.length ? pool : ids)[Math.floor(Math.random() * (pool.length || ids.length))];
  try {
    const buf = await buffer(clips![id]), c = audioCtx();
    if (c.state !== 'running') await c.resume();
    stopVoice();
    const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = o.rate ?? 1;
    const gain = c.createGain(); gain.gain.value = Math.pow(10, (manifest.speakers[id]?.gainDb ?? 0) / 20);
    src.connect(gain).connect(output(c)); src.start(); playing = src;
    src.onended = () => { if (playing === src) playing = null; };
    return id;
  } catch {
    phoneVoice(toReading(text)); return 'phone';
  }
}
/** Pick a different voice for a line's replay and start loading it now, so the replay plays at once. */
export async function warmReplay(text: string, avoid?: string): Promise<string | undefined> {
  await loadAudioManifest();
  const clips = manifest.clips[lineKey(text)];
  if (!clips) return undefined;
  const ids = Object.keys(clips).filter(i => i !== avoid);
  if (!ids.length) return avoid;
  const id = ids[Math.floor(Math.random() * ids.length)];
  void buffer(clips[id]).catch(() => undefined);
  return id;
}
export function stopVoice() { try { playing?.stop(); } catch { /* already stopped */ } playing = null; }
