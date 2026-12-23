# Review c08 (check_08.tsv → out_c08.tsv), 2026-12-23

230 rows: 151 kept, 58 fixed, 18 new (status included SKIPPED, incl. renamed+skipped rows), 27 HINT, 3 SKIP.

## Fixed: target was inside a compound (OK rows the form check missed)
オフィス (オフィス街), コード (QRコード), ジュース (オレンジジュース), センター (文化センター), ダンス (ダンス部),
デモ (デモ版), トップ (学年トップ), ドラマ (テレビドラマ), バッグ (エコバッグ), ビデオ (ビデオ通話),
ブレーキ (急ブレーキ), ママ (ママ友), マーケット (フリーマーケット; HINT: 市場), グランド (グランドピアノ → sports field, HINT: 運動場),
不正 (不正アクセス), 住宅 (住宅ローン), 刑事 (刑事ドラマ), 一時 (一時停止). All rewritten so the word stands alone.

## Fixed: level / naturalness
クリーム (乾燥 is above N3), スタイル (独特 is above N3).

## Rewritten REJECTED rows (compound or form)
一人一人, 一体, 不平 (不平不満; HINT 文句), 不幸 (不幸中の幸い), 世紀 (八世紀 → 世紀の大発見), 中央 (中央口; HINT 真ん中),
中学 (中学生), 主婦 (専業主婦), 主要 (主要都市; HINT 主な), 交際 (交際費), 人工 (人工知能), 人物 (登場人物; HINT),
人間 (人間関係; HINT 人), 企業 (大企業; HINT 会社), 会員 (会員登録), 伝統 (伝統的), 位置 (位置情報; HINT 場所),
使用 (使用中), 便 (船便 → 次の便), 係 (生き物係), 信用 (信用審査; HINT), 信頼 (信頼関係; HINT), 個人 (個人情報),
値 (値下げ; HINT 値段), 入場 (入場料), 全体 (全体的), 全国 (全国大会), 典型 (典型的; HINT), 出版 (出版社),
列車 (夜行列車; HINT 電車), 制度 (年金制度), 券 (食券; HINT チケット), 前進 (一歩前進; HINT 進展).
Avoided kanji directly next to the target in rewrites (e.g. 何で、 / 何とか、) in case the checker treats that as a compound.

## RENAMED rows: rewritten with the new spelling
人混み, いつか, わずか, うさぎ, 出会い (from 出合い), 下ろす, ふと, しまい (しまいには; HINT 最後), しまう, しまった, たまたま (HINT 偶然), 備える (備えることは — te-form avoided).

## Previously SKIPPED, now written
ヨーロッパ (proper noun is not a skip reason), 一家, 一度に, 万一, 上等, 予期 (予期した通り), 人気 (listed meaning popularity is correct; にんき),
会合, 何で, 何とか, 再び — all with HINT except ヨーロッパ and 人気.

## SKIP
カー (only in compounds), ド (prefix; listed meaning wrong), 具体 (only in compounds: 具体的/具体例).

## Kept as-is, noted
一切れ (切れ as counter, passed form check), 十の位 (位=くらい), 今に見ていろ / 仏の顔も三度まで (set phrases, natural).
Validated: all non-SKIP lines tokenize with the target as its own word in an allowed form, 8–28 chars, end in 。/？, order matches input.
