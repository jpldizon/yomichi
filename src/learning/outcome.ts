// The shared result every gameplay activity reports (combat, dialogue, arena, tower battle).
// Language evaluation and physical execution are separate: the learner model only ever sees the
// language part, and combat decides damage from both without mixing them.

import type { AnswerMode } from './learner';

/** How an answer was produced, as the evidence log distinguishes it. */
export type EvidenceKind = 'recognition' | 'production' | 'spoken' | 'assisted';

export const kindOf = (mode: AnswerMode, assisted: boolean): EvidenceKind =>
  assisted || mode === 'tiles' ? 'assisted' : mode === 'spoken' ? 'spoken' : mode === 'typed' ? 'production' : 'recognition';

/** One answer inside a challenge; a challenge with several connected answers has several parts. */
export interface PartResult {
  key: string;          // learner-model item this part tests
  ok: boolean;
  score?: number;       // 0..1 partial credit inside the part (e.g. right verb, wrong form)
  sig?: string;         // context signature, for no-repeat variety
}

export interface LanguageResult {
  parts: PartResult[];
  mode: AnswerMode;     // choice, typed, spoken or tiles
  assisted: boolean;    // a hint, tiles, or a retry after unclear speech
  ms: number;           // answer time: reported as fluency, never as proficiency
  uncertain?: boolean;  // speech recognition wasn't sure; the attempt is retried, not graded
  transcript?: string;
}

/** Physical execution, scored separately (timing windows, accuracy of a gesture, speed bonuses). */
export interface ExecutionResult { score: number; label?: string }

export interface ChallengeOutcome { language: LanguageResult; execution?: ExecutionResult }

/** Overall language correctness 0..1: the mean of the parts (partial credit counts). */
export const languageScore = (r: LanguageResult) =>
  r.parts.length ? r.parts.reduce((a, p) => a + (p.score ?? (p.ok ? 1 : 0)), 0) / r.parts.length : 0;

/** All parts right. */
export const fullyCorrect = (r: LanguageResult) => r.parts.length > 0 && r.parts.every(p => p.ok);
