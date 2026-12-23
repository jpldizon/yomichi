# Review c06 (check_06.tsv → out_c06.tsv), 230 rows

Kept 154, fixed 60, new 16; 21 HINT, 0 SKIP.

## Renamed to kana spelling (sentence rewritten to use the new spelling)
にらむ, 知り合い, はかり, まれ, ほうき, そろばん, のり, 紙くず, 組み合わせ, じゅうたん, 編み物, しま, つながり, つながる, つなげる, まとまる, まとめる, こしょう, へそ (おへそ→へそ so it stands alone), 落とし物, まく, やかん, よみがえる, かぶせる, ふすま, 言いつける, 話しかける, 話し中, 話し合い, なぞなぞ (also 『』→「」), ろうそく (new sentence).

## Target was inside a compound, so I rewrote the sentence
- 知人宅→知人の紹介 (+HINT, 知り合い fits); 碁石→碁を打つ; 筆記用具→筆記と面接; 六等分→等分しました; 電気系統→同じ系統の色
- 統一感→白で統一しました; 綱引き→綱で岸につなぐ (+HINT, ロープ); 美容院→美容のために; 耕地面積→耕地が少ない
- 育児休業→仕事と育児を両立 (+HINT, 子育て); 自治会→学生の自治; 英和辞典→和英より英和; 西暦二〇〇〇年→西暦で書く
- 解放感→重い作業から解放しました (active form; avoided passive される); 健康診断→医者の診断; 評論家→映画の評論
- 博士課程→四年間の課程; 警備員→駅の警備; 貨物船→貨物を運ぶ列車 (+HINT); 超過料金→二キロ超過しました
- 安全第一→第一の目的 (+HINT, 一番); 複写式→書類の複写 (+HINT, コピー)
- 見慣れない / 言い出した were already allowed forms but failed the checker, so I moved them to ました forms.

## Rows marked OK that I still fixed
- 羽根: 羽根つき is a compound, so I changed it to 鳥の羽根が一枚.
- 芸能: 芸能ニュース reads as a compound, so I changed it to 伝統的な芸能 (performing arts, which matches the listed meaning).
- 自衛: 「物価が上がり、自衛のために節約」 is an odd use of the word, so I changed it to 詐欺の電話…自衛が必要.
- 祝日: 祭日 fits the same blank, so I added a HINT.
- 蒸す: rewrote the English ("Steamed buns taste better steamed" → "Meat buns taste better steamed…").

## SKIPPED rows that now have sentences (all with HINT except 統計)
祭日 (shrine festival day), 符号 (sign of an answer), 素質, 給与, 統計 (the meaning column was wrong, so I used the main meaning "statistics"), 絶えず, 続々, 総理大臣 (a neutral childhood-dream sentence, nothing political), 能率, 腰掛け, 腰掛ける, 苦心, 著す, 親類, 超す, ろうそく (kana spelling now, so it needs no HINT).
