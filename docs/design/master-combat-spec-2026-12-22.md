# YOMICHI (読み道)
## Master Combat Implementation Specification
**December 22, 2026**
**Status: All five combat branch designs confirmed**

# 1. Production direction

We have completed the design of all five core combat branches. Implementation can now begin.

The division of responsibilities remains:

- **Claude:** Technical architecture, programming, implementation, curriculum, learner model, audio integration and performance testing.
- **ChatGPT:** Game design, narrative, visual direction, artwork, animation direction and practical situation design.
- **JP:** Final decisions, gameplay testing, artwork approval and overall project direction.

Do not wait for final artwork before implementing the minigames. Use functional placeholder graphics where necessary, with replaceable assets that ChatGPT will produce separately.

Learning Japanese remains the primary purpose of Yomichi. Gameplay should make learning enjoyable without introducing unnecessary RPG complexity.

Our primary educational objectives remain:
- JLPT N2 readiness.
- CEFR B1 practical Japanese communication.
- Long-term vocabulary retention.
- Independent Japanese comprehension and production.
- The ability to navigate ordinary life in Japan using Japanese.

# 2. Combat overview

Combat is staged, turn-based and presented cinematically, drawing inspiration from Expedition 33 and Persona 5.

There is one enemy per encounter. Enemies originate from Japanese folklore and can inhabit ordinary objects without necessarily resembling those objects.

The first prototype encounter is Abura-akago in Dōtonbori.

## Five combat branches

| Branch | Minigame | Combat role |
|---|---|---|
| Reading | Character Slash | Precision offense |
| Listening | Echo Ricochet | Ricochet offense |
| Grammar | Grammar Forge | Offensive and defensive enhancement |
| Speaking | Spirit Eclipse | Recovery |
| Vocabulary | Kotodama Gaeshi | Enemy Binding |

These are the five core branch mechanics. Do not introduce additional fundamental combat systems without discussion.

# 3. Shared combat turn structure

## Player turn

1. Kana targets appear scattered across the battlefield.
2. A prompt identifies the required kana using romaji.
3. The player slices the correct kana while avoiding look-alike decoys.
4. Correct slices contribute to their corresponding branch.
5. Three correct slices of one branch select its ability.
6. The player slices ATTACK to commit.
7. The selected branch's minigame begins.
8. Japanese accuracy and applicable gameplay performance determine the combat result.
9. The enemy takes its turn.

Preserve the previously confirmed opening branch-selection behavior, branch colors, weighting and off-branch progress mechanics.

All branch progress resets when ATTACK is committed. Nothing carries over into the next player turn.

## Enemy turn

Enemy defense continues to use the existing kanji challenge system.

- Identify kanji or kanji words through their reading or meaning.
- Include plausible look-alike decoys.
- Resolve defense through parry, block or failure.
- Show the correct answer after mistakes or timeouts.
- Keep language accuracy separate from physical reaction time.
- Timeouts do not automatically establish a lack of Japanese knowledge.

Vocabulary Binding may affect enemy combat behavior or the available execution window, but must not reduce the linguistic difficulty or number of kanji decoys.

Preserve the existing maximum displayed damage cap of 1,000.

Equipment, stagger and unnecessary additional combat resources remain out of scope.

# 4. Reading — Character Slash (読解)

## Combat role

Precision-based offensive damage.

## Gameplay

After committing the Reading branch:

1. The protagonist assumes a sword-ready stance.
2. The branch-selection kana disappear.
3. A reading question appears in the prompt banner.
4. The relevant Japanese text appears clearly on screen.
5. Three horizontally written answers are stacked vertically.
6. Each answer has a small circular strike node on its right side.
7. The player presses and holds the strike node corresponding to their chosen answer.
8. The selected answer locks and becomes highlighted.
9. A translucent horizontal slash guide appears across that answer.
10. A timing marker travels along the guide.
11. The player releases when the marker aligns with the ideal strike region.
12. The protagonist executes the attack.

## Resolution

