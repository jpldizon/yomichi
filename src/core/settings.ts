// Player-facing prototype settings, kept in localStorage when available.
export interface Settings {
  instructions: 'en' | 'ja';  // "Slice …" or 「…」を斬れ
  kanaPrompt: 'romaji' | 'reverse' | 'script'; // romaji→kana, kana→romaji, katakana→hiragana
  speakingMode: boolean;      // mic on, or the silent alternative
  leftHanded: boolean;        // joystick side in the street
  playtest: boolean;          // testing the game: answers are not recorded as learning progress
}

const KEY = 'yomichi.settings';
const defaults: Settings = { instructions: 'en', kanaPrompt: 'romaji', speakingMode: false, leftHanded: false, playtest: true };

export const settings: Settings = (() => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...defaults }; }
})();

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
