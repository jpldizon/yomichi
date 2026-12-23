# Review c05 (check_05.tsv → out_c05.tsv)

230 rows: 167 kept, 47 fixed, 13 new, 21 HINT, 3 SKIP.

## Fixed OK rows
- 殻: 卵の殻をむく → ゆで卵の殻をむく (you peel a boiled egg; a raw one you crack).
- 水平線: dropped the redundant 海の向こうの.
- 活字: 活字離れ is a compound → 活字を読まなくなった.
- 無沙汰: English "professor" → "sensei" (先生 is not specifically a professor).
- 看病: added a comma before 一晩中看病 so the target is set off clearly.

## REJECTED rows rewritten (the target was inside a compound or in a form that isn't allowed)
標準(標準語), 標識(道路標識), 機関車(蒸気機関車, HINT 汽車), 正味(+kanji numeral), 武士(武士道, HINT 侍), 比較的(+kanji), 海洋(海洋汚染, HINT 海), 消耗(消耗品), 混合(男女混合, HINT 混ぜる), 清掃(清掃員, HINT 掃除), 測定(身体測定), 満点(点満点), 演劇(演劇部), 炊事(炊事場, HINT 料理), 父母(父母会, HINT 両親), 特売(特売日, HINT セール), 生存(生存競争), 用語(専門用語, HINT 言葉), 発売, 発射(発射台), 発電(風力発電), 皮膚(皮膚科, HINT 肌), 盆(盆休み → お盆には), 直通(直通電話).
- SKIP 歌謡: occurs almost only in compounds (歌謡曲); no natural standalone sentence.
- SKIP 漢和: cannot stand alone outside 漢和辞典.

## RENAMED rows (sentence rewritten to use the new spelling)
くし, あくび, 気をつける, くむ, しゃれ, さすが, 浮かぶ, ためる, ため息, ぬらす, なす, たく, 偏る, ずるい, 瓶詰め, とどまる (also changed 現状に → 今の会社に to make it more natural).

## Previously SKIPPED rows, now written
水曜(HINT 水曜日), 溶け込む(HINT なじむ), ようやく(HINT やっと), 激増(HINT 急増), 瀬戸物(HINT 陶器), 火口 (the listed meaning was wrong, so I used the main meaning, crater), レンガ, ものすごい(HINT すごい), 王女(HINT 姫), 現に(HINT 実際), 田んぼ, 目下 (the contrast in 目下の人 makes the reading めした clear), 目覚まし(HINT アラーム), 真っ先(HINT 最初).
- 死体 stays SKIP: sensitive topic.