- Incorrect Japanese answer: failed attack, regardless of timing.
- Correct answer with poor timing: reduced damage.
- Correct answer with good timing: normal damage.
- Correct answer with perfect timing: enhanced damage.

Timing never changes the underlying Japanese correctness grade.

## Educational content

Reading challenges should include:
- Signs and notices.
- Menus and advertisements.
- Messages and everyday written communication.
- Individual sentences.
- Short passages.
- Information extraction.
- Meaning and contextual inference.
- Increasingly complex JLPT-style comprehension.

Difficulty adapts through vocabulary, grammar, passage length and inference requirements.

English assistance and furigana gradually decrease as the learner develops proficiency. Advanced challenges should increasingly operate entirely in Japanese.

## Visual direction

Use the existing combat stage, protagonist and enemy.

The answer interface should feel like part of a sword technique:
- Brush-stroke prompt banner.
- Clear Japanese typography.
- Circular glowing strike nodes.
- Translucent slash guides.
- Moving timing marker.
- Brief sword trails and impact effects.

Do not obscure Japanese text with decorative effects.

# 5. Listening — Echo Ricochet (聴解)

## Combat role

Offensive damage through audio comprehension and projectile control.

## Educational categories

Listening challenges cover:
1. Immediate conversational response.
2. Understanding instructions and determining an appropriate action.
3. Extracting specific information.
4. Understanding meaning and intention.
5. Conversation comprehension.

## Gameplay

1. Display a concise instruction or listening question.
2. Play the Japanese audio.
3. Present clearly readable answer choices associated with A, B and C.
4. Place separate physical answer seals inside the ricochet playfield.
5. The player positions an energy orb freely within a designated launch zone on the right or lower-right side.
6. The player drags to aim.
7. A predicted trajectory appears.
8. Releasing launches the orb.
9. The orb must complete the required minimum number of wall bounces before striking an answer seal.
10. A valid charged hit locks the answer.

## Ricochet mechanics

- Three of the four playfield boundaries are reflective.
- The missing reflective wall varies between challenges.
- Optional interior obstacles or bumpers introduce variety.
- Proposed difficulty progression: one, two or three required bounces.
- Additional bounces are permitted.
- Before reaching the required bounce count, the orb passes through answer seals harmlessly.
- After charging, use forgiving collision assistance or slight magnetic snapping.
- Every answer must have at least one achievable valid route.

The game must never generate a physically impossible question.

Physical misses must not be graded as Japanese mistakes.

## Echo Chain

Multi-part listening challenges may require two or three sequential ricochet shots.

Each shot answers a related part of the listening challenge. Partial language success is supported, and the accumulated energy determines the final attack.

## Audio and assistance

- No transcript before answering unless assistance is explicitly provided and logged.
- Use natural Japanese audio and varied speakers.
- Automatic replays remain available with diminishing combat reward.
- Replay usage affects assistance evidence, not whether the player actually understood the answer.
- Listening clips should remain short enough for combat pacing.
- Longer conversations belong primarily in NPC interactions and practical situations.

Use the existing offline audio pipeline. VOICEVOX-generated clips may be used following voice-specific licensing, attribution and quality checks.

## Visual direction

The ability should resemble manipulating concentrated spiritual sound energy.

Assets include:
- Glowing energy orb.
- Reflective spiritual boundaries.
- Interior bumpers.
- Trajectory guide.
- A/B/C answer seals.
- Bounce ripples.
- Charged impact effects.

# 6. Grammar — Grammar Forge (文法)

## Combat role

Temporary offensive and defensive enhancement.

Grammar does not directly attack the enemy.

A successful Grammar Forge consumes the current player turn and grants an enhancement that:
- Strengthens defense during the intervening enemy turn.
- Increases damage on the following player turn's offensive attack.
- Expires by the end of that following turn.

Do not allow indefinite stacking.

Exact enhancement values remain subject to playtesting.

## Main format: Sentence Forge

Sentence Forge contains three sequential stages.

### Stage 1 — Sentence construction

Present scattered sentence components, including nouns, dictionary-form verbs or adjectives and blank particle positions.

