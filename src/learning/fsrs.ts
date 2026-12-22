// FSRS-4.5 memory model (Ye 2022–2024, open-spaced-repetition), ported from the Yomu prototype
// (yomu2/proto/brain.js). Each item has stability S (days until recall falls to 90%) and
// difficulty D (1..10). Forgetting curve: R(t, S) = (1 + 19/81 · t/S)^-0.5.

export const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
  1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5, FACTOR = 19 / 81;

export type Grade = 1 | 2 | 3 | 4; // again, hard, good, easy

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;

/** Probability of recall after t days for stability S. */
export const forget = (t: number, S: number) => S > 0 ? Math.pow(1 + FACTOR * Math.max(0, t) / S, DECAY) : 0;
export const initS = (g: Grade) => W[g - 1];
export const initD = (g: Grade) => clamp(W[4] - (g - 3) * W[5], 1, 10);
export const nextD = (d: number, g: Grade) => clamp(W[7] * initD(3) + (1 - W[7]) * (d - W[6] * (g - 3)), 1, 10);

/** Stability after a successful review. The (e^(w10·(1−R)) − 1) term is the spacing effect. */
export function sRecall(d: number, s: number, r: number, g: Grade): number {
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) *
    (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
}

/** Stability after a lapse. */
export function sForget(d: number, s: number, r: number): number {
  return Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
}

/** Days from the last review until recall drops to `retention`. */
export const intervalDays = (S: number, retention = 0.9) => S > 0 ? S / FACTOR * (Math.pow(retention, 1 / DECAY) - 1) : 0;
