import type { BranchId } from './branches';

// PLACEHOLDER content for combat prototype v1. Real items come from the
// learning engine (M3). Furigana markup: 漢字{よみ}. Target words in reading
// challenges are wrapped in [ ] and shown without furigana.

export interface Ability {
  branch: BranchId;
  name: string;
  basic: number;      // damage on a correct answer
  excellent: number;  // damage on a correct, quick answer
  excellentMs: number; // answer time that counts as excellent
  note: string;       // what "excellent" adds (from the design hand-off)
}

export const ABILITIES: Record<BranchId, Ability> = {
  reading:   { branch: 'reading',   name: 'Character Slash', basic: 100, excellent: 150, excellentMs: 4500, note: 'critical hit' },
  listening: { branch: 'listening', name: 'Sound Wave',      basic: 100, excellent: 125, excellentMs: 7000, note: 'interrupts the next light attack' },
  grammar:   { branch: 'grammar',   name: 'Grammar Break',   basic: 100, excellent: 125, excellentMs: 4500, note: 'exposes the enemy: next hit +25%' },
  speaking:  { branch: 'speaking',  name: 'Voice',           basic: 100, excellent: 135, excellentMs: 9000, note: 'wider, stronger burst' },
  vocab:     { branch: 'vocab',     name: 'Word Projectile', basic: 100, excellent: 140, excellentMs: 4500, note: 'stronger projectile' },
};

export type Challenge =
  | { kind: 'choice'; branch: BranchId; prompt: string; question: string; options: string[]; answer: number; level: string }
  | { kind: 'listen'; branch: 'listening'; audio: string; question: string; options: string[]; answer: number; level: string }
  | { kind: 'speak'; branch: 'speaking'; situation: string; accepted: string[]; tiles: string[]; order: number[]; level: string };

// Challenges now come from the learning engine (src/learning/generator.ts); this file keeps the shared types.

// Kanji defense content comes from the learner model (Generator.forDefense).
// Answer matching lives in src/language/match.ts.