The player drags components into a valid Japanese sentence structure.

Swipe right to commit.

### Stage 2 — Conjugation and grammar

The player applies the appropriate conjugation or grammatical pattern using Yomichi's custom Japanese flick keyboard.

Examples include:
- Verb tense.
- Negative forms.
- Adjective conjugation.
- Conditional forms.
- Politeness.
- More advanced grammatical constructions.

Swipe right to commit.

### Stage 3 — Particles

Present reusable particle tiles.

The player drags appropriate particles into the blank positions.

Swipe right to commit the completed sentence.

## Failure and correction

- The player may freely edit before committing each stage.
- An incorrect committed stage breaks the forge.
- No self-damage.
- No immediate retry of the entire forge.
- Display concise corrective feedback.
- Proceed to the normal enemy turn.
- Successful earlier stages retain their positive learning evidence.
- Unattempted stages are not graded.
- Missed material returns later in different contexts.

Accept valid alternative Japanese word orders, particles, forms and expressions when supported by the prompt.

## Secondary format: Context Forge

A separate variant presents a short passage with a missing grammatical connector, expression or pattern.

The player independently produces the missing expression using the flick keyboard.

Example:

雨が降っていた。＿＿、試合は予定どおり行われた。

Possible intended answer: それでも.

The prompt and accepted-answer set must account for legitimate alternatives.

Context Forge provides the same enhancement role as Sentence Forge.

The relative frequency of the two formats remains tunable.

## Adaptive difficulty

Retain all three Sentence Forge stages.

Do not automatically remove entire stages simply because the learner has mastered them. Instead, adapt the difficulty of each stage independently.

## Custom flick keyboard

Use Yomichi's own Japanese kana flick keyboard rather than relying on the device's native keyboard.

The keyboard should:
- Support one-handed input.
- Be anchored to one side according to player preference.
- Support dakuten, handakuten, small kana, long vowels, deletion and other required Japanese input functions.
- Preserve sufficient space for sentence context.
- Be reusable in dialogue, vocabulary recall and practical situations.

## Visual direction

Use supernatural forging imagery:
- Blank sentence component tiles.
- Particle tiles.
- Subtle golden or branch-colored joining effects.
- Ink strokes.
- Forging light and spiritual energy.
- Enhancement aura around the protagonist.

No unnecessary crafting inventory or equipment system.

# 7. Speaking — Spirit Eclipse (発話)

## Combat role

Recovery.

Speaking may restore:
- HP.
- Negative status conditions.
- Temporarily impaired abilities where an enemy mechanic supports them.
- General combat condition.

Temporary protection from excess healing remains a possible tuning option, not a mandatory additional mechanic.

## Educational objective

Develop practical spoken Japanese and CEFR B1 communication, especially the ability to retrieve language while performing another task.

The player should become comfortable speaking Japanese under divided attention.

Speaking prompts include:
- Responding appropriately in conversation.
- Making requests.
- Asking questions.
- Expressing information.
- Choosing appropriate politeness.
- Repairing communication misunderstandings.

Combat responses should generally be short and practical. Longer spoken exchanges belong in NPC dialogue.

## Gameplay

Spirit Eclipse is inspired by Ikaruga's polarity mechanic, but uses an original rotating shield system.

1. Present the speaking prompt.
2. Complete any required prompt audio before opening the microphone.
3. Activate recording.
4. A circular shield appears, divided into two opposing polarity halves.
5. Spiritual orbs approach from multiple directions.
6. The player rotates the shield clockwise or counterclockwise by dragging.
7. Match each incoming orb to its corresponding polarity.
8. Correct absorptions build recovery energy and arcade score.
9. Consecutive correct absorptions increase the combo.
10. Incorrect polarity absorptions break the combo or reduce recovery potential.
11. The player speaks their Japanese response while continuously playing.
12. Recording ends and speech recognition evaluates the answer.
13. Recovery resolves.

Golden energy primarily supports healing. Purple energy primarily supports cleansing.

