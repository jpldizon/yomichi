import type { BranchId } from './branches';

// PLACEHOLDER challenges for the controls prototype only. The real challenges
// come from the learning engine (M3) and the design track's ability hand-off.
export interface Challenge {
  branch: BranchId;
  prompt: string;      // may contain furigana markup 漢字{よみ}
  options: string[];
  answer: number;
  timeMs: number;
}

const BANK: Omit<Challenge, 'timeMs'>[] = [
  { branch: 'reading', prompt: '駅', options: ['えき', 'みせ', 'えん'], answer: 0 },
  { branch: 'reading', prompt: '出口', options: ['いりぐち', 'でぐち', 'でんぐち'], answer: 1 },
  { branch: 'reading', prompt: '切符', options: ['きっぷ', 'きふ', 'せっぷ'], answer: 0 },
  { branch: 'listening', prompt: '(audio placeholder) 「みぎに まがって ください」', options: ['Turn right', 'Turn left', 'Go straight'], answer: 0 },
  { branch: 'listening', prompt: '(audio placeholder) 「つぎは なんば です」', options: ['Next is Namba', 'This is Namba', 'Namba is closed'], answer: 0 },
  { branch: 'grammar', prompt: '雨{あめ}が 降{ふ}っている___、傘{かさ}を 持{も}っていく。', options: ['から', 'のに', 'ても'], answer: 0 },
  { branch: 'grammar', prompt: '駅{えき}に 着{つ}いた___、電話{でんわ}します。', options: ['ら', 'たら', 'なら'], answer: 1 },
  { branch: 'speaking', prompt: '(Speaking Mode off twin) 店員{てんいん}:「袋{ふくろ}は ご利用{りよう}ですか?」', options: ['いいえ、大丈夫です。', 'はい、そうです。', 'いただきます。'], answer: 0 },
  { branch: 'speaking', prompt: '(Speaking Mode off twin) 道{みち}を聞{き}く', options: ['すみません、駅はどこですか。', 'すみません、駅です。', 'ごめんなさい、駅。'], answer: 0 },
  { branch: 'vocab', prompt: '乗{の}り換{か}え', options: ['transfer', 'ticket', 'platform'], answer: 0 },
  { branch: 'vocab', prompt: '改札{かいさつ}', options: ['ticket gate', 'timetable', 'exit'], answer: 0 },
];

export function pickChallenge(branch: BranchId, avoid?: string): Challenge {
  const pool = BANK.filter(c => c.branch === branch && c.prompt !== avoid);
  const c = pool[Math.floor(Math.random() * pool.length)] ?? BANK.find(x => x.branch === branch)!;
  return { ...c, timeMs: 8000 };
}

/** Render 漢字{よみ} markup as ruby HTML (escaped). */
export function rubyHtml(s: string): string {
  const esc = (t: string) => t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
  return esc(s).replace(/([\u4e00-\u9fff々]+)\{([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
}
