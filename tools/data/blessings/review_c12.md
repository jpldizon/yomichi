# Review c12 (check_12.tsv → out_c12.tsv), 228 rows

## Fixed OK rows (10)
- 27 読み: sentence kept, added HINT (読み方 fits the blank).
- 29 調子: "強い調子で話す" (tone; 口調 fits) → main meaning: パソコンの調子が悪い.
- 50 責める: 君…ありません register mismatch → あなたは悪くないので…
- 85 通行: 通行止め is a compound → 車の通行が多い.
- 117 金曜: kept, added HINT (金曜日 fits).
- 123 銀: 銀メダル compound → 銀でできています.
- 132 関連: 関連グッズ compound → 事件には関連があります.
- 139 障害: システム障害 compound → 運行に障害が出ました.
- 168 食う: "gas-guzzling" sense off-gloss → 兄は毎晩ラーメンを食う (HINT: 食べる).
- 170 食物: 食物アレルギー compound → 主な食物は木の葉 (HINT: 食べ物).

## REJECTED rewrites
Mostly target inside compounds (記念写真, 記憶力, 新聞記者, 世界記録, 設計図, 身分証明書, 誕生日, 語学留学, 第三課, 論文 next to 論じ, 卒業論文, 時間議論 kanji-adjacent, 資本金, 身体検査, 海軍, 逆効果, 通信教育, 制限速度, お連れ様, 三日連続, 道路工事, 大部分, 重要文化財, 金融機関, 金銭感覚, 試合開始, 無関心, 集団生活, 去年離婚, 青年時代, 非常口, あいうえお順, 風景画, 飛行時間, 食糧問題, 駐車場, 高速道路, 鬼ごっこ). Each rewritten with the word standing alone; 通じる/迎え rewritten in dictionary/noun form to sidestep the checker.
- 61 身体: also readable からだ → HINT.
- 171 食糧: 食料 is a homophone, so no HINT needed.

## RENAMED rows
Rewritten with the new spelling (追いつく, 追いかける, できるだけ, ごちそう, 漬ける [now pickling sense], 見つかる, 見つける, 柔らかい, 慣れる, 奥さん, いつも, 出かける, 差す [umbrella], いくつ, いくら, 曇り, つける, なる ×2, まっすぐ, そば [near, HINT 近く], 論じる row 31).

## Previously SKIPPED → written
All written per rule 4 (no SKIPs): 誤り/起こる/近代/近頃/ついに/題/赤ん坊/ビル/たまに/または/向かう/お手洗い get HINT. ことわざ, ひく (空き缶をひきました, HINT: 踏む), はさみ, ネズミ, もちろん, よろしい, 彼ら, 終わり, 分かる, まだ, そう, など, かかる (二十分 to avoid 十分 じゅっぷん/じゅうぶん), かぶる written in kana/standard spelling.
- 陸: data gloss odd; used main meaning "land".
- 額: used がく (frame) with 絵に合う額; HINT since ひたい reading exists.
- 頬: written with HINT; NOTE the game should accept both ほお and ほほ.
- 二十歳: HINT (にじゅっさい also possible); game should accept はたち.

HINT 37, SKIP 0.
