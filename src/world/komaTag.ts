import * as Phaser from 'phaser';
/** A bobbing shogi piece: over a Warlords challenger's head and over the door of their shop. Green edge once beaten. */
export function komaTag(scene: Phaser.Scene, x: number, y: number, k: number, beaten: boolean): Phaser.GameObjects.Container {
  const g = scene.add.graphics(); g.fillStyle(0xe9c893, 1).lineStyle(3, beaten ? 0x6fcf7f : 0xb0302a, 1);
  const pts = [[0, -k * 1.2], [k * 0.42, -k * 0.95], [k * 0.55, 0], [-k * 0.55, 0], [-k * 0.42, -k * 0.95]].map(([a, b]) => new Phaser.Math.Vector2(a, b)); g.fillPoints(pts, true).strokePoints(pts, true, true);
  const t = scene.add.text(0, -k * 0.5, '将', { fontFamily: '"Noto Serif JP", serif', fontSize: `${Math.round(k * 0.62)}px`, fontStyle: 'bold', color: '#22160c' }).setOrigin(0.5);
  const c = scene.add.container(x, y, [g, t]).setDepth(900000);
  scene.tweens.add({ targets: c, y: y - 5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); return c;
}
