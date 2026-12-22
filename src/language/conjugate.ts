// Verb and adjective conjugation, used to generate and check grammar challenges (real conjugation
// rather than only multiple choice, per the 22 Dec 2026 decision). Works on the written form, so it
// handles kanji (書く → 書いて) and kana (かく → かいて) alike.

export type WordClass = 'godan' | 'ichidan' | 'suru' | 'kuru' | 'i-adj' | 'na-adj';

export type VerbForm =
  | 'masu' | 'masen' | 'mashita' | 'masendeshita' | 'mashou'
  | 'te' | 'ta' | 'nai' | 'nakatta' | 'tai'
  | 'potential' | 'volitional' | 'passive' | 'causative' | 'ba' | 'imperative' | 'tara';

export type AdjForm = 'past' | 'negative' | 'past-negative' | 'te' | 'adverb' | 'polite';

// godan endings by row: [u, i, a, e, o]
const ROW: Record<string, [string, string, string, string, string]> = {
  'う': ['う', 'い', 'わ', 'え', 'お'], 'く': ['く', 'き', 'か', 'け', 'こ'], 'ぐ': ['ぐ', 'ぎ', 'が', 'げ', 'ご'],
  'す': ['す', 'し', 'さ', 'せ', 'そ'], 'つ': ['つ', 'ち', 'た', 'て', 'と'], 'ぬ': ['ぬ', 'に', 'な', 'ね', 'の'],
  'ぶ': ['ぶ', 'び', 'ば', 'べ', 'ぼ'], 'む': ['む', 'み', 'ま', 'め', 'も'], 'る': ['る', 'り', 'ら', 'れ', 'ろ'],
};
// godan te/ta endings by final kana
const TE: Record<string, [string, string]> = {
  'う': ['って', 'った'], 'つ': ['って', 'った'], 'る': ['って', 'った'],
  'む': ['んで', 'んだ'], 'ぶ': ['んで', 'んだ'], 'ぬ': ['んで', 'んだ'],
  'く': ['いて', 'いた'], 'ぐ': ['いで', 'いだ'], 'す': ['して', 'した'],
};

/** 行く and its compounds (持って行く, ついていく) take って/った although they end in く. */
const isIku = (w: string) => /行く$/.test(w) || w === 'いく' || /ていく$/.test(w);

function stemAndEnd(w: string): [string, string] { return [w.slice(0, -1), w.slice(-1)]; }