Incorrect absorptions do not directly damage the player's actual HP.

Use both color and distinguishable symbols to communicate polarity.

## High-score design

This is an arcade-style performance game.

Include:
- Score.
- Combos.
- Personal-best tracking.
- Different incoming patterns and speeds.
- Independent physical difficulty adaptation.

Recovery strength depends on Japanese correctness and physical performance.

Do not reward deliberately prolonged spoken responses. Normalize combat rewards using available scoring opportunities, absorption accuracy and combo performance as appropriate.

Short, natural Japanese responses must remain viable.

Raw high scores should only be compared meaningfully across comparable challenge configurations.

## Spoken submission

JP's preferred interaction is saying:

「以上です」

This indicates that the spoken answer is complete.

However, Claude has identified limitations with continuous offline Whisper recognition.

Therefore:
- Investigate silence-based endpoint detection.
- Test pause durations that allow natural hesitation without prematurely ending the response.
- Accept 以上 or 以上です as an optional standalone closer if technically appropriate.
- Exclude the closing command from language grading.
- Do not remove legitimate uses of 以上 within the actual answer.
- Avoid adding a prominent regular submit button if reliable hands-free submission is achievable.
- Retain an unobtrusive emergency fallback if necessary.

The final endpoint mechanism is a technical testing item, not permission to abandon the intended simultaneous speaking experience.

## Speech evaluation

Preserve the existing improvements:
- Negation checking.
- Tense checking where required by the task.
- Content-word verification.
- Recognition uncertainty handling.
- Multiple valid natural responses.
- Contextual and register appropriateness.
- Separate spoken evidence.

Do not interpret transcript similarity as pronunciation accuracy.

Do not use prompts that depend on distinctions the speech model cannot reliably evaluate.

An unclear recording should receive a retry without recording false success or false failure.

During speech evaluation, freeze or resolve the gameplay state appropriately. Recognition latency must not penalize the player.

Visual feedback takes priority while the microphone is open because of iPhone audio restrictions.

## High-score design

This is an arcade-style performance game.

Include:
- Score.
- Combos.
- Personal-best tracking.
- Different incoming patterns and speeds.
- Independent physical difficulty adaptation.

Recovery strength depends on Japanese correctness and physical performance.

Do not reward deliberately prolonged spoken responses. Normalize combat rewards using available scoring opportunities, absorption accuracy and combo performance as appropriate.

Short, natural Japanese responses must remain viable.

Raw high scores should only be compared meaningfully across comparable challenge configurations.

## Speaking Mode OFF — confirmed

Do not create an alternative version of Spirit Eclipse involving typing or multiple-choice questions.

Instead, selecting the Speaking branch randomly substitutes one of the other four minigames:
- Character Slash.
- Echo Ricochet.
- Grammar Forge.
- Kotodama Gaeshi.

The selected minigame retains its normal gameplay, but its combat effect becomes recovery.

It does not additionally grant its original damage, enhancement or Binding effect.

Log only the actual educational skill practiced. No speaking proficiency is awarded.

The substitution probabilities and recovery conversion require balancing.

# 8. Vocabulary — Kotodama Gaeshi (言霊返し)

## Combat role

Unified enemy Binding.

Binding strength depends on round performance.

Binding restrains the enemy rather than creating another ordinary offensive attack.

Potential implementation effects include:
- Reduced enemy combat effectiveness.
- A wider physical defense execution window.
- Suppression of part of an enemy's special attack.
- Temporary vulnerability to a subsequent attack.

Keep this as one unified effect rather than multiple relationship-specific debuffs.

Exact effect values and duration require playtesting.

Do not reduce the linguistic difficulty or number of kanji defense decoys.

## Core loop — confirmed

1. Rows of six spirits march toward a spiritual gate.
2. A prompt identifies which spirits should be banished.
3. Approximately two to four spirits match the criterion.
4. The remaining innocent spirits should be allowed to pass.
5. Tap a matching spirit.
6. Slash its kana in the correct order using a circular kana ring.
7. Successfully banishing every matching spirit clears the row.
8. Continue through approximately three rows per standard round.
9. Present Seal or こいこい.
10. Seal immediately applies earned Binding.
11. こいこい introduces one extra, harder row for stronger Binding.
12. Failing the bonus row loses only its additional reward, not previously earned progress or learning evidence.

