import { onRouteBack } from './speech/route';
import { FlickTextInput } from './ui/flickKeyboard';
import { NativeTextInput, setTextInput } from './ui/textInput';
import * as Phaser from 'phaser';
import '@fontsource/shippori-mincho/600.css';
import '@fontsource/shippori-mincho/700.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import { releaseLostFingers, reliableTaps } from './ui/tap';
import { TownScene } from './scenes/Town';
import { InteriorScene } from './scenes/Interior';
import { PaintedShopScene } from './scenes/PaintedShop';
import { RailScene } from './scenes/Rail';
import { ShinScene } from './scenes/Shin';
import { CombatScene } from './scenes/Combat';
import { unlockSpeechOnFirstTap } from './ui/ui';
import { loadLearning } from './learning/session';

unlockSpeechOnFirstTap();

// Render at device resolution (capped at 2x) for crisp text on iPhone,
// while the canvas fills the CSS viewport.
const dpr = Math.min(2, window.devicePixelRatio || 1);
const size = () => { const g = document.getElementById('game'); return { w: Math.round(Math.max(window.innerWidth, g?.clientWidth ?? 0) * dpr), h: Math.round(Math.max(window.innerHeight, g?.clientHeight ?? 0) * dpr) }; };

// learner model and progress from IndexedDB, before anything asks for a challenge
await loadLearning();
{ const of = await import('./learn/ofuda'), where = await import('./core/where'); await of.loadOfuda(); const ls = await import('./learning/session'); of.setPaceLearner(ls.getLearner); ls.setEligibility(of.readyKeys, () => of.townNeeds(where.townHere()), of.notePace); }
window.addEventListener('yomichi-next-set', () => { void import('./ui/instance').then(m => m.getUI().toast('The shrine has a new set of ofuda for you', 3500)); });

// wait briefly for the serif fonts so canvas text renders in them (never blocks more than 1.5 s)
await Promise.race([document.fonts?.load('700 32px "Shippori Mincho"').catch(() => null), new Promise(r => setTimeout(r, 1500))]);

// the game's own sounds wake up again after the phone switches back from listening
onRouteBack(() => { const c = (game.sound as unknown as { context?: AudioContext }).context; if (c && c.state !== 'running') void c.resume().catch(() => undefined); });
const s = size();   // measured now, not before loading: the window may have grown since the page opened
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#15151b',
  width: s.w,
  height: s.h,
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  input: { activePointers: 4 },
  scene: [TownScene, CombatScene, InteriorScene, PaintedShopScene, RailScene, ShinScene],
});

releaseLostFingers(() => game.input?.pointers ?? [], p => game.scene.getScenes(true).forEach(sc => sc.input.emit('pointerup', p)));   // so a joystick held by it lets go too

