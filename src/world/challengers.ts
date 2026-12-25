// The people who play Warlords, by town: which shop they're in, how they play and what they say. Every town gets its
// own four (easy → hard); playing styles are defined in minigames/warlordsSim.ts. Japanese checked by the language reviewer.
import type { Level, StyleId } from '../minigames/warlordsSim';

export interface Line { ja: string; en: string }
export interface Challenger {
  id: string; name: string; ja: string; shop: string; level: Level; tag: string; style: StyleId;
  art: string;                   // art/npc set
  portrait?: string;             // picture on the Warlords screens (default: the art/npc one)
  owner?: boolean;               // stands where the staff do, behind the counter
  plays: string;                 // what to expect, in a sentence
  greet: Line; loses: Line; wins: Line;
}
export const CHALLENGERS: Record<string, Challenger[]> = {
  dotonbori: [
    { id: 'dotonbori-student', name: 'Student', ja: '学生{がくせい}', shop: 'うどん 道頓', level: 'easy', tag: 'Easy', style: 'reckless', art: 'young-local', portrait: 'art/shops/udon-student2.webp',
      plays: 'Charges in without looking and leaves pieces undefended.',
      greet: { ja: 'お、対戦{たいせん}する？やろうやろう！', en: 'Oh, want to play? Let’s do it!' }, loses: { ja: 'うわ、負{ま}けた！もう一回{いっかい}！', en: 'Aw, I lost! One more!' }, wins: { ja: 'やった、勝{か}った！', en: 'Yes! I won!' } },
    { id: 'dotonbori-office', name: 'Office worker', ja: '会社員{かいしゃいん}', shop: '定食 ひなた', level: 'medium', tag: 'Medium', style: 'careful', art: 'office-worker', portrait: 'art/shops/teishoku-office.webp',
      plays: 'Careful. Collects towns and never risks a piece without a reason.',
      greet: { ja: '昼休{ひるやす}みに一局{いっきょく}、いかがですか？', en: 'How about a game over lunch break?' }, loses: { ja: '参{まい}りました。お強{つよ}いですね。', en: 'I resign. You’re very good.' }, wins: { ja: 'やっぱり、堅実{けんじつ}が一番{いちばん}ですね。', en: 'Slow and steady really is best.' } },
    { id: 'dotonbori-regular', name: 'Regular', ja: '常連{じょうれん}さん', shop: '串カツ 天馬', level: 'medhard', tag: 'Medium-hard', style: 'brawler', art: 'older-local', portrait: 'art/shops/kushi-regular.webp',
      plays: 'Loves a fight. Goes after whoever is winning and throws captured pieces straight back in.',
      greet: { ja: 'おっ、やるか？手加減{てかげん}せえへんで。', en: 'Oh, you playing? I won’t go easy on you.' }, loses: { ja: '負{ま}けたわ！あんた、やるなあ。', en: 'You got me! You’re pretty good.' }, wins: { ja: 'まだまだやな。また来{こ}いや！', en: 'You’ve got a ways to go. Come back again!' } },
    { id: 'dotonbori-ramen', name: 'Ramen master', ja: '店主{てんしゅ}', shop: 'ラーメン 浪花屋', level: 'hard', tag: 'Hard', style: 'hunter', art: 'restaurant-owner', owner: true,
      plays: 'Patient. Plans ahead and works his way toward your general.',
      greet: { ja: '食{た}べ終{お}わったか。なら、一局{いっきょく}指{さ}そう。', en: 'Finished eating? Then let’s play a game.' }, loses: { ja: '……見事{みごと}だ。', en: '…Impressive.' }, wins: { ja: '焦{あせ}ったな。スープも勝負{しょうぶ}も、待{ま}つのが肝心{かんじん}だ。', en: 'You rushed. In soup and in a match, patience is what matters.' } },
  ],
};
export const portraitOf = (c: Challenger) => c.portrait ?? `art/npc/${c.art}-se-idle.webp`;
export const challengerIn = (town: string, shop: string) => CHALLENGERS[town]?.find(c => c.shop === shop);

const KEY = 'yomichi.warlordsWins';
export function wins(): Record<string, number> { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } }
export function addWin(id: string) { const w = wins(); w[id] = (w[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode */ } }
