// The curriculum, built by tools/build_content.py into curriculum.json (N5–N2) and tools/add_n1.py.
import data from './curriculum.json';
import type { WordClass } from '../language/conjugate';

export interface Blessing { pre: string; post: string; ans: string; surf: string; en: string; sid: string; alts?: string[]; hint?: number }
export interface Vocab { id: string; w: string; r: string; m: string; lv: number; pos: string; fur: string; cls?: WordClass; bl?: Blessing; alt?: string[] }
export interface GrammarContext { ex: string; exPlain: string; target: string; exEn: string; reg?: string }
export interface GrammarPoint extends GrammarContext { id: string; pat: string; lv: number; conn: string; fn: string; en: string; ctx?: GrammarContext[]; kw?: string[]; scroll?: { rule: string; ex: { ja: string; en: string }[] } }
export interface Sentence { id: string; ja: string; en: string; lv: number; scene: string; reg: string; g?: string; cut?: number[]; word?: string; kw?: string[] }
export interface Reading { id: string; title: string; text: string; en: string; lv: number; questions: unknown[] }

/** A Grammar Forge sentence: pieces in dictionary form with their particles, and the conjugated predicate. */
export interface ForgePiece { w: string; p: string; adv: boolean }
export interface ForgePred { dict: string; conj: string; conjR: string; label: string; form: string | null; verb: string | null; motion: boolean }
export interface ForgeSentence { id: string; lv: number; en: string; reg: string; pieces: ForgePiece[]; pred: ForgePred }
export const CURRICULUM = data as { vocab: Vocab[]; grammar: GrammarPoint[]; sentences: Sentence[]; readings: Reading[]; kanjiLook: Record<string, string[]>; forge: ForgeSentence[] };

export const LEVELS = [5, 4, 3, 2, 1] as const;
export const levelName = (lv: number) => `N${lv}`;
