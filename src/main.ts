import { FlickTextInput } from './ui/flickKeyboard';
import { NativeTextInput, setTextInput } from './ui/textInput';
import * as Phaser from 'phaser';
import '@fontsource/shippori-mincho/600.css';
import '@fontsource/shippori-mincho/700.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import { StreetScene } from './scenes/Street';
import { CombatScene } from './scenes/Combat';
import { unlockSpeechOnFirstTap } from './ui/ui';
import { loadLearning } from './learning/session';

unlockSpeechOnFirstTap();

// Render at device resolution (capped at 2x) for crisp text on iPhone,
// while the canvas fills the CSS viewport.
const dpr = Math.min(2, window.devicePixelRatio || 1);
const size = () => ({ w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr) });
const s = size();

// learner model and progress from IndexedDB, before anything asks for a challenge
await loadLearning();

// wait briefly for the serif fonts so canvas text renders in them (never blocks more than 1.5 s)
await Promise.race([document.fonts?.load('700 32px "Shippori Mincho"').catch(() => null), new Promise(r => setTimeout(r, 1500))]);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#15151b',
  width: s.w,
  height: s.h,
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  input: { activePointers: 4 },
  scene: [StreetScene, CombatScene],
});

let pending = 0;
const onResize = () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const n = size();
    game.scale.resize(n.w, n.h);
    game.scale.setZoom(1 / dpr);
  });
};
setTextInput(new FlickTextInput(new NativeTextInput()));   // kana answers use the flick keyboard
if (location.search.includes('test')) {
  (window as unknown as { yomichiGame: unknown }).yomichiGame = game;
  // test harness: open a minigame directly
  void Promise.all([import('./minigames/grammarForge'), import('./learning/session'), import('./minigames/echoRicochet')]).then(([gf, ss, er]) => {
    (window as unknown as { yomichiTest: unknown }).yomichiTest = { forge: () => { const g = ss.forgeFor(); (window as unknown as { lastForge: unknown }).lastForge = g;
      return gf.grammarForge({ s: g.s, decoys: g.decoys, particles: g.particles, level: g.level, color: '#e0a040' }); },
      echo: () => { const c = ss.challengeFor('listening') as unknown as { question: string; audio: string; options: string[]; answer: number; level: string };
        return er.echoRicochet({ question: c.question, audio: c.audio, options: c.options, answer: c.answer, level: c.level, color: '#40a0e0' }); } };
  });
}
window.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('resize', onResize);

// keep iOS from scrolling, zooming or showing callouts during play
document.addEventListener('touchmove', e => { if (!(e.target as HTMLElement).closest('#settings, #challenge, #card')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

// offline play: the service worker precaches the whole game (production builds only)
if ('serviceWorker' in navigator && (!location.hostname.match(/^(localhost|127\.)/) || location.search.includes('sw'))) navigator.serviceWorker.register('./sw.js').catch(() => { /* offline unavailable */ });
