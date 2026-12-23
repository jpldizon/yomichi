# Review c07 (check_07.tsv → out_c07.tsv)

230 rows: 146 kept, 51 fixed, 33 new (from SKIPPED), 40 HINT, 0 SKIP.

## New sentences (previously SKIPPED)
Written per rule 4, with HINT where a synonym fits: 近々, 近寄る, どける, 酌む (used in the main modern sense, "take into account"), 重たい, めいめい, 随筆, 順々, 題名, 驚かす, あるいは, あんまり, いえ, おまえ, おや, およそ, お昼, かわいらしい, これら, しゃべる, すなわち, そこで, だけど, だって, ですから, ところが, どうか, やがて, やや, アイスクリーム. Also: 関東 (an ordinary region name, not sensitive; no HINT needed) and おめでとう (now in kana).
- インク appears twice (the RENAMED-from-インキ row and an OK row). I gave the first one a different sentence (プリンターのインクが切れました。). **This is a duplicate entry; the pipeline should probably drop one.**

## Fixes
- Target was inside a compound, so I rewrote it: 送別(会), 全速力, 造船業, 重役出勤, 金魚すくい, 水鉄砲, 映画鑑賞, 閉会式, 間接的, 事故防止, 限度額, 全校集会, 電力不足, 食器棚, 食塩水, 高度一万, 高等教育, 真っ逆さま, 通路側, 附属高校, 卒業アルバム.
- The automatic check missed these compounds: 防犯ブザー, 重量オーバー, 連合チーム, 高層ビル, ありとあらゆる. I rewrote them so the target stands alone.
- RENAMED rows rewritten in the new spelling: 近づける, 逆さま, はう, 通りかかる, それる, くぎ, さび, さびる, こぼれる, 間もなく, 日差し, 付属, 面倒くさい, ききん, あくまで, 素敵.
- Wrong meaning used: のろい (the old sentence was 鈍い痛み, meaning "dull"; now 動きがのろい, "slow") and ばったり (the old sentence meant "collapse"; now ばったり会う, "run into").
- REJECTED for an unclear reason, so I rewrote them to be safe: 通用 (now 〜でも通用する), 重体, 開通.
- Naturalness: 載せる (来月号の雑誌 → 雑誌の来月号), 逆さ (逆さから → 逆さに), こんにちは (〜と言いました → 〜とあいさつしました), ますます (formal speech set phrase → simpler sentence).
- English: 遠足 ("my elementary school is going" → "on our elementary school field trip").
- HINT added to 跳ねる (跳ぶ fits), 逆さ/逆さま (each fits the other's blank), 速力, 重量, 鉄砲, 鑑賞, 限度, 食塩, のろい.
