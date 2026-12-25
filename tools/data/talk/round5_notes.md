# Round 5 notes

## 1. Walk-in and leaving lines

Prefixes: RE ramen, KE konbini, TE kushi, UE udon, HE teishoku, FE sweets, GE boutique. `1a` first visit, `1b`/`1c` returning, `2` left without ordering, `3` going out after ordering.

**Register, shop by shop**

- **Ramen, kushikatsu, udon:** owner-run, so natural Osaka speech. まいど and おおきに are limited to these three owners, all middle-aged or older.
- **Konbini:** standard chain Japanese, even in Osaka. Clerks do not greet you as a regular, so KE1b and KE1c are general calls, not "welcome back" lines. They also say ありがとうございました when you buy nothing (KE2).
- **Boutique:** standard shop keigo.
- **Teishoku:** polite, with a light Osaka touch (来てくれはった, 気ぃつけて).
- **Sweets:** polite standard Japanese with no dialect.

**Worth a gloss**

- RE1a 買うて is read こうて: Osaka for 買って.
- RE2 また頼んますわ: literally "I'm counting on you again". Gruff, friendly and local. A learner should understand it, not say it.
- RE3 まいど is said on the way out as well as on the way in.

**For the code**

- **Double greetings.** R1a, R1b, K1, T1, U1, F1 and G1 already open with いらっしゃい(ませ), so it is heard at the door and again at the counter. That happens in real shops, but to avoid it, cut the opening greeting from those seven lines (they need new audio). Nothing else in them changes.
- **HE1a** has the same text as H1, which no conversation uses at the moment.
- **GE3 and `served`.** `visit('boutique')` also finishes normally when the player only looks or decides not to buy, so GE3 plays then too. It is worded to fit both.
- **KE3** sounds most natural in the other clerk's voice, as you reach the door. It is close to K7 on purpose: that echo is what you hear.
- `DOOR` needs the seven new prefixes, and line 3 needs its own function next to `partingLine`.

## 2. Street calls

| Id | Who | Where it fits |
|---|---|---|
| DO1 | loud woman or man | kushikatsu shop |
| DO2 | young staff | izakaya or any sit-down restaurant |
| DO3 | stall staff | takoyaki stand |
| DO4 | any staff | ramen, udon or a counter shop |

Keep the speaker at their own door, calling to everyone. Osaka City's ordinance FAQ says calling いらっしゃい widely from the shop front is not touting, but picking out one passer-by and inviting them is. So nobody should follow the player or call to them personally.
Source: https://www.city.osaka.lg.jp/shimin/cmsfiles/contents/0000455/455432/291017QA.pdf

## 3. Shrine teacher: 辻先生 (Tsuji-sensei)

辻 is a common surname in Kansai, and none of the eight existing keepers has it. 特等席 and 開演 are nods to her years as a hall usher.

**Lines a keeper says today (only two)**

| Where | Current line | Her version |
|---|---|---|
| `KEEPERS[...].greet`, shown by `shrineMenu.ts` | one per region | KN1 |
| `Town.ts`, outside the shrine | 練習しましょう！ (shared by every town) | KN2 |

KN1b, KN1c and KN2b are optional extras, so her greeting can vary.

**Shared, no change needed**

- `shrineMenu.ts` buttons and labels (御札を作る, おさらい, 町の御札, 失礼します, 完成, 乾かし中, まだ) are interface text or the player's words.
- `workshop.ts` has no line spoken by a keeper. Its step names, 御札, 祈り and 一筆入魂 are labels, and its feedback is in English.

**What the code must change**

- `keeperOf(town)` picks by region, so Shinsekai gets 武田先生. It needs a per-town override.
- `Town.ts` fixes the image (`keeper-takeda`), the voice (`vv-aoyama`) and the line for every town. All three need to follow the keeper.

## 4. Boss: 百々目鬼

- **What is Sekien's:** a woman born with long arms who kept stealing money, until bird's eyes (鳥目, a nickname for holed coins) grew on her arms. The book is 今昔画図続百鬼.
- **What is ours:** the glowing golden bulbs, the link to Shinsekai, and all her lines.
- **Uncertain:** the creature seems to appear only in Sekien's book and may be his own invention built on a pun, so avoid calling it an old local legend. A demon-slaying legend in Utsunomiya (百目鬼) is similar but separate.
- **Reading:** どどめき is common; とどめき and どうめき are also seen. Keep どどめき throughout.
- **Voice:** a woman, sharp and teasing, unlike the old lantern. She says うち for "I".
- Use: DB1 on appearing, DB2 before the last stage, DB2b on a wrong answer there, DB3 when beaten.

Sources: https://hyakumonogatari.com/2014/03/19/todomeki-the-hundreds-of-eyes-demon/ and https://en.wikipedia.org/wiki/Dodomeki

## 5. Four yokai

`attacks` uses the code's keys: ember (light), sweep (heavy), false (fake-out), blackout (darkness). All sixteen attack names are invented for the game.

| Yokai | Checked | Careful with |
|---|---|---|
| 河童 | dish of water, sumo, cucumbers | old stories also have it drowning people; left out |
| 唐傘お化け | one eye and one leg in pictures from the Edo period on | no real folk tales behind it; "old objects gain a spirit" is a popular explanation without a confirmed old source, so it is not claimed |
| 化け狸 | changing shape, belly drumming | the leaf on its head and "tanuki fire" were not in the source checked, so neither is used |
| 猫又 | old cat, split tail | the split-tail explanation of the name is disputed; older tales also have a wild mountain beast of the same name |

Sources: https://www.worldhistory.org/Kappa/, https://en.wikipedia.org/wiki/Kasa-obake, https://en.wikipedia.org/wiki/Bake-danuki, https://en.wikipedia.org/wiki/Nekomata

None of the four is tied to Dōtonbori or Shinsekai in the sources checked. Placing them there is a game choice.
