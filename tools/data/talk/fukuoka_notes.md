# Fukuoka (Nakasu & Hakata, town `nakasu`)

Files: `fukuoka_talk.json` (`lines`, `replies`), `fukuoka_players.json`, `fukuoka_misc.json`.

## Prefixes

| Shop (TalkId) | Lines | Door | Customers |
|---|---|---|---|
| yatai | YT | YTE | YP1 office worker, YP2 fisherman, YP3 retired hostess |
| hakata | HR | HRE | HP1 festival man, HP2 courier, HP3 grandmother |
| market | MC | MCE | MP1 auction woman, MP2 crane operator |
| nightramen | NR | NRE | NP1 cabaret performer, NP2 ramen critic |
| dolls | HD | HDE | DP1 tourist, DP2 collector |
| motsunabe | MN | MNE | LP1 wrestler, LP2 trumpeter, LP3 office worker |

Each customer has a, b and c. Door lines: E1a first visit, E1b/E1c later, E2 left without ordering, E3 after ordering. Boss: MB. None clash with `shopTalk.json` or `rail.json`.

## Order per shop

1. **yatai:** YT1 → YT2 → YT2r / YT2h → YT3 → [recommend: YT3r] → [oden: YT4 → YT4k if pointing] → first visit YT5 → YT5a / YT5j, later YT5b → YT5c → YT6o / YT6y / YT6m → YT7 → [yes: YT7y] → [half the time: YT8] → YT9p → YT9 → [card: YT9c] → YT9t → YT10p → YT10.
2. **hakata** (ticket already bought): HR1 → HR2 → HR2r → [first visit: HR4] → HR3 → HR5p → [extra noodles: HR6 → HR6m → HR6b for a bill → HR6r → HR7 → HR7t / HR7o → HR8p] → HR9.
3. **market:** MC1p (you speak first) → MC1a / f / m / n → MC2 → [water: MC2w] → MC3 → MC4p → [MC4q] → MC4r → MC5 → MC5r → MC6p → MC6 → [again: MC6x] → MC7 → MC7t / MC7k → MC8p → MC8. At MC6 only what you really ate is offered.
4. **nightramen:** NR1 → [how: NR1h] → the slip, NRF1 to NRF5 → NR2p → NR2 → NR2t → NR3 → [change: NR3g / NR3k] → NR4 → NR5 → NR5y / NR5s → NR6p → NR6 → [card: NR6c → NR6t] or NR6m → NR7p → NR7.
5. **dolls:** HD1 → [how long: HD1t] → **look:** HD1l → HD1m → HD1q → [price: HD1p] → HD1z and out, or buy → HD9. **Paint:** HD2 → [easy: HD2e] → HD3 → HD4 → [HD4b] → HD5 → HD5r → HD6 → [HD6s] → HD7 → HD8 → [HD8l] → HD9. Then HD9w / HD9a → [posting: HD9s] → HD10 or HD10b → [card: HD10c] or HD10t → HD11p → HD11.
6. **motsunabe:** MN1 → MN1y / MN1n → MN3 → [MN3k] → MN4 → MN5 → [MN5r] → party of two MN6d, three MN6t, alone MN6 → [MN6h] → MN6d / MN6s → MN7 → [MN7w] → MN8 → MN9 → MN9c / z / n → MN10p → MN10 → [card: MN10c] or MN10t → MN11p → MN11.

## Code