The approximate target is 30 seconds per standard round, but row count, speed, scoring and duration must remain tunable.

## Prompt formats

All seven educational categories, plus direct meaning knowledge, must be supported.

### Word reading

Identify words corresponding to a specified reading.

### Written form

Identify the correct written word in context, including homophones and look-alike kanji.

### Word formation

Identify valid compounds, shared kanji, prefixes and suffixes.

### Contextual vocabulary

Identify the word that appropriately completes a sentence.

### Word relationships

Include synonyms, antonyms, paraphrases, distinctions, register differences and thematic relationships.

### Natural usage

Include collocations and JLPT-style 用法 questions evaluating whether a word is naturally used in a sentence.

### Active recall

Retrieve vocabulary without complete written answer support.

### Direct meaning

Recognize or independently retrieve a word's meaning.

## Special spirits and rows

**Standard spirits:** Display the required written vocabulary information.

**Guide spirits:** Introduce new words with their written form, reading and meaning. The player spells the word once, then encounters it again later in the round as a test.

**Fading spirits:** Show meaning or other appropriate contextual cues instead of the complete Japanese word.

**Boss spirits:** Approximately once per round, require independent recall through the custom flick keyboard or voice when Speaking Mode is enabled.

**Lantern rows:** Present approximately three short sentences using the same vocabulary item. Banish the sentences that use it incorrectly or unnaturally.

**Audio prompts:** Present spoken instructions or vocabulary cues using the offline audio pipeline.

The learner model determines which formats and items appear.

## Mistakes and feedback

- Committing an innocent spirit selection records a language mistake and resets the streak.
- Explain briefly why it does not fit.
- A matching spirit reaching the gate prevents a complete row clear. Schedule a similar prompt later.
- A wrong kana sequence displays the correct answer and returns that spirit within the round.
- A physical missed slash is not a Japanese error.
- Provide an approximately two-second recap after the round.

Keep immediate correction available without unnecessarily interrupting action.

An escaped spirit or timeout should not automatically be interpreted as definitive evidence that the player does not know the word.

## Adaptive pacing

March speed adapts independently of Japanese proficiency.

The player should have enough time to think rather than being forced to guess.

Record recognition speed separately as fluency evidence, not as Japanese correctness.

## Vocabulary learner model

Track applicable knowledge facets separately:
- Meaning recognition.
- Meaning recall.
- Reading.
- Written-form recognition.
- Word formation.
- Context.
- Relationships.
- Usage.
- Cued recall.
- Independent recall.
- Spoken evidence.

Kana reconstruction does not establish independent kanji spelling knowledge.

Voice recall does not establish written production.

Rows should incorporate:
- Due review items.
- One or two new words where appropriate.
- Previously confused words.
- Location-themed vocabulary.
- Varied sentence contexts.

Continue developing the semantic network, collocations, synonyms, antonyms, register variants, kanji families, paraphrases and usage data.

## Quality control

- Homophones require sufficient context.
- Paraphrases must be valid in the specific sentence.
- Accept legitimate alternative answers and spelling variants.
- Do not mark valid Japanese as incorrect.
- Flag ambiguous or incorrectly classified distractors for review.
- Use dictionary verification and independent review of authored content.
- Dictionary verification alone is not sufficient to validate natural sentence usage.

## Visual direction

Gaeshi resembles a supernatural nighttime procession.

Use:
- Small ink-and-paper spirits.
- Warm amber spiritual illumination.
- Aged washi paper.
- Dark vermilion accents.
- A spectral torii-inspired gate.
- Existing circular kana seal styling.
- Floating paper lanterns for sentence-based challenges.
- Golden talismans for Binding.

Matching and innocent spirits must be visually indistinguishable before selection.

