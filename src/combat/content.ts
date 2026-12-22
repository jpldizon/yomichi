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

export const CHALLENGES: Challenge[] = [
  { kind: 'choice', branch: 'reading', level: 'N5', prompt: '駅{えき}で[切符]を買{か}います。', question: 'Reading of the highlighted word', options: ['きっぷ', 'きふ', 'せっぷ'], answer: 0 },
  { kind: 'choice', branch: 'reading', level: 'N5', prompt: '[出口]はあちらです。', question: 'Reading of the highlighted word', options: ['いりぐち', 'でぐち', 'しゅっこう'], answer: 1 },
  { kind: 'choice', branch: 'reading', level: 'N4', prompt: '明日{あした}は雨{あめ}が[降]るでしょう。', question: 'Reading of the highlighted kanji', options: ['ふ', 'お', 'くだ'], answer: 0 },
  { kind: 'choice', branch: 'reading', level: 'N4', prompt: '次{つぎ}の駅{えき}で[乗]り換{か}えます。', question: 'Meaning of the highlighted kanji', options: ['ride / board', 'wait', 'get off'], answer: 0 },

  { kind: 'listen', branch: 'listening', level: 'N5', audio: 'つぎは、なんばです。', question: 'What did you hear?', options: ['The next stop is Namba', 'This train goes to Namba', 'Namba is closed'], answer: 0 },
  { kind: 'listen', branch: 'listening', level: 'N4', audio: 'ドアがしまります。ごちゅういください。', question: 'What is happening?', options: ['The doors are closing', 'The train is delayed', 'Please buy a ticket'], answer: 0 },
  { kind: 'listen', branch: 'listening', level: 'N4', audio: 'すみません、きっぷをおとしましたよ。', question: 'What is the person telling you?', options: ['You dropped your ticket', 'Your ticket is wrong', 'Tickets are sold out'], answer: 0 },

  { kind: 'choice', branch: 'grammar', level: 'N5', prompt: '学校{がっこう} ___ 行{い}きます。', question: 'Choose the particle', options: ['に', 'を', 'で'], answer: 0 },
  { kind: 'choice', branch: 'grammar', level: 'N4', prompt: '駅{えき}に着{つ}い___、電話{でんわ}します。', question: 'Complete the sentence', options: ['たら', 'ても', 'ながら'], answer: 0 },
  { kind: 'choice', branch: 'grammar', level: 'N4', prompt: '雨{あめ}が降{ふ}っている___、傘{かさ}を持{も}っていく。', question: 'Complete the sentence', options: ['から', 'のに', 'ても'], answer: 0 },

  { kind: 'speak', branch: 'speaking', level: 'N5', situation: '店員{てんいん}:「袋{ふくろ}はご利用{りよう}ですか?」 Politely say you don’t need one.',
    accepted: ['いいえだいじょうぶです', 'だいじょうぶです', 'いいえけっこうです', 'けっこうです'], tiles: ['大丈夫{だいじょうぶ}です', 'いいえ、', 'はい、', 'ください'], order: [1, 0] },
  { kind: 'speak', branch: 'speaking', level: 'N5', situation: 'Ask a passer-by where the station is.',
    accepted: ['すみませんえきはどこですか', 'えきはどこですか'], tiles: ['どこですか', 'すみません、', '何{なん}ですか', '駅{えき}は'], order: [1, 3, 0] },
  { kind: 'speak', branch: 'speaking', level: 'N5', situation: '店員{てんいん}:「ご注文{ちゅうもん}は?」 Order one ramen.',
    accepted: ['らーめんをひとつください', 'らーめんひとつください', 'らーめんをください'], tiles: ['ください', 'ラーメンを', 'あります', 'ひとつ'], order: [1, 3, 0] },

  { kind: 'choice', branch: 'vocab', level: 'N4', prompt: 'レストランを___しました。', question: 'Choose the word', options: ['予約{よやく}', '予定{よてい}', '約束{やくそく}'], answer: 0 },
  { kind: 'choice', branch: 'vocab', level: 'N4', prompt: '新宿{しんじゅく}で山手線{やまのてせん}に___ます。', question: 'Choose the word', options: ['乗{の}り換{か}え', '起{お}き', '開{あ}け'], answer: 0 },
  { kind: 'choice', branch: 'vocab', level: 'N4', prompt: '___に切符{きっぷ}を入{い}れてください。', question: 'Choose the word', options: ['改札{かいさつ}', '階段{かいだん}', '出口{でぐち}'], answer: 0 },
];

// Kanji for defense: a target reading/meaning plus look-alike decoys.
export interface KanjiItem { kanji: string; reading: string; meaning: string; decoys: string[]; }

export const DEFENSE_KANJI: KanjiItem[] = [
  { kanji: '火', reading: 'ひ', meaning: 'fire', decoys: ['大', '犬', '水'] },
  { kanji: '光', reading: 'ひかり', meaning: 'light', decoys: ['先', '元', '米'] },
  { kanji: '夜', reading: 'よる', meaning: 'night', decoys: ['液', '夏', '役'] },
  { kanji: '暗', reading: 'くらい', meaning: 'dark', decoys: ['音', '晴', '暑'] },
  { kanji: '明', reading: 'あかるい', meaning: 'bright', decoys: ['朋', '昭', '間'] },
  { kanji: '駅', reading: 'えき', meaning: 'station', decoys: ['験', '駐', '馬'] },
  { kanji: '町', reading: 'まち', meaning: 'town', decoys: ['田', '画', '男'] },
  { kanji: '雨', reading: 'あめ', meaning: 'rain', decoys: ['両', '西', '雪'] },
  { kanji: '電', reading: 'でん', meaning: 'electricity', decoys: ['雷', '雪', '雲'] },
  { kanji: '油', reading: 'あぶら', meaning: 'oil', decoys: ['由', '酒', '注'] },
];

/** Normalize speech or text for matching: kana only, katakana → hiragana, no punctuation. */
export function normJa(s: string): string {
  return s.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s、。,.!?！？「」『』ー〜]/g, '').toLowerCase();
}

/** Spoken-answer check against accepted answers (kana). Kanji in transcripts map through a small table. */
const KANJI_TO_KANA: [RegExp, string][] = [
  [/大丈夫/g, 'だいじょうぶ'], [/結構/g, 'けっこう'], [/駅/g, 'えき'], [/何処/g, 'どこ'], [/一つ/g, 'ひとつ'], [/1つ/g, 'ひとつ'],
];
export function spokenMatches(transcript: string, accepted: string[]): boolean {
  let t = transcript;
  for (const [re, k] of KANJI_TO_KANA) t = t.replace(re, k);
  const n = normJa(t);
  return accepted.some(a => n.includes(normJa(a)));
}