let pending = 0;
const onResize = () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const n = size();
    game.scale.resize(n.w, n.h);
    game.scale.setZoom(1 / dpr); game.scale.refresh();
  });
};
setTextInput(new FlickTextInput(new NativeTextInput()));   // kana answers use the flick keyboard
if (location.search.includes('test')) {
  (window as unknown as { yomichiGame: unknown }).yomichiGame = game;
  // test harness: open a minigame directly
  void Promise.all([import('./minigames/grammarForge'), import('./learning/session'), import('./minigames/echoRicochet'), import('./minigames/spiritEclipse'), import('./minigames/kotodamaGaeshi')]).then(([gf, ss, er, se, kg]) => {
    (window as unknown as { yomichiTest: unknown }).yomichiTest = { forge: () => { const g = ss.forgeFor(); (window as unknown as { lastForge: unknown }).lastForge = g;
      return gf.grammarForge({ s: g.s, decoys: g.decoys, particles: g.particles, level: g.level, color: '#e0a040' }); },
      ctx: (kind: string) => { let c; for (let i = 0; i < 40; i++) { c = ss.challengeFor('grammar') as unknown as { kind: string; typed?: { dict: string; kana: string; written: string; label: string }; question: string; prompt: string; options: string[]; answer: number; level: string }; if ((kind === 'type') === !!c.typed) break; }
        (window as unknown as { lastCtx: unknown }).lastCtx = c; const t = c!.typed;
        return gf.contextForge(t ? { mode: 'type', ...t, level: c!.level, color: '#e0a040' } : { mode: 'pick', question: c!.question, prompt: c!.prompt, options: c!.options, answer: c!.answer, level: c!.level, color: '#e0a040' }); },
      eclipseSay: (ja: string, en: string) => se.spiritEclipse({ situation: `Say it in Japanese: “${en}”`, accepted: [ja], level: 'N5', color: '#e05a8a' }),      // with the real microphone and recognizer
      eclipse: (heard = '') => { (window as unknown as { eclipseFake: string }).eclipseFake = heard;
        const c = ss.challengeFor('speaking') as unknown as { situation: string; accepted: string[]; level: string };
        return se.spiritEclipse({ situation: c.situation, accepted: c.accepted, level: c.level, color: '#e05a8a' }); },
      gaeshi: () => { const kinds = ['meaning', 'reading', 'kanji'] as const; let i = 0;
        return kg.kotodamaGaeshi({ rows: () => { const r = ss.gaeshiRow(kinds[i++ % 3]); (window as unknown as { lastRow: unknown }).lastRow = r; return r; }, hardRow: () => { const r = ss.gaeshiRow('kanji', true); (window as unknown as { lastRow: unknown }).lastRow = r; return r; }, color: '#a070e0' }); },
      ofudaMod: () => import('./learn/ofuda'),
      hear: (pcm: number[]) => import('./speech/service').then(m => m.hearPcm(Float32Array.from(pcm))),
      workshop: (mode: 'make' | 'practice' = 'make') => import('./learn/workshop').then(m => m.ofudaWorkshop('dotonbori', mode)),
      shrine: () => import('./learn/shrineMenu').then(m => m.shrineMenu('dotonbori')),
      warlords: (n = 0) => Promise.all([import('./minigames/warlords'), import('./world/challengers')]).then(([m, ch]) => { const C = ch.CHALLENGERS.dotonbori; return m.warlords({ host: C[n], others: C.filter((_, i) => i !== n).slice(0, 2) as [typeof C[0], typeof C[0]], word: ss.reviewWord, recall: ss.facetRecall, record: () => undefined }); }),
      ofuda: (keys: string[]) => import('./learn/ofuda').then(m => m.addOfuda(keys.map(key => ({ key, set: !key.includes('drying') })).map(k => ({ ...k, key: k.key.replace('drying:', '') })), 'dotonbori')),
      echo: () => { const c = ss.challengeFor('listening') as unknown as { question: string; audio: string; options: string[]; answer: number; level: string };
        return er.echoRicochet({ question: c.question, audio: c.audio, options: c.options, answer: c.answer, level: c.level, color: '#40a0e0' }); } };
  });
}
window.addEventListener('resize', onResize);
for (const e of ['orientationchange', 'pageshow', 'focus']) window.addEventListener(e, onResize);
setInterval(() => { const n = size(), c = game.scale.canvasBounds; if (Math.abs(n.w - game.scale.width) > 1 || Math.abs(n.h - game.scale.height) > 1 || Math.abs(c.width * dpr - n.w) > 2 || Math.abs(c.height * dpr - n.h) > 2) onResize(); }, 500);   // iPads sometimes change size without saying so
window.visualViewport?.addEventListener('resize', onResize);

reliableTaps();
// keep iOS from scrolling, zooming or showing callouts during play
document.addEventListener('touchmove', e => { if (!(e.target as HTMLElement).closest('#settings, #challenge, #card, .wr-box, .tb-pick, .tb-end, .rail-page')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

// offline play: the service worker precaches the whole game (production builds only)
if ('serviceWorker' in navigator && (!location.hostname.match(/^(localhost|127\.)/) || location.search.includes('sw'))) navigator.serviceWorker.register('./sw.js').catch(() => { /* offline unavailable */ });