Special spirit designs identify question format, not correctness.

Keep the existing combat stage visible behind the minigame.

Successful banishment produces brief ink strokes, paper fragments and golden particles.

Innocent spirits pass through the gate peacefully.

At the end of a round, accumulated energy forms a talisman.

Selecting こいこい reopens the gate with an intensified glow. A failed bonus row dissipates only the additional energy.

Binding causes the talisman to dissolve into golden rings and floating ofuda surrounding the enemy.

For Abura-akago, the oily flames visually compress under the Binding effect.

No persistent talisman inventory, spirit collections, enemy-specific vocabulary farming, lasso mechanic or additional status-effect systems.

# 9. Shared learning and adaptive difficulty requirements

The following apply across all five branches.

## Evidence separation

Never treat these as interchangeable:
- Language recognition.
- Cued recall.
- Independent production.
- Spoken production.
- Assisted answers.
- Reaction speed.
- Physical execution.
- Speech-recognition uncertainty.

Each challenge should record evidence appropriate to what it actually tests.

## Adaptive curriculum

Preserve the existing spaced-repetition and learner-model architecture.

Prioritize:
- Due material.
- Weak knowledge facets.
- Confusion pairs.
- Appropriate new material.
- Relevant practical contexts.

Known material should resolve quickly.

Avoid repeatedly presenting identical standalone questions. Reintroduce vocabulary and grammar through varied contexts and combinations.

Immediate correction and deliberate guide-spirit retests are exceptions where educationally appropriate.

## Language support

Dynamically adjust:
- Furigana.
- English assistance.
- Japanese-only instructions.
- Sentence complexity.
- Vocabulary difficulty.
- Grammar difficulty.
- Context length.
- Recall requirements.

Gradually transition toward Japanese-only comprehension and communication.

## Proficiency reporting

Keep JLPT readiness and CEFR communication measures separate.

Speaking belongs in communication proficiency rather than JLPT readiness.

Practical communication assessments will be added through future NPC and real-life situation designs.

Do not represent curriculum coverage or estimated vocabulary size as an official JLPT passing threshold.

# 10. Audio production

Continue using the existing offline audio pipeline.

The current VOICEVOX production should include:
- Voice-specific terms and attribution records.
- Natural adult voices appropriate to practical communication.
- Different voices and registers where suitable.
- Verified kana readings.
- Loudness normalization.
- Human or independent listening review for naturalness and pitch-accent concerns.
- Offline availability.
- Existing fallback playback when recordings are unavailable.

Avoid allowing stylized character voices to dominate practical listening exercises.

Audio prompts always take priority over background music and sound effects.

ChatGPT will provide additional sound direction for each branch. Claude can initially use placeholder sounds.

# 11. Art and asset integration

The primary visual reference remains Dōtonbori Nights: Spiritbound.

The Lanternlit Osaka Fantasy board is used specifically for the circular glowing kana and kanji target styling.

Preserve the currently approved protagonist design, enemy artwork, combat stage and in-engine visual assets. Do not redesign them as part of this implementation.

ChatGPT will produce additional assets branch by branch.

General asset requirements:
- PNG.
- Transparent backgrounds where appropriate.
- One individual asset per image.
- Consistent painterly rendering.
- Consistent lighting and camera perspective.
- No permanently baked Japanese text or numbers.
- Dynamic text rendered by the game.
- Separate artwork from interactive geometry.
- Allow procedural animation where appropriate.

## Planned branch asset packs

**Reading**
- Strike nodes.
- Slash guide.
- Timing marker and ideal timing region.
- Sword trails and impact effects.

**Listening**
- Energy orb.
- Reflective wall styling.
- Bumpers.
- Answer seals.
- Bounce and charge effects.

**Grammar**
- Sentence component frames.
- Particle frames.
- Forge ornaments.
- Joining effects.
- Enhancement aura.

**Speaking**
- Dual-polarity shield.
- Golden and purple incoming orbs.
- Absorption effects.
- Recovery and cleansing effects.
- Combo presentation.

