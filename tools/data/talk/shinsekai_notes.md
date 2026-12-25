# Shinsekai shops: order of lines and branches

Files: `shinsekai_talk.json` (`lines`, `replies`, same shape as `shopTalk.json`) and `shinsekai_players.json`.
Ids start with S (standing kushikatsu bar), J (shogi parlour), A (arcade), C (coffee house). None clash with the current file.

- `say: null` steps are where the player speaks first. Their reply sets end in `p` (S8p, S9p, J6p, J8p, A9p, C8p, C9p, C10p), plus A6.
- Most `b` lines are free variants. These are for later visits only (`visitsDone > 0`): S1b, S6b, J2b, J5b, C8q.
- S6b and C8q have their own reply sets. All other `b` lines use the base id's replies.
- `S4` replies are an object like `T4` (items, counters, template), so the pair-builder can be reused.
- `{円}` appears in S8, S8b and C9 only.

## Walk-in and leaving lines (banner)

| Shop | First visit | Later visits (rotate) | Left without ordering |
|---|---|---|---|
| Kushikatsu | SE1a | SE1b, SE1c | SE2 |
| Shogi | JE1a | JE1b, JE1c | JE2 |
| Arcade | AE1a | AE1b, AE1c | AE2 |
| Coffee | CE1a | CE1c; CE1b from about the fourth visit | CE2 |

The conversations themselves never open with a greeting, so nothing is said twice.

## Order per shop

1. **Standing kushikatsu.** S0 (first visit) → S1 → [two: S1x] → S2 alone / S2m companion coming → S3 → [hiyashiame: S3h] → S4 → S5 → S6 or S6b → [more: S6k] → S7 → [yes: S7y] → S8p → S8 → [card: S8c] → S9p → S9.
2. **Shogi parlour.** J1 (first visit) → J1y / J1n → J2 → hour J3h / day J3d → J3t exact or J3k big note; watch J2v → J4 → J4h / J4c / J4n → [watching: go to J8p] → J5 → J6a / J6b / J6c → wait J6w, or J6y → J6p → J7 → J7w won / J7r otherwise → J8p → J8r.
3. **Arcade.** A1 → A2 → A2r / A2f → A3 → [out of order: A4x → when A4w → A3 again without that game] → A5, or A4e for a beginner's game → [two: A5t] → A6 → [trouble: A6s → A6 again] → A6p → A7 → A7r → A8r, or A8s if saving → A9p → A9r. On later visits A1 also offers "recommend", which goes straight to A4e.
4. **Coffee house.** C1 → C1r / C1w → C2 → [recommend: C2s → C2 again] → [not juice: C3 → C4] → before 11: C5m → [yes: C5t]; after 11: C6 → C6n → C7 → C8p → C8a / C8b / C8c (first visit), or C8q → C8d / C8g (later) → C9p → C9 → [card: C9c] → C9t → C10p → C10.

## The same as code

This ran 8,000 times per shop with random answers. Every line and every reply in the conversations was reached, with no dead ends.
`n`, `morning` and `skewers` are new names, and `put` has to be lifted out of the konbini branch.

