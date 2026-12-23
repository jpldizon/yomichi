# Review c09 (check_09.tsv → out_c09.tsv)

230 rows: 146 kept, 8 OK rows fixed, 73 new/rewritten, 32 HINT, 3 SKIP.

## Fixed OK rows
- 7 勝ち: 早い者勝ち is a set compound → 三対一で私たちの勝ちでした。
- 43 同一, 46 同様, 55 周囲: kept the sentence, added HINT (同じ / 周り would fit too).
- 49 吐く: the old sentence used "exhale"; the meaning given is vomit → 船に酔って、何度も吐きました。
- 64 品: 品がある is read ひん, but this row is しな → お礼の品を送りました。
- 118 多少: 金額の多少 is the "amount" sense, not "a little" → 英語なら多少話せます。 + HINT.
- 142 女子: 女子サッカー was a compound → このクラスには、女子が二十人います。

## REJECTED rewrites (the target was inside a compound or in a form that isn't allowed)
勤め先, 包み紙, 医師免許, 医療費, 十単位, 印刷会社, 友人代表, 合計金額, 深呼吸, 命令形, 商品(新商品), 団体料金, 図書室, 国家試験, 土曜日, 地下鉄, 基本的, 五重塔, 外交官, 外出中, 夫人(社長夫人), 三人姉妹, 図書委員, 婦人服, 学習者 (I also avoided ～ている), 経済学者, 完全予約制, 定期券, 温泉宿, 犬小屋, 少女漫画, 少年野球, 向こう岸, 年中無休, 80年代, 年間休日, 幸福度: all rewritten so the word stands alone.
- 59/60 命じる and 150 婚約 were already in allowed forms. I rewrote them anyway, and row 60 got a different sentence from row 59. The 命ずる row is now spelled 命じる.
- 166 定期: in the new sentence 定期 means "commuter pass" (the everyday short form of 定期券). This is the most natural way to use the word alone.

## RENAMED (rewritten with the kana spelling)
ほえる, せき, うわさ (74 still used 噂), いや (HINT), うがい, よる (天気によります), ほこり, よろしく, むしろ, もっとも, 年寄り (お年寄り), ただ (free of charge, HINT).

## SKIPPED → written now (rule 4, HINT where a synonym fits)
勘定, 務め, 単なる, 単に, 及ぼす, 名, 哀れ, 大半, 大部分, 奇妙, 妙, 容易, 少しも, 居間, 常に, 年月 (としつき/ねんげつ, HINT) all got HINT.
- 博士: written in the はかせ context (まるで博士).
- 大家: the given meaning, landlord (おおや), was usable after all.
- 対: written as versus (日本対ブラジル).
- 局: written as broadcasting station.
- 州: written as state.
- 図書: written for library signage, with HINT.
- 国家: HINT.

## Still SKIP
- 原 (はら): not used alone in modern Japanese.
- 句: rare outside compounds.
- 大戦: used only in the names of the world wars.
