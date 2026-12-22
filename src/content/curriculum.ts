// The curriculum, built by tools/build_content.py into curriculum.json (N5–N2).
import data from './curriculum.json';
import type { WordClass } from '../language/conjugate';

export interface Vocab { id: string; w: string; r: string; m: string; lv: number; pos: string; fur: string; cls?: WordClass }
export interface GrammarPoint { id: string; pat: string; lv: number; conn: string; fn: string; en: string; ex: string; exPlain: string; target: string; exEn: string }
export interface Sentence { id: string; ja: string; en: string; lv: number; scene: string; reg: string; g?: string }
export interface Reading { id: string; title: string; text: string; en: string; lv: number; questions: unknown[] }

export const CURRICULUM = data as { vocab: Vocab[]; grammar: GrammarPoint[]; sentences: Sentence[]; readings: Reading[]; kanjiLook: Record<string, string[]> };

export const LEVELS = [5, 4, 3, 2] as const;
export const levelName = (lv: number) => `N${lv}`;
