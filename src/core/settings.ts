// Player-facing prototype settings, kept in localStorage when available.
export interface Settings {
  instructions: 'en' | 'ja';  // "Slice は" or 「は」を斬れ
  speakingMode: boolean;      // mic on, or the silent alternative
  leftHanded: boolean;        // joystick side in the street
}

const KEY = 'yomichi.settings';
const defaults: Settings = { instructions: 'en', speakingMode: false, leftHanded: false };

export const settings: Settings = (() => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...defaults }; }
})();

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
