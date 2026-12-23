# Ofuda Workshop (言霊の間 Kotodama no Ma) — Learn activity

Status 23 Dec 2026: direction chosen by JP; first prototype built. ChatGPT's full narrative and art handoff is in the
ChatGPT project chat "Learn Game Designs" (Yomichi project); its decisions are summarised here.

## Flow
Learn (shrine workshop) → Combat (only words whose ofuda ink is **set**) → Review (tower battle; repairs the weak
facet, not the paper).

## Confirmed by JP
- One workshop at each town's shrine; each session makes ~6 ofuda; every word becomes an ofuda.
- Six steps: 聴 Hear · 書 Write (brush, stroke order, components) · 読 Name (kana ring) · 印 Seal (meaning) ·
  文 Bind (flick keyboard into a blessing line) · 話 Speak (typed or read aloud if Speaking Mode is off).
- Drying ink: unassisted delayed recall before the session ends; a closing prayer builds a sentence.
- Paper types by word class; ofuda strength mirrors facet evidence; faded ofuda go to Review.
- Extras after the core: ema (free production), omikuji (reading), shrine etiquette, brush mastery, goshuin book.
- **No testing out.** JP relearns everything, from the foundations, with no exceptions.

## ChatGPT's proposals (awaiting JP's approval)
- Names: English "Ofuda Workshop", Japanese 言霊工房 (Kotodama Kōbō); final prayer 祈り rather than 祈祷.
- Narrative: the protagonist sees spirits but his sword alone is not enough; words gain power only when understood.
  Ofuda are representations of what he has learned, not power items. No mana, ranks or equipment.
- First shrine: 難波八阪神社 Namba Yasaka (the lion-head hall 獅子殿). The workshop is a fictional side room; real
  shrine practice is depicted respectfully.
- First keeper: 武田修平 Takeda Shūhei, 62, priest and calligrapher; warm, mischievous Osaka local; standard Japanese
  when teaching, light Kansai-ben in conversation. Future keepers: 藤本葵 (Tokyo), 水野千代 (Kyoto), 佐々木蓮 (north).
- A neutral fifth paper type for adverbs, particles and other classes.
- Art registry OW-001…OW-042 (workshop, keeper portraits, papers, brush, stamp, drying rack, effects, extras) and
  sound direction; part of the later consolidated art request.

## Safeguards (adopted)
- An ofuda can exist while still being learned; only a set ofuda (unassisted recall passed) is combat-eligible.
- Every step is untimed; brush quality never gates completion and is tracked separately from language evidence.
- One ofuda per learning target, globally (no duplicates per town).
- A combat mistake schedules review of the weak facet (e.g. listening), not a redo of the brushwork.
- No shrine-hours gate on the Learn activity.

## Prototype (built)
- Shrine marker by the canal in Dōtonbori; first session 食べる 飲む 水 肉 店 お茶; later sessions from N5, kanji
  families first, at most 6 new kanji per session.
- Stroke data: KanjiVG (CC BY-SA 3.0); kanji meanings/readings: KANJIDIC2 (EDRDG, CC BY-SA 4.0).
- Blessings: shortest checked sentence using the word in a beginner-friendly form; words without one write their
  reading on the ofuda instead (content gap: ChatGPT can author natural blessing lines).
- Combat eligibility applies to vocabulary and kanji defense when Playtest mode is off; sentence-based branches next.

## Language review (23 Dec 2026) — final, overrides the names above
JP's language reviewer is the final authority on Japanese. Its approved list:
- Activity: 言霊の間（ことだまのま）/ "Ofuda Workshop". Not 言霊工房 (工房 reads as a commercial craft studio),
  not 札所 (Buddhist pilgrimage stops), not 言霊殿 (too close to a real worship hall).
- Finale: 祈り（いのり）, optionally 祈りを捧げる. Not 祈祷 (a formal rite a priest performs for you).
- Item: 御札（おふだ）, always with furigana (お札 is usually read おさつ, banknote). Optional item type 言霊札（ことだまふだ）.
- Steps: 聴 Hear · 書 Write · 読 Read · 印 Seal (押す) · 綴 Bind (綴る) · 唱 Recite (唱える).
- Drying: 墨が乾く as the mechanic; badge 乾燥中; flavour 墨が乾くまで、しばらく待とう。
- Reward: 御朱印 only after an in-game 参拝, with a tooltip 「本来、御朱印は参拝の証としていただくものです。」, or a
  fictional 言霊印 / 言霊帳. Never copy Namba Yasaka's real goshuin design.
- Etiquette: 手水舎（ちょうずや／てみずや）・参拝（さんぱい）・二礼二拍手一礼; note some shrines use 四拍手.
- Takeda 武田修平: fine, but never the real shrine's 宮司; a fictional 神職 or 禰宜 of the fictional side room.
  Teaching and instruction lines in standard Japanese; greetings and encouragement in Kansai-ben:
  - おや、見慣れん顔やな。旅の人か？
  - ……あんたにも見えるんか。なるほどな。
  - 字を書いただけでは、ただの紙切れだ。言葉の意味を理解して初めて、力が宿るんだ。
  - 「休」という字は、「人」と「木」でできている。「木のそばで人が休んでいる」と覚えるといい。（memory aid, not etymology）
  - ええよ、ええよ。焦らんでええ。もう一回やってみよか。
  - さっきの言葉、まだ覚えてるか？ 何も見ないで書いてごらん。
  - ようできたな。今度は町で使ってみ。言葉は使ってこそ身につくもんやからな。
  - おかえり。ちょっと手こずったみたいやな。まあ、座り。
