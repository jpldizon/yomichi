// The five ability branches, one per Japanese domain (Confirmed design).
export type BranchId = 'reading' | 'listening' | 'grammar' | 'speaking' | 'vocab';

export interface Branch {
  id: BranchId;
  label: string;   // English name for the HUD
  mark: string;    // kanji shown on progress pips
  color: number;   // branch identity color (placeholder palette, pending gate V4)
  kana: string[];  // pool the floating kana are drawn from (any kana of the branch counts)
}

export const BRANCHES: Branch[] = [
  { id: 'reading',   label: 'Reading',   mark: '読', color: 0x4f8cff, kana: ['あ', 'い', 'う', 'え', 'お', 'か', 'き'] },
  { id: 'listening', label: 'Listening', mark: '聴', color: 0x2ec4b6, kana: ['さ', 'し', 'す', 'せ', 'そ', 'た', 'ち'] },
  { id: 'grammar',   label: 'Grammar',   mark: '文', color: 0xffb627, kana: ['な', 'に', 'ぬ', 'ね', 'の', 'は', 'ひ'] },
  { id: 'speaking',  label: 'Speaking',  mark: '話', color: 0xff5d5d, kana: ['ま', 'み', 'む', 'め', 'も', 'や', 'ゆ'] },
  { id: 'vocab',     label: 'Vocabulary', mark: '語', color: 0xb388ff, kana: ['ら', 'り', 'る', 'れ', 'ろ', 'わ', 'を'] },
];

export const branchById = (id: BranchId): Branch => BRANCHES.find(b => b.id === id)!;