Tested with 12,000 random visits per shop: every conversation line and reply is reached, with no dead ends and no unfilled placeholders. Only NRF and NRF0 (the slip's title and instruction) are not in the flow; they are for the form panel.

```ts
  // n = visitsDone(id) before this visit; sum(s, yen) fills {円} with a price worked out from the order
  } else if (id === 'yatai') {                   // YT
    yield ask('YT1', LINES[n ? 'YT1b' : 'YT1']);
    yield tell(LINES[(yield ask('YT2', line('YT2', 'YT2b'))) === 'hottea' ? 'YT2h' : 'YT2r']);
    let f = yield ask('YT3', LINES[n ? 'YT3b' : 'YT3']); if (f === 'recommend') f = yield ask('YT3', LINES.YT3r, ['recommend']);
    if (f === 'oden' && (yield ask('YT4', LINES.YT4)) === 'point') yield tell(LINES.YT4k);
    if (n === 0) yield tell(LINES[(yield ask('YT5', LINES.YT5)).startsWith('abroad') ? 'YT5a' : 'YT5j']);
    else { yield ask('YT5b', LINES.YT5b); yield tell(LINES.YT5c); }
    yield ask('YT6', LINES[f === 'oden' ? 'YT6o' : f === 'yakiramen' ? 'YT6y' : 'YT6m']);
    if ((yield ask('YT7', line('YT7', 'YT7b'))) === 'yes') yield tell(LINES.YT7y);
    if (r() < 0.5) yield ask('YT8', LINES.YT8);
    yield ask('YT9p', null); if ((yield ask('YT9', put(line('YT9', 'YT9b')))) === 'card') yield ask('YT9c', LINES.YT9c);
    yield tell(LINES.YT9t); yield ask('YT10p', null); yield tell(line('YT10', 'YT10b'));
  } else if (id === 'hakata') {                  // HR
    yield tell(line('HR1', 'HR1b')); yield ask('HR2', line('HR2', 'HR2b')); yield tell(LINES.HR2r);
    if (n === 0) yield tell(LINES.HR4);
    yield ask('HR3', line('HR3', 'HR3b'));
    if ((yield ask('HR5p', null)) === 'kaedama') {
      yield ask('HR6', LINES.HR6); if ((yield ask('HR6m', LINES.HR6m)) === 'bill') yield tell(LINES.HR6b);
      yield tell(LINES.HR6r); yield tell(LINES[(yield ask('HR7', LINES.HR7)) === 'thin' ? 'HR7t' : 'HR7o']); yield ask('HR8p', null);
    }
    yield tell(line('HR9', 'HR9b'));
  } else if (id === 'market') {                  // MC
    const o = yield ask('MC1p', null); yield tell(LINES[{ ramen: 'MC1a', firm: 'MC1f', meat: 'MC1m', negi: 'MC1n' }[o]!]);
    if ((yield ask('MC2', LINES[n ? 'MC2b' : 'MC2'])) === 'water') yield tell(LINES.MC2w);
    yield ask('MC3', line('MC3', 'MC3b'));
    const k = yield ask('MC4p', null); if (k === 'kaedama') yield ask('MC4q', LINES.MC4q); if (k !== 'done') yield tell(LINES.MC4r);
    yield ask('MC5', line('MC5', 'MC5b')); yield tell(LINES.MC5r); yield ask('MC6p', null);
    const ate = (o === 'meat' ? 'meat' : 'ramen') + (k === 'done' ? '' : 'k'), not = ['ramen', 'ramenk', 'meat', 'meatk'].filter(x => x !== ate);      // only what you really ate
    if ((yield ask('MC6', LINES.MC6, not)) === 'again') yield ask('MC6', LINES.MC6x, [...not, 'again']);
    yield tell(LINES[(yield ask('MC7', sum(line('MC7', 'MC7b'), 650 + (o === 'meat' ? 200 : 0) + (k === 'done' ? 0 : 150)))) === 'big' ? 'MC7k' : 'MC7t']);
    yield ask('MC8p', null); yield tell(line('MC8', 'MC8b'));
  } else if (id === 'nightramen') {              // NR
    if ((yield ask('NR1', line('NR1', 'NR1b'))) === 'how') yield tell(LINES.NR1h);
    // the slip: five questions, or one form panel (title NRF, instruction NRF0) that hands back the same five answers
    const slip: string[] = []; for (const q of ['NRF1', 'NRF2', 'NRF3', 'NRF4', 'NRF5']) slip.push(yield ask(q, LINES[q]));
    yield ask('NR2p', null); yield tell(LINES.NR2);
    const row = (i: number) => REPLIES[`NRF${i + 1}`].find(o => o.means === slip[i])!;
    yield tell(['味', '脂', '蒜', '葱', '麺'].reduce((s, h, i) => ({ ja: s.ja.replace(`{${h}}`, row(i).ja), en: s.en.replace(`{${h}}`, row(i).en) }), LINES.NR2t));
    const c = yield ask('NR3', line('NR3', 'NR3b'), [...(slip[2] === 'none' ? ['nogarlic'] : []), ...(slip[4] === 'kata' ? ['kata'] : [])]);
    if (c !== 'yes') yield tell(LINES[c === 'kata' ? 'NR3k' : 'NR3g']);
    yield ask('NR4', line('NR4', 'NR4b')); yield tell(LINES[(yield ask('NR5', line('NR5', 'NR5b'))) === 'strong' ? 'NR5s' : 'NR5y']);
    yield ask('NR6p', null); if ((yield ask('NR6', put(LINES.NR6))) === 'card') { yield ask('NR6c', LINES.NR6c); yield tell(LINES.NR6t); } else yield tell(LINES.NR6m);
    yield ask('NR7p', null); yield tell(line('NR7', 'NR7b'));
  } else if (id === 'dolls') {                   // HD
    let w = yield ask('HD1', LINES[n ? 'HD1b' : 'HD1']); if (w === 'howlong') w = yield ask('HD1', LINES.HD1t, ['howlong']);
    const paint = w === 'paint';
    if (!paint) {
      yield tell(LINES.HD1l); yield tell(LINES.HD1m);
      if ((yield ask('HD1q', LINES.HD1q)) === 'none' || (yield ask('HD1p', LINES.HD1p)) === 'think') { yield tell(LINES.HD1z); return; }
    } else {
      if ((yield ask('HD2', LINES[n ? 'HD2b' : 'HD2'], ['daruma'])) === 'easy') yield ask('HD2', LINES.HD2e, ['easy']);
      yield ask('HD3', LINES.HD3); if ((yield ask('HD4', LINES.HD4)) === 'brush') yield tell(LINES.HD4b);
      yield ask('HD5', LINES.HD5); yield tell(LINES.HD5r);
      if ((yield ask('HD6', LINES.HD6)) === 'shake') yield tell(LINES.HD6s);
      yield ask('HD7', line('HD7', 'HD7b')); if ((yield ask('HD8', LINES.HD8)) === 'look') yield tell(LINES.HD8l);
    }
    const s = yield ask('HD9', LINES.HD9); yield tell(LINES[s === 'abroad' ? 'HD9a' : 'HD9w']); if (s !== 'take') yield tell(LINES.HD9s);
    if ((yield ask('HD10', paint ? put(LINES.HD10) : LINES.HD10b)) === 'card') yield ask('HD10c', LINES.HD10c); else yield tell(LINES.HD10t);
    yield ask('HD11p', null, paint ? [] : ['fun']); yield tell(line('HD11', 'HD11b'));
  } else if (id === 'motsunabe') {               // MN
    const booked = (yield ask('MN1', line('MN1', 'MN1b'))) === 'yes', party = yield ask('MN2', LINES[booked ? 'MN1y' : 'MN1n']);
    if ((yield ask('MN3', LINES.MN3)) === 'where') yield tell(LINES.MN3k);
    yield ask('MN4', LINES.MN4);
    if ((yield ask('MN5', line('MN5', 'MN5b'))) === 'recommend') yield ask('MN5', LINES.MN5r, ['recommend']);
    if (party === 'three') yield tell(LINES.MN6t);
    else if (party === 'two') yield tell(LINES.MN6d);
    else {
      let p = yield ask('MN6', LINES.MN6); if (p === 'alone') p = yield ask('MN6', LINES.MN6h, ['alone']);
      yield tell(LINES[p === 'half' ? 'MN6s' : 'MN6d']);
    }
    if ((yield ask('MN7', LINES.MN7)) === 'long') yield tell(LINES.MN7w);
    yield ask('MN8', line('MN8', 'MN8b'));
    const e = yield ask('MN9', line('MN9', 'MN9b')); yield tell(LINES[e === 'champon' ? 'MN9c' : e === 'zosui' ? 'MN9z' : 'MN9n']);
    yield ask('MN10p', null); if ((yield ask('MN10', put(LINES.MN10))) === 'card') yield ask('MN10c', LINES.MN10c); else yield tell(LINES.MN10t);
    yield ask('MN11p', null); yield tell(line('MN11', 'MN11b'));
```

New helper: `const sum = (s: Said, y: number | string): Said => ({ ja: s.ja.replace('{円}', String(y)), en: s.en.replace('{円}', String(y)) });`

`DOOR`: `yatai: 'YTE', hakata: 'HRE', market: 'MCE', nightramen: 'NRE', dolls: 'HDE', motsunabe: 'MNE'`

`WANT`:

```ts
YT2: { oolong: 'oolong tea', cola: 'cola', orange: 'orange juice', hottea: 'hot tea' }, YT3: { yakiramen: 'fried ramen', mentai: 'mentaiko omelette' }, YT4: { point: 'daikon and gyoza-maki', daikon: 'daikon and egg', suji: 'beef tendon and fried tofu' }, YT7: { yes: '2 yakitori' },
HR2: { barikata: 'extra firm', kata: 'firm', futsu: 'regular', yawa: 'soft', harigane: 'wire-hard' }, HR5p: { kaedama: 'extra noodles' },
MC1p: { ramen: 'ramen', firm: 'ramen, firm', meat: 'ramen with extra pork', negi: 'ramen, extra green onions' }, MC4p: { kaedama: 'extra noodles', kaedamaf: 'extra noodles, firm' },
NRF1: { light: 'light flavor', normal: 'regular flavor', strong: 'strong flavor' }, NRF2: { light: 'light', normal: 'regular richness', rich: 'rich', extra: 'extra rich' }, NRF3: { none: 'no garlic', little: 'a little garlic', normal: 'garlic', extra: 'extra garlic' }, NRF4: { none: 'no green onions', normal: 'green onions', extra: 'extra green onions' }, NRF5: { barikata: 'extra firm', kata: 'firm', futsu: 'regular noodles', yawa: 'soft' }, NR3: { nogarlic: 'change: no garlic', kata: 'change: firm' },
HD2: { rikishi: 'sumo wrestler', maiko: 'maiko', kuroda: 'Kuroda samurai', daruma: 'daruma' }, HD1p: { buy: 'maiko doll' }, HD9: { take: 'take home', post: 'send home', abroad: 'send overseas' },
MN4: { oolong: 'oolong tea', ginger: 'ginger ale', orange: 'orange juice', hottea: 'hot tea' }, MN5: { shoyu: 'soy sauce', miso: 'miso', shio: 'salt' }, MN9: { champon: 'champon noodles', zosui: 'rice porridge' },
```

## Prices (my suggestions; need recordings)

- yatai 1500, 1800, 2100, 2400
- market 650, 800, 850, 1000, worked out in the code from the order
- nightramen 950, 1050, 1200
- dolls 2500, 3000, 3500 (the maiko doll is fixed at 12,000 in HD1p and HD10b)
- motsunabe 4200, 4800, 5400. One portion should cost less.

## Voices

- **Dolls has two speakers.** HD1m, HD6, HD6s and HD7 are the old master. All other lines are the apprentice.
- **NR2t** has 576 combinations. Record it in pieces, or show it as text only. Its placeholders are {味}, {脂}, {蒜}, {葱}, {麺}; fill them before parsing furigana.
- **NRF1 to NRF5** are printed labels. Don't voice them.

## The order slip

`slip` in `fukuoka_misc.json` has the full form. Filling in a slip like this is best known from the chain Ichiran, whose form has seven rows including chashu and a red sauce. Ours has five rows and its own title; keep the page design different as well.

## Shop names

All six are natural Japanese. My searches for each name brought up no well-known business, but I read only result titles, and small shops may share a name. つくし also suggests 筑紫, the old name for the area.

## Players, teacher, spirits, boss

- **Players:** courier (easy, reckless), collector (medium, careful), auction woman (medium-hard, brawler), retired hostess (hard, hunter). All use existing styles. `art` and `portrait` are left out. 競り人 is a general word for an auctioneer.
- **Teacher:** 田中先生 is shared by all of Kyushu. Put the Hakata greet and call in `TOWN_KEEPERS` for `nakasu`, so he doesn't speak Hakata-ben elsewhere. His current greeting is also fine.
- **塗壁:** the beast is in an Edo scroll; the Fukuoka stories are about an invisible wall. Scholars doubt they are the same being, so the sentence says only that they share a name.
- **山童:** sumo, helping with timber and rice balls are in the source. The single eye appears only in some versions.
- **人魚:** 1222, the burial and the net are supported by the sources below. The 147 m (81 ken) is one account of several. Ryuguji took its name afterwards.
- Attack names, the stolen light and all speeches are invented. MB lines use court-style speech (わらわ, たもれ), which a learner should not copy.

Sources: https://www.city.fukuoka.lg.jp/hakataku/t-shinko/luw/ryuguji.html, https://www.crossroadfukuoka.jp/spot/16479, https://www.walkerplus.com/article/120122/, https://bakemono.lib.byu.edu/yokai/nurikabe, https://en.wikipedia.org/wiki/Yamawaro

## Places

那珂川通り is the real official nickname of the riverside street, from Nakajima Park to Seiryu Park: https://www.city.fukuoka.lg.jp/hakataku/t-shinko/shisei/hakatadouroaisyou/map-3.html. 国体道路 is read こくたいどうろ on the city's list (https://www.city.fukuoka.lg.jp/doro-gesuido/dorokanri/hp/004.html). The other readings are from my own knowledge.

## Rail

Prefixes: SM machine, SG gate, SP platform, SB board, SO on board, SC conductor, SH ekiben kiosk, SS someone in your seat, SR reclining, FK subway, READ2 station names. Replies are under `railReplies`.

- **Kiosk:** SH_1 → [recommend: SH_1r → SH_1 again] → SH_2 → SH_3 → SH_4 → SH_5.
- **Seat:** SS_0p → SS_1 → SS_2.
- **Reclining:** the person in front asks SR_1 → SR_1y / SR_1n. You ask with SR_2p → SR_2.
- **Subway:** from Hakata, take the train for 姪浜: 祇園, then 中洲川端.

**Confirmed**

- SO_WELCOME, the "を出ますと、次は" pattern and まもなく: https://denden-lab.com/sanyo-shinkansen-nozomi-announcement/. That recording also stops at 姫路, which I left out. The transfer list in SO_END is from the same page, which says 地下鉄線, not 空港線.
- FK_NEXT_ lines: the subway's own list, June 2026: https://subway.city.fukuoka.lg.jp/subway/about/pdf/joho/joho_data03.pdf
- FK_DEST_: https://denden-lab.com/fukuoka-city-subway-airport-line-announcement/
- SP_ARR, based on a pre-2020 pattern with the newer safety wording: https://yatatetsu.hatenablog.com/entry/20200815/1597438848. The real one adds the track number, time and train number.
- 乗車券も買う on JR West machines: https://okwave.jp/qa/q9938899.html

**Not confirmed (my own knowledge)**

- All other machine and gate text, the boards, SP_NOW, SP_DOOR, SP_DEP, SO_TIDY, SO_NEXT_kobe, FK_ARR_, FK_DOOR.
- FK_SIGN_M is a short form. One listing gives 天神・姪浜・筑前前原・西唐津方面 (https://dic.nicovideo.jp/t/a/%E5%8D%9A%E5%A4%9A%E9%A7%85). I saw no photo of the sign.
- A visitor reported that recorded departure announcements at Shin-Osaka have been in English only since 2020, with staff sometimes adding Japanese (https://4travel.jp/dm_shisetsu_tips/13946335). SP_DEP is best as a staff voice.
- Conductors often skip the check if your seat was sold as reserved, so SC_1 need not always happen.
- Nozomi can be all-reserved in peak seasons such as New Year. Check before offering 自由席 on a holiday date.

## Hakata-ben

Strongest in the yatai owner, canteen cook, fisherman, festival man, grandmother and auction woman; light in the ramen cook, hostess, courier and doll master. Written from my own knowledge, with one grammar page for reference (https://xn--9krs7kstf.com/tokucho/), which notes that many younger people don't use ばい and たい. A Hakata native should read YT, MC and HP before release, especially よかかいな, 腹、太うなったか and また来い.