**Vocabulary**
- Standard, guide, fading, sound, lantern and boss spirits.
- Spectral gate.
- Blank vocabulary label frames.
- Blank sentence lantern frames.
- Paper talisman.
- Banishment effects.
- Binding rings and floating ofuda.

Reuse existing artwork and UI ornaments whenever possible.

Do not require a unique illustration for every educational question.

# 12. Technical questions requiring validation

These are implementation questions, not requests to redesign the confirmed branches.

1. Can Spirit Eclipse maintain responsive touchscreen controls during microphone recording?
2. What silence-detection behavior best preserves natural Japanese hesitation?
3. Can the spoken closing command be incorporated without repeated expensive transcription?
4. How should Gaeshi's marching motion behave during kana reconstruction, keyboard recall and voice recall?
5. How should affix spirits and full-sentence lanterns use the banishment interaction without requiring excessively long kana sequences?
6. How can six spirits remain legible across folded, unfolded and narrow phone layouts?
7. Can Echo Ricochet reliably generate solvable routes to every answer?
8. How should shared physical-performance grades translate into recovery when Speaking Mode is OFF?
9. How responsive is the custom flick keyboard across Grammar, Vocabulary and future dialogue?
10. Do all five minigames remain usable offline with persistent saves?

Report findings and necessary deviations before changing confirmed gameplay.

# 13. Recommended implementation sequence

This order is a production recommendation, not a mandatory technical architecture.

## Phase 1 — Shared foundations

- Combat state transitions.
- Shared challenge presentation.
- Shared language evidence.
- Physical-performance grading.
- Dynamic layout.
- Custom flick keyboard.
- Asset replacement interfaces.

## Phase 2 — Core minigames

Implement functional playable versions of all five branches.

Suggested order:
1. Character Slash.
2. Echo Ricochet.
3. Grammar Forge.
4. Spirit Eclipse.
5. Kotodama Gaeshi.

Independent technical work may occur in parallel.

## Phase 3 — Combat integration

Connect:
- Branch selection.
- ATTACK commitment.
- Offensive damage.
- Grammar enhancement.
- Speaking recovery.
- Vocabulary Binding.
- Enemy defense.
- Abura-akago's encounter behavior.

## Phase 4 — Playtesting and tuning

Evaluate:
- Enjoyment.
- Touchscreen responsiveness.
- Japanese accuracy.
- Educational coverage.
- Meaningful learning decisions per minute.
- Long-term retention.
- Combat pacing.
- Accessibility.
- Relative usefulness of all branches.
- Offline reliability.

Balance damage, enhancement values, recovery values, Binding strength, score multipliers, challenge durations and physical difficulty through actual gameplay.

No branch should become mandatory before every offensive attack.

## Phase 5 — Final artwork integration

Replace placeholders with ChatGPT's approved artwork and effects.

Ensure decorative presentation never compromises readability, touch targets or performance.

# 14. Scope boundaries

Do not expand this implementation into:
- Equipment systems.
- Stagger systems.
- Complex skill trees.
- Persistent combat resources.
- Elaborate status-effect economies.
- Collectible vocabulary spirits.
- Enemy-specific vocabulary farming.
- A yōkai encyclopedia.
- Unapproved changes to existing exploration mechanics.

Narrative, authored NPC dialogue, practical Japanese situations and the two non-combat games will be developed separately.

# 15. Immediate request for Claude

Please review this specification against the current implementation.

Then:

1. Identify any genuine technical blockers or contradictions.
2. Identify which existing systems can be reused.
3. Establish the implementation sequence.
4. Begin building the playable combat minigames using placeholders.
5. Continue expanding and validating the Japanese curriculum.
6. Provide ChatGPT with specific asset dimensions, animation requirements, anchor points and layering requirements as each minigame is implemented.
7. Deliver playable increments for JP to test rather than waiting until every branch and asset is finished.

All five fundamental branch designs are now confirmed.

Numerical balancing, visual polish and unresolved technical details remain open for playtesting.

Yomichi is moving from combat design into combat production.