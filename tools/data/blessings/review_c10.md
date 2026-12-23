# review_c10 — check_10.tsv (230 rows)

Result: 141 kept, 12 OK rows fixed, 75 new sentences (REJECTED/RENAMED/SKIPPED rewritten), 43 HINT, 2 SKIP.
All non-SKIP lines were checked with the build's tokenizer span match (fugashi/unidic). Every line has a span, 8–28 chars, and ends in 。/？.

## OK rows fixed
- 役: 役に立つ is an idiom, not "role" → 学校の劇で、王様の役をしました。
- 後者: 案が好き sounds odd → 後者がいいと思います。
- 必死: 必死な顔 is awkward → 必死に走りました。
- 微笑む: 笑いました fits equally → HINT.
- 技師: レントゲン技師 is a compound → 機械の技師として…; HINT (エンジニア).
- 招く: "invites misunderstanding" is figurative; use the literal "invite" → 先生を結婚式に招きました。HINT (呼ぶ).
- 描く: えがく/かく both readable → HINT (kept the sentence).
- 文句: 文句なし is an idiom → 料理に文句を言います。
- 昼食: 昼食付き is a compound → みんなで昼食をとりました。HINT.
- 模様: 模様替え is a compound → 花の模様があります。HINT (柄).
- 比較: 比べました fits equally → HINT.
- 流行: はやりました fits equally → HINT.

## Rewrites (REJECTED, target was inside a compound)
座席(番号), 建設(計画), (銀行)強盗, 心理(学), 急速(充電), 恋人(同士), 恐怖(症), 恩(返し), 想像(力), 意思(表示), 感情(的), 成人(式), 掲示(板), 支給 (全額支給), 救助(隊), (家庭)教師, 文字(化け), 方向(音痴), (一人)旅, 日常(会話), 日曜(日), 時刻(表), 暗記 (百個暗記), 暮れ, (何)曜日, 最低(気温), 最終(電車), (切り)株, 横断(歩道), (交通)機関, 歓迎(会), (横断)歩道, 死亡(率), 氏(名), (最高)気温, (生活)水準, 永久(歯), (大気)汚染, 海外(旅行), 消防(車), 温暖(化). Each now uses the word alone. HINT where a synonym fits (席, 工事, 泥棒, 気持ち, 彼氏/彼女, 先生, 字, 方, 旅行, 時間, 最後, レベル, 永遠, 助け, 亡くなる, さん).
- 応じる: the conjugated 応じました is read with lemma 応ずる by the tokenizer, so it never matches → dictionary form: 質問に応じることにしました。
- 気に入る: a multi-token word only matches the exact spelling, so 気に入りました failed → 気に入ると思います。
- 暗記/温暖: kept clear of the neighboring nouns 全部 and 一年中.

## RENAMED
したがって (now "therefore", HINT), いとこ ×2 (kana), いたずら, 喜び, つかむ, 支払い, 離れる, 空き, さらに, めったに, 気づく, ある (a certain → ある日), せい (寝不足のせいで), ごく (ごく一部, HINT), よす (よすことにしました, HINT).

## Previously SKIPPED, now written
張る (池に氷が張りました: no synonym), 強力 (強力な薬), 当時, 徐々に, 急激, 恐ろしい, 我々, 手品, 支払う, 故郷 (こきょう/ふるさと: HINT shows こ), 書物, 有能, 札 (お札 in a wallet makes the reading さつ; HINT), 案, 様々, 方々. All of these have HINT except 張る and 強力.

## SKIP (2)
- 弾: a weapons topic, and the kanji alone is easily read だん or mixed up with 玉/球.
- 性: alone it mainly means sex; the gender sense lives in compounds (性別, 女性).

## Notes
- いとこ appears twice (from 従兄弟 and from 従姉妹). Both lines have different sentences. The build uses the first one.
- 氏 is written as an honorific after a name (田中氏). If the form check treats name+氏 as a compound, this row may be rejected again.
