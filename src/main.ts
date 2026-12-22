import * as Phaser from 'phaser';
import { StreetScene } from './scenes/Street';
import { CombatScene } from './scenes/Combat';

// Render at device resolution (capped at 2x) for crisp text on iPhone,
// while the canvas fills the CSS viewport.
const dpr = Math.min(2, window.devicePixelRatio || 1);
const size = () => ({ w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr) });
const s = size();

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
window.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('resize', onResize);

// keep iOS from scrolling, zooming or showing callouts during play
document.addEventListener('touchmove', e => { if (!(e.target as HTMLElement).closest('#settings, #challenge, #card')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
