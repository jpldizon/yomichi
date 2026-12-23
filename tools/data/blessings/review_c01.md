# Review of check_01.tsv → out_c01.tsv

- RENAMED/REJECTED rows (相変わらず, 当たり前, 当てはまる, 当てはめる, 慌ただしい, 慌てる, いつの間にか, お先に, お邪魔します, お大事に, お願いします, お待たせしました, お待ちどおさま, 爽やか, 少なくとも, 酸っぱい, すれ違う, 百科事典, ぶら下げる, 惨め, 怒鳴る): sentences rewritten with the new spelling; content kept.
- おかわり / おかえり / しーん: sentence used the old spelling (お代わり / お帰り / しいん) — respelled to match the word column.
- かわいがる: rewritten as 祖父は孫をとてもかわいがる人だった。 (dictionary form) to pass the form check.
- 怒鳴る: dropped the redundant 怒った before 怒鳴る (客が大声で店員を怒鳴りました。).
- Compound fixes (target was inside a longer word): クーラー (クーラーボックス; also wrong sense) → クーラーをつけました; コック (コック帽) → ホテルのコック; ショップ (ペットショップ); スクール (英会話スクール); スケジュール (スケジュール帳); ストップ (ドクターストップ) → 運転がストップしました; ナンバー (ナンバーワン) → 車のナンバー; ビタミン (ビタミンC); ビニール (ビニール傘) → ビニールの袋; ブラシ (歯ブラシ).
- Meaning fixes: もたれる (used 胃にもたれる; given sense is lean) → 壁にもたれた; ぼろ (idiom ぼろが出る; given sense rag) → ぼろを着た少年; そのため (used as purpose そのために; given sense "for that reason") → 大雪…そのため、電車が止まった.
- English fixes: おおざっぱ ("easygoing" → "rough-and-ready"), おかげさまで ("Thanks for asking" → "Thanks to you"), おかず (awkward "main dish with dinner").
- Previously SKIPPED, now written with HINT (rule 4): あちらこちら, あれこれ, うんと, おどかす, くるむ, こしらえる, こないだ, ご苦労様, すまない, 図々しい, ぜひとも, そのうえ, そのほか, たちまち, 殴る (neutral "hitting people is wrong"), ばからしい, ひとりでに, もしかしたら, もしかすると, やかましい, やたら, 割合に, オートメーション, サラリーマン, ダイヤグラム, ファスナー, ブラウス. Written without HINT: ダム (gloss "dumb" was a data error; used "dam"), コンセント (used "power outlet").
- HINT added to kept/OK sentences where a synonym fits: あぶる (焼く), いよいよ (やっと), ええと (えっと), お願いします (ください), お待ちどおさま (お待たせしました), おめでたい/めでたい (each other), かしこまりました (承知しました), エチケット (マナー), コンクール (大会), plus the compound-fix rows above where 予定/店/教室/エアコン/シェフ/停止/くし fit.
- Kept as SKIP: ウーマン (not used standalone).