```ts
  // n = visitsDone(id) before this visit; morning = before 11:00 on the game clock
  if (id === 'standing') {                       // S
    if (n === 0) yield ask('S0', LINES.S0);
    const alone = (yield ask('S1', LINES[n ? 'S1b' : 'S1'])) === 'one' || (yield ask('S1x', LINES.S1x)) === 'alone';
    yield tell(LINES[alone ? 'S2' : 'S2m']);
    if ((yield ask('S3', line('S3', 'S3b'))) === 'hiyashiame') yield tell(LINES.S3h);
    yield skewers('S4', line('S4', 'S4b'));      // same pair-builder as T4, with REPLIES.S4
    yield ask('S5', line('S5', 'S5b'));
    const dip = n ? 'S6b' : 'S6'; if ((yield ask(dip, LINES[dip])) === 'more') yield tell(LINES.S6k);
    if ((yield ask('S7', line('S7', 'S7b'))) === 'yes') yield tell(LINES.S7y);
    yield ask('S8p', null);
    if ((yield ask('S8', put(line('S8', 'S8b')))) === 'card') yield ask('S8c', LINES.S8c);
    yield ask('S9p', null); yield tell(line('S9', 'S9b'));
  } else if (id === 'shogi') {                   // J
    if (n === 0) yield tell(LINES[(yield ask('J1', LINES.J1)) === 'first' ? 'J1y' : 'J1n']);
    const seat = yield ask('J2', LINES[n ? 'J2b' : 'J2']);
    if (seat === 'watch') yield tell(LINES.J2v);
    else yield tell(LINES[(yield ask('J3', LINES[seat === 'hour' ? 'J3h' : 'J3d'])) === 'big' ? 'J3k' : 'J3t']);
    const tea = yield ask('J4', line('J4', 'J4b')); yield tell(LINES[tea === 'hot' ? 'J4h' : tea === 'cold' ? 'J4c' : 'J4n']);
    if (seat !== 'watch') {
      const lv = yield ask('J5', LINES[n ? 'J5b' : 'J5']);
      if ((yield ask('J6', LINES[lv === 'beginner' ? 'J6a' : lv === 'some' ? 'J6b' : 'J6c'])) === 'wait') yield tell(LINES.J6w);
      else { yield tell(LINES.J6y); yield ask('J6p', null); yield tell(LINES[(yield ask('J7', LINES.J7)) === 'won' ? 'J7w' : 'J7r']); }
    }
    yield ask('J8p', null); yield tell(line('J8r', 'J8rb'));
  } else if (id === 'arcade') {                  // A
    if ((yield ask('A1', line('A1', 'A1b'), n ? [] : ['recommend'])) === 'recommend') { if ((yield ask('A5', LINES.A4e)) === 'two') yield tell(LINES.A5t); }
    else {
      yield tell(LINES[(yield ask('A2', line('A2', 'A2b'))) === 'five' ? 'A2f' : 'A2r']);
      let g = yield ask('A3', line('A3', 'A3b'));
      if (g !== 'easy' && (n === 0 || r() < 0.5)) { if ((yield ask('A4x', LINES.A4x)) === 'when') yield tell(LINES.A4w); g = yield ask('A3', LINES.A3, [g]); }
      if ((yield ask('A5', LINES[g === 'easy' ? 'A4e' : 'A5'])) === 'two') yield tell(LINES.A5t);
    }
    if ((yield ask('A6', null)) === 'trouble') { yield tell(LINES.A6s); yield ask('A6', null, ['trouble']); }
    yield tell(LINES.A6p); yield ask('A7', LINES.A7);
    if ((yield ask('A7r', LINES.A7r)) === 'save') yield tell(LINES.A8s); else yield ask('A8r', LINES.A8r);
    yield ask('A9p', null); yield tell(line('A9r', 'A9rb'));
  } else if (id === 'coffee') {                  // C
    yield tell(LINES[(yield ask('C1', line('C1', 'C1b'))) === 'window' ? 'C1w' : 'C1r']);
    let d = yield ask('C2', line('C2', 'C2b')); if (d === 'recommend') { yield tell(LINES.C2s); d = yield ask('C2', LINES.C2, ['recommend']); }
    if (d !== 'juice') { yield ask('C3', line('C3', 'C3b')); yield ask('C4', LINES.C4); }
    if (morning) { if ((yield ask('C5m', LINES.C5m)) === 'yes') yield ask('C5t', LINES.C5t); } else yield ask('C6', LINES.C6);
    yield tell(LINES.C6n); yield ask('C7', LINES.C7);
    if (n === 0) { const q = yield ask('C8p', null); yield tell(LINES[q === 'song' ? 'C8a' : q === 'sound' ? 'C8b' : 'C8c']); }
    else yield tell(LINES[(yield ask('C8q', LINES.C8q)) === 'down' ? 'C8d' : 'C8g']);
    yield ask('C9p', null); if ((yield ask('C9', put(LINES.C9))) === 'card') yield ask('C9c', LINES.C9c);
    yield tell(LINES.C9t); yield ask('C10p', null); yield tell(line('C10', 'C10b'));
  }
```

## Order card (`WANT`)

```ts
S3: { oolong: 'oolong tea', cola: 'cola', hiyashiame: 'hiyashiame (sweet ginger drink)', water: 'water' }, S7: { yes: 'red ginger skewer' },
J2: { hour: '1 hour', day: 'all day', watch: 'watching' }, J4: { hot: 'hot tea', cold: 'cold tea' },
A2: { thousand: '¥1,000 in coins', five: '¥1,000 in coins, ¥4,000 back' }, A7r: { keyring: 'key ring', plush: 'stuffed toy', snack: 'sweets' }, A8r: { yes: 'bag', no: 'no bag' },
C1: { counter: 'counter', table: 'table', window: 'window seat' }, C2: { coffee: 'coffee', tea: 'tea', juice: 'mixed juice' }, C3: { hot: 'hot', iced: 'iced' }, C4: { both: 'milk and sugar', milk: 'milk', sugar: 'sugar', none: 'no milk or sugar' }, C5m: { yes: 'morning set' }, C5t: { butter: 'butter', jam: 'jam' }, C6: { cheese: 'cheesecake', chocolate: 'chocolate cake' },
```

## Prices

The recorded `PRICES` (486, 540…) are convenience-store prices and would sound odd here. Suggested, needing new recordings:
- Kushikatsu: 700, 850, 980, 1100, 1250
- Coffee house: 500, 600, 650, 750, 900

## Customers' lines (three each, pick one per tap)

| Id | Who |
|---|---|
| SP1a–c | retired man in flat cap |
| SP2a–c | young painter |
| SP3a–c | market porter (Warlords) |
| JP1a–c | old master (Warlords) |
| JP2a–c | schoolboy |
| JP3a–c | taxi dispatcher |
| AP1a–c | office woman |
| AP2a–c | fishing-vest man |
| AP3a–c | college student (Warlords) |
| CP1a–c | elegant lady |
| CP2a–c | novelist (Warlords) |
| CP3a–c | off-duty nurse |

`SMALLTALK` holds one id per person today, so it needs a list. `PaintedShop.ts` shows a Warlords player's `greet` when tapped, so their three lines need to alternate with it.

## Warlords players

- `style` uses four new ids: collector, schemer, rival, counter. Suggested numbers are under `suggestedStyles`. They are untested; run them through the simulator before use.
- To use an existing style instead, change `plays` too, since it describes the new one.
- `shop` holds placeholder names. `art` and `portrait` are left out because the art is not known here.

## Words worth a gloss

- 冷やしあめ: a cold sweet ginger and malt drink, a Kansai classic. No alcohol.
- 王手飛車: a fork that attacks king and rook at once.
- 一限: first period at university.
- 〜っす, あざっした: young men's casual service speech. Fine to understand; the player's replies stay polite.
