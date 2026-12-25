import type * as Phaser from 'phaser';
import { CHALLENGERS, type Challenger } from './challengers';
/** Sit down for a game of Warlords. The shop isn't drawn behind the board. */
export async function challengeMatch(game: Phaser.Game, c: Challenger) {
  const [{ warlords }, { reviewWord, facetRecall, recordOutcome }] = await Promise.all([import('../minigames/warlords'), import('../learning/session')]);
  const rest = (Object.values(CHALLENGERS).find(t => t.includes(c)) ?? CHALLENGERS.dotonbori).filter(o => o !== c), others = [rest[0], rest[1]] as [Challenger, Challenger];
  game.loop.sleep();
  try { await warlords({ host: c, others, word: reviewWord, recall: facetRecall, record: e => recordOutcome({ language: { parts: e.parts, mode: e.mode, assisted: false, ms: e.ms } }, 'arena') }); }
  finally { game.loop.wake(); }
}