/** Conjugate a verb from its dictionary form. */
export function conjugateVerb(dict: string, cls: WordClass, form: VerbForm): string {
  if (cls === 'suru') {
    const base = dict.slice(0, -2); // 勉強する → 勉強
    const S: Record<VerbForm, string> = {
      masu: 'します', masen: 'しません', mashita: 'しました', masendeshita: 'しませんでした', mashou: 'しましょう',
      te: 'して', ta: 'した', nai: 'しない', nakatta: 'しなかった', tai: 'したい', potential: 'できる',
      volitional: 'しよう', passive: 'される', causative: 'させる', ba: 'すれば', imperative: 'しろ', tara: 'したら',
    };
    return base + S[form];
  }
  if (cls === 'kuru') {
    const kanji = dict.endsWith('来る');
    const base = dict.slice(0, -2); // 持って来る → 持って, くる → ''
    const K: Record<VerbForm, [string, string]> = {
      masu: ['来ます', 'きます'], masen: ['来ません', 'きません'], mashita: ['来ました', 'きました'],
      masendeshita: ['来ませんでした', 'きませんでした'], mashou: ['来ましょう', 'きましょう'],
      te: ['来て', 'きて'], ta: ['来た', 'きた'], nai: ['来ない', 'こない'], nakatta: ['来なかった', 'こなかった'],
      tai: ['来たい', 'きたい'], potential: ['来られる', 'こられる'], volitional: ['来よう', 'こよう'],
      passive: ['来られる', 'こられる'], causative: ['来させる', 'こさせる'], ba: ['来れば', 'くれば'],
      imperative: ['来い', 'こい'], tara: ['来たら', 'きたら'],
    };
    return base + K[form][kanji ? 0 : 1];
  }
  if (cls === 'ichidan') {
    const s = dict.slice(0, -1);
    const I: Record<VerbForm, string> = {
      masu: 'ます', masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした', mashou: 'ましょう',
      te: 'て', ta: 'た', nai: 'ない', nakatta: 'なかった', tai: 'たい', potential: 'られる', volitional: 'よう',
      passive: 'られる', causative: 'させる', ba: 'れば', imperative: 'ろ', tara: 'たら',
    };
    return s + I[form];
  }
  if (cls === 'godan') {
    const [s, e] = stemAndEnd(dict);
    const r = ROW[e];
    if (!r) throw new Error(`not a godan verb: ${dict}`);
    const iku = isIku(dict);
    const te = iku ? ['って', 'った'] : TE[e];
    const aru = dict === 'ある' || dict === '有る' || dict === '在る';
    switch (form) {
      case 'masu': return s + r[1] + 'ます';
      case 'masen': return s + r[1] + 'ません';
      case 'mashita': return s + r[1] + 'ました';
      case 'masendeshita': return s + r[1] + 'ませんでした';
      case 'mashou': return s + r[1] + 'ましょう';
      case 'te': return s + te[0];
      case 'ta': return s + te[1];
      case 'tara': return s + te[1] + 'ら';
      case 'nai': return aru ? 'ない' : s + r[2] + 'ない';
      case 'nakatta': return aru ? 'なかった' : s + r[2] + 'なかった';
      case 'tai': return s + r[1] + 'たい';
      case 'potential': return s + r[3] + 'る';
      case 'volitional': return s + r[4] + 'う';
      case 'passive': return s + r[2] + 'れる';
      case 'causative': return s + r[2] + 'せる';
      case 'ba': return s + r[3] + 'ば';
      case 'imperative': return s + r[3];
    }
  }
  throw new Error(`cannot conjugate ${dict} as ${cls}`);
}

/** Conjugate an adjective (い or な) from its dictionary form (な-adjectives without な). */
export function conjugateAdj(dict: string, cls: WordClass, form: AdjForm): string {
  if (cls === 'i-adj') {
    const ii = dict === 'いい' || dict === '良い';
    const s = ii ? (dict === '良い' ? '良' : 'よ') : dict.slice(0, -1);
    switch (form) {
      case 'past': return s + 'かった';
      case 'negative': return s + 'くない';
      case 'past-negative': return s + 'くなかった';
      case 'te': return s + 'くて';
      case 'adverb': return s + 'く';
      case 'polite': return dict + 'です';
    }
  }
  if (cls === 'na-adj') {
    switch (form) {
      case 'past': return dict + 'だった';
      case 'negative': return dict + 'じゃない';
      case 'past-negative': return dict + 'じゃなかった';
      case 'te': return dict + 'で';
      case 'adverb': return dict + 'に';
      case 'polite': return dict + 'です';
    }
  }
  throw new Error(`cannot conjugate ${dict} as ${cls}`);
}

/** English names for the forms, shown in challenge prompts. */
export const FORM_LABEL: Record<VerbForm | AdjForm, string> = {
  masu: 'polite (ます)', masen: 'polite negative', mashita: 'polite past', masendeshita: 'polite past negative', mashou: "let's (ましょう)",
  te: 'て-form', ta: 'past (た)', nai: 'negative (ない)', nakatta: 'past negative', tai: 'want to (たい)',
  potential: 'potential (can)', volitional: 'volitional (let’s)', passive: 'passive', causative: 'causative (make/let)',
  ba: 'conditional (ば)', imperative: 'imperative', tara: 'conditional (たら)',
  past: 'past', negative: 'negative', 'past-negative': 'past negative', adverb: 'adverb', polite: 'polite',
};
