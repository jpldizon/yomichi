# Review c11 (check_11.tsv, 230 rows)

## Rewrites of REJECTED rows (target inside a compound / tokenization)
- 滞在: 三日間滞在 → 二週間ほど滞在する予定 (+HINT, いる fits)
- 火曜: 火曜日 compound → 火曜と木曜は…
- 火災: 火災保険 → 火災が発生した場合は… (+HINT, 火事)
- 無料: 送料無料 → 無料で使えます (+HINT, ただ)
- 率: 合格率 → 当たる率が低い (+HINT, 確率)
- 王子: 王子様 → その国の王子
- 球: 球技 → 大きな球の形
- 田: 田植え → 田に水が入ります
- 男子: 男子校 → クラスの男子
- 異常: 異常気象 → どこにも異常はありませんでした
- 登山: 登山口 → 家族で登山をしました
- 真剣: 真剣勝負 → 真剣に聞いていました
- 神: 神頼み → たくさんの神がいる
- 禁煙: 全席禁煙 → この店は禁煙です
- 科目: 入試科目 → 好きな科目
- 税金: word order so から separates 給料/税金
- 空き, 見当, 脇, 芽: rewritten with clearer standalone contexts (脇 +HINT 端)
- 章: 第五章 → 次の章
- 競技: 陸上競技 → 好きな競技
- 筋肉: 筋肉痛 → 筋肉をつけたい
- 管理: 健康管理 → マンションは管理がしっかり
- 精神: 精神的 → あきらめない精神
- 級: 二級 → どの級を受けますか
- 組: 二組 → 二人ずつ組になって
- 経由: 空港経由 → 市役所を経由します
- 給料: 給料日 → 給料がいい
- 絵画: 絵画教室 → 有名な絵画 (+HINT, 絵)
- 縄: 縄跳び → 縄で結びました (+HINT, ロープ)
- 考え: 考え事 → いい考え
- 職: 職場 → 職を失いました (+HINT, 仕事)
- 航空: 航空会社 → 航空の歴史
- 衛星: 人工衛星 → 地球の衛星
- 装置: 安全装置 → 新しい装置 (+HINT, 機械)
- 製造: 製造日 → おもちゃの製造

## RENAMED rows: rewritten with new spelling
なし, 成長 (new sentence, 子どもの成長), かご, せいぜい, ひも, 締め切り (new sentence), 落ち着く (ます form), いわば, ばくだい, 堀, 祭り (町の祭り), ほぼ (+HINT), なお (+HINT).

## SKIPPED rows now written
演説, 物語, 物音, 現す, 直ちに, 直に, 管, 約, 綿, 衣服, 要するに, 男の人 (all +HINT for synonyms);
生 (なま, 卵を生で), 生地 (ピザの生地), 生物 (+HINT 生き物), 盛り (桜は今が盛り), 縁 (コップの縁, ふち), 羽 (+HINT 翼), 解く/解ける (main "solve" meaning, reading とく/とける unambiguous).
Still SKIP: 灯 (ひ/あかり ambiguous in every context), 自殺 (sensitive).
New SKIP: 秒 (counter, only occurs bound to numbers/compounds).

## OK rows fixed
- 演奏: English "performed on the piano" → "played the piano".
- 炎: literary 情熱の炎 → ろうそくの炎 (+HINT, 火).
- 現代: 現代アート compound → 現代の若者.
- 相当: sentence used それ相当 ("corresponding") not the given "considerably" → 相当難しかった (+HINT, かなり).
- 石油: 石油ストーブ compound → 石油のほとんどを外国から.
- 礼儀: 礼儀正しい compound → 礼儀が大切にされます.
- 移す: kana-normal 風邪をうつす → main meaning 机を移しました.
- 缶: 缶コーヒー compound → 空いた缶.
- 罪: joke usage → 自分の罪を認めました.
- 老人: 老人ホーム compound → 老人に席をゆずりました (+HINT, お年寄り).
- 胃: 胃カメラ compound → 胃が痛い (+HINT, おなか).
- 能: proverb with above-level 鷹 → 料理くらいしか能がありません.
- 自身: 私自身 compound → 自身の経験.
- 舞台: used as "setting", not "stage (theater)" → 舞台に立った.
- 言語: プログラミング言語 compound → 何千もの言語 (+HINT, 言葉).
- English tweaks: 独立, 素.
- HINT added to kept rows: 眺め (景色), 翼 (羽), 著者 (作者).
