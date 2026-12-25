// The spirits you fight. They hide in ordinary things but are living creatures, never object-shaped (JP, 25 Dec). Names and
// descriptions: language review, 25 Dec 2026 (tools/data/talk/round5*.md, round6.json).
import DRAWN from './yokaiArt.json';

export type EnemyAttack = 'ember' | 'sweep' | 'false' | 'blackout';
export interface Foe { art: string; max: number; size: number; glow: number; /** where it turns up (none: anywhere) */ town?: string; ja: string; en: string; line: string; attacks: Record<EnemyAttack, string>; /** great spirits: the prefix of their four lines in shopTalk.json */ says?: string; sub?: string }
const FLAME: Record<EnemyAttack, string> = { ember: 'Ember Dart', sweep: 'Lantern Sweep', false: 'False Flame', blackout: 'Blackout' };
const FOES: Record<string, Foe> = {
  abura: { art: 'abura', max: 600, size: 1, glow: 0xff6a1a, ja: '油赤子{あぶらあかご}', en: 'Abura-akago', line: 'A wandering flame from old Ōmi (Shiga) that steals the light around it.', attacks: FLAME },
  kappa: { art: 'kappa', max: 560, size: 1, glow: 0x4ad8c8, town: 'dotonbori', ja: '河童{かっぱ}', en: 'Kappa', line: 'A water spirit that loves cucumbers and sumo, and loses its strength if the water in the dish on its head spills.',
    attacks: { ember: 'Water Shot', sweep: 'Sumo Charge', false: 'False Reflection', blackout: 'Murky Depths' } },
  tanuki: { art: 'tanuki', max: 640, size: 1, glow: 0xffb84a, town: 'shinsekai', ja: '化{ば}け狸{だぬき}', en: 'Bake-danuki', line: 'A tanuki (raccoon dog) that changes its shape to trick people and drums on its own belly.',
    attacks: { ember: 'Pebble Flick', sweep: 'Belly Drum', false: 'Borrowed Shape', blackout: 'Lights-Out Prank' } },
  nekomata: { art: 'nekomata', max: 580, size: 1, glow: 0x7a8cff, town: 'shinsekai', ja: '猫又{ねこまた}', en: 'Nekomata', line: 'An old cat whose tail has split in two, said to have gained strange powers with age.',
    attacks: { ember: 'Quick Claw', sweep: 'Twin-Tail Sweep', false: 'Phantom Cat', blackout: 'Midnight Prowl' } },
  kamaitachi: { art: 'kamaitachi', max: 520, size: 1, glow: 0x9ad8b0, town: 'dotonbori', ja: '鎌鼬{かまいたち}', en: 'Kamaitachi', line: 'A weasel with claws like sickles that rides the whirlwind, leaving cuts that are said not to hurt or bleed.',
    attacks: { ember: 'Wind Nick', sweep: 'Whirlwind Slash', false: 'False Gust', blackout: 'Blinding Dust' } },
};
const OLD: Foe = { art: 'ooji', max: 1000, size: 1.55, glow: 0xff6a1a, ja: '大提灯{おおぢょうちん}お化{ば}け', en: 'Giant Lantern Ghost', line: '', sub: 'The great spirit of Dōtonbori', says: 'B', attacks: FLAME };
/** Each town's great spirit: it comes out once everything there is mastered, and asks for all of it. */
const BOSSES: Record<string, Foe> = {
  dotonbori: { art: 'nue', max: 1000, size: 1.5, glow: 0x9a5aff, ja: '鵺{ぬえ}', en: 'Nue, the night chimera', sub: 'The great spirit of Dōtonbori', says: 'NB', line: 'A beast with a monkey’s head, a tanuki’s body, a tiger’s legs and a snake for a tail; shot down in Kyoto, its body is said to have drifted down the river to Osaka, where villagers buried it.',
    attacks: { ember: 'Lightning Claw', sweep: 'Thunder Pounce', false: 'Three-Faced Feint', blackout: 'Black Cloud' } },
  shinsekai: { art: 'dodomeki', max: 1000, size: 1.5, glow: 0xffc040, ja: '百々目鬼{どどめき}', en: 'Dodomeki, the hundred eyes', sub: 'The great spirit of Shinsekai', says: 'DB', line: 'A demon from Toriyama Sekien’s 18th-century picture books: a woman whose long arms are covered in eyes, here glowing gold.',
    attacks: { ember: 'Piercing Glare', sweep: 'Long-Armed Sweep', false: 'Wandering Gaze', blackout: 'All Eyes Shut' } },
};
const drawn = (f: Foe | undefined) => !!f && DRAWN.includes(f.art);
export const bossOf = (town: string): Foe | undefined => drawn(BOSSES[town]) ? BOSSES[town] : town === 'dotonbori' ? OLD : undefined;
/** Everything that can turn up in a town. */
export const foesIn = (town: string): Foe[] => Object.values(FOES).filter(f => drawn(f) && (!f.town || f.town === town));
let last = '';
/** Who is hiding this time: never the same one twice running. */
export function nextFoe(town: string, rand: () => number = Math.random): Foe { const all = foesIn(town), xs = all.filter(f => f.art !== last), f = (xs.length ? xs : all)[Math.floor(rand() * (xs.length || all.length))]; last = f.art; return f; }
export const foeByArt = (art?: string): Foe | undefined => Object.values(FOES).find(f => f.art === art);
