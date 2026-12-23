# Review c02 (check_02.tsv → out_c02.tsv)

230 rows: 152 kept, 6 OK rows fixed, 72 new (REJECTED/RENAMED/SKIPPED rewritten), 24 HINT, 1 SKIP.
All non-SKIP lines were run through a copy of build_content.span_blessing with the real furigana build; all pass the form check.

## Fixes to OK rows
- リボン: プレゼントの箱 got the furigana 箱{ばこ}. Rewrote it as プレゼントに赤いリボンをかけた。
- 三日月: the sentence was simplified. The reading problem is still there (see below).
- 光線: レーザー光線 is a compound. Changed it to 太陽の光線.
- 公衆: 公衆トイレ is a compound. Changed it to 公衆の面前で恥をかきました。
- 冠: 金の冠 got 金{かね}. Rewrote it as 頭に冠をかぶっていた.
- 出来上がる: the sentence used the "plastered/drunk" sense, which is not the given meaning. Changed it to 料理がやっと出来上がりました (HINT).

## Rewrites (REJECTED / RENAMED)
- Most rejections came from kanji runs that the build joins into one furigana group (一旦家, 三月下旬, 明日以降, 市民会館, 二分加熱, 前後左右, …), or from the target sitting inside a compound (交流会, 伝染病, 保健室, 児童館, 入社試験, 中途採用, 準備体操, 体系的, …). I separated the target from the other kanji or chose a new context.
- RENAMED words now use the new spelling (乗り換え, 交代, 人差し指, 付き合う, 代わる, ただし, よそ, 関わる, 箇所, もうかる, もうける, 先ほど, へこむ, 出入り口, そる, かみそり, 剥がす, 割り算, にわか).
- 付き合う: the old sentence had 一日, which the build reads as ついたち. Changed it to 一日中ずっと付き合いました.
- 創作 / 分類 / 加熱: I avoided している, される and しましょう after the する-noun.
- 以降: それ以降 (HINT). Number+以降 cannot be used because the kanji merge.

## Formerly SKIPPED, now written
プラットホーム, ヘリコプター, 一休み, 一昨年 (HINT: い vs お tells it apart from おととし), 乾電池, 亡くす (mild, everyday bereavement context), 交ざる, 交じる, 付近, 以後, 仮名 (the meaning is now "kana"), 休息, 何々, 便所, にわか, 信ずる, 催し, 公表, 写生, 出迎える, 初旬, 判事, 割と, 功績. Synonyms that have the same kana (混ざる, 混じる) need no HINT.

## SKIP
- 何分 (なにぶん): every context gives なんぶん or なんふん in the build. A FIX entry would break 何分 meaning "how many minutes".

## Open: furigana build gives the wrong answer kana (needs FIX entries in build_content.py)
- 三日月 → みっかつき; should be みかづき
- 先々月 → さきざきつき; should be せんせんげつ
- 出入り口 → でいりくち; should be でいりぐち
These three FIX entries are safe to add: '三日月': 'みかづき', '先々月': 'せんせんげつ', '出入り口': 'でいりぐち'. Until they are added, these blessings expect the wrong kana.
