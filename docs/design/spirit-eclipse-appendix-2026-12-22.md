Additional appendix for Claude — Spirit Eclipse
This appendix is not part of the original Master Combat Implementation Specification. It recovers additional details from our earlier Speaking design discussions and identifies decisions that were never finalized. It does not supersede the original confirmed mechanics.
A. Shield geometry and interaction
The intended design is a circular shield divided into two opposing semicircular halves.
- Gold — 陽: Healing polarity.
- Purple — 陰: Cleansing polarity.
Both halves exist simultaneously. The player rotates the entire shield rather than switching its color with a button.

The player does not move a character around the battlefield, shoot projectiles or collect energy by traveling toward it.

Incoming spiritual orbs travel toward the shield from multiple directions.

The player anticipates where an orb will make contact and rotates the appropriate half of the shield into its path.

This rotational gameplay occurs simultaneously with verbal recall.

The essential challenge is divided attention: the player must actively formulate Japanese sentences while managing incoming energy.

Typing is not involved in Spirit Eclipse.
Original visual concept
発話 — SPIRIT ECLIPSERecording

Politely ask for the bill.
Recovery score1,850

Personal best2,400


×8 COMBO
Healing energy
Cleansing energy

Say 「以上です」 to finish.

Illustrative concept. Numbers and dimensions are not confirmed balance values.
B. Language accuracy and physical performance
Our earlier design discussion included the following resolution matrix.
Japanese response	Physical score	Combat result
Correct	Excellent	Maximum earned recovery
Correct	Poor	Reduced recovery
Partially correct	Excellent	Reduced recovery
Incorrect	Excellent	Failed restoration
Unclear recognition	Any	Retry without penalty
The important rule is that physical performance cannot compensate for an incorrect Japanese response, and poor physical performance cannot invalidate correct Japanese.

Speech recognition uncertainty must not be interpreted as a language mistake.

Spoken evidence should only represent actual spoken Japanese.

The submission command itself provides no additional language proficiency credit.
C. Original illustrative scoring proposals
The following numbers were discussed before the master specification was written. They were never confirmed as final values.
Action	Proposed score
Correct absorption	+100
Five consecutive absorptions	×1.5 multiplier
Ten consecutive absorptions	×2 multiplier
Twenty consecutive absorptions	×3 multiplier
Incorrect absorption	Combo resets
Missed opportunity	No points
The following recovery scale was also presented as an illustration.
Performance	Illustrative HP recovery	Cleansing strength
Poor	10%	Low
Good	20%	Moderate
Great	30%	High
Excellent	40%	Very high
Perfect	50%	Maximum
These numbers are available as historical starting points for tuning, not binding implementation requirements.

Gold and purple energy contribute separately to the kinds of recovery earned.

The player must not gain an unfair recovery advantage by deliberately speaking for longer than necessary.
D. Speaking challenge categories
Our earlier discussions focused on five practical communication categories.
Category	Example
Conversational response	Politely decline a cashier's offer
Requests and questions	Ask for directions to the station
Expressing information	Explain that your throat hurts
Social appropriateness	Ask a manager for permission to leave early
Communication recovery	Ask someone to repeat themselves more slowly
Speaking should prioritize independently producing Japanese.

Do not normally display the complete Japanese answer before recording. Assistance may be available through the adaptive learner model, but must be logged separately.

Accept multiple natural responses appropriate to the situation rather than requiring one memorized sentence.

For example:

Prompt: Politely ask for the bill.

Potential valid responses:
- お会計をお願いします。
- お会計お願いします。
- お会計をお願いできますか。
The actual grading should consider the task, intended meaning and required register.
E. Enemy behavior during Spirit Eclipse
The confirmed global combat system is staged and turn-based.

Spirit Eclipse takes place during the player's turn. The incoming orbs constitute the physical challenge of Spirit Eclipse.

Incorrect polarity absorption does not damage actual HP.

The ordinary enemy turn and kanji defense challenge occur after the recovery ability resolves.

No separate real-time enemy attack phase during Spirit Eclipse was confirmed.
F. Previously established speech-recognition limitations
Claude's earlier implementation reports identified the following constraints:
- Offline Whisper transcribes completed recordings rather than continuously recognizing live speech.
- Speech evaluation was taking approximately 1.7–2 seconds in the reported tests.
- Repeated transcription to detect a closing phrase could interfere with game responsiveness and increase battery consumption.
- Opening the microphone on iPhone affects game audio playback.
- The speech model cannot reliably distinguish every short utterance, homophone or pronunciation contrast.
- Transcript similarity is not a pronunciation score.
- Unclear audio requires a retry rather than false language evidence.
These are previously reported technical findings, not independently verified benchmarks for the current build.
Open questions — Spirit Eclipse
The following items were not finalized in the original design. Claude should not interpret them as confirmed rules or silently invent permanent mechanics to resolve them.
1. Recording and submission
Open question	Original position
Must the player say 以上です?	JP prefers voice submission, but technical feasibility remained unresolved.
Is silence alone sufficient?	Proposed by Claude; not finalized.
Exact silence threshold	Claude proposed approximately 0.9 seconds; ChatGPT recommended testing longer pauses.
Maximum recording duration	Not established.
Minimum valid recording duration	Not established.
Manual fallback control	An unobtrusive emergency fallback was proposed.
Accidental closer detection	Must preserve legitimate uses of 以上 within the answer; exact detection logic unresolved.
No speech after microphone activation	No finalized timeout behavior.
Natural hesitation mid-sentence	Must not cause unfair submission; exact handling unresolved.
2. Speech grading and retries
Open question	Original position
Exact partial-credit formula	Not established.
Weight of politeness versus semantic correctness	Not established.
Treatment of minor grammatical errors	Requires prompt-specific evaluation.
Number of unclear-audio retries	Not finalized for Spirit Eclipse.
Whether retry restarts the arcade game	Not finalized.
Whether physical score survives an unclear recording	Not finalized.
Whether retries use the same spoken prompt	Not finalized.
Feedback and transcript presentation	Concise correction required; exact layout unresolved.
Completely unintelligible speech	Must not create false proficiency evidence.
3. Recovery calculation
Open question	Original position
Exact minimum HP restoration	Not finalized.
Exact maximum HP restoration	Not finalized.
Recovery as percentage of maximum HP or missing HP	Not established.
Score-to-recovery formula	Not established.
How purple energy determines cleansing strength	Not established.
Whether cleansing removes one or multiple conditions	Not established.
Which impaired abilities can be restored	Dependent on enemy mechanics.
Excess healing conversion into protection	Proposed, not confirmed.
Recovery when already at full HP	Not finalized.
Partial Japanese correctness multiplier	Not finalized.
4. Shield physics and arcade gameplay
Open question	Original position
Absolute versus relative drag rotation	Not established.
Rotation sensitivity	Requires playtesting.
Shield radius	Not established.
Orb collision tolerance	Not established.
Maximum number of simultaneous orbs	Not established.
Exact spawn rate	Not established.
Orb travel speed	Adaptive; exact values unresolved.
Starting shield orientation	Not established.
Orb patterns and formations	Variety confirmed; specific patterns not designed.
Opposite-polarity simultaneous impacts	Fairness rules require validation.
Orb behavior at the boundary between shield halves	Not established.
Score behavior during silence detection	Not established.
Score behavior during speech-recognition processing	Recognition latency must not penalize the player; exact transition unresolved.
5. Difficulty and adaptation
Language difficulty and physical difficulty must remain independent.

The following parameters still need implementation proposals and playtesting:
- Language complexity and response length.
- How much planning time exists before recording begins.
- Initial orb speed and frequency.
- Simultaneous orb patterns.
- Combination difficulty.
- Physical adaptation thresholds.
- When physical difficulty increases or decreases.
- How to normalize recovery across different response lengths.
- How personal bests are compared across different challenge configurations.
The game must remain demanding enough to create meaningful divided-attention practice without making speaking Japanese impossible.

The objective is to become comfortable speaking under pressure, not to maximize stress at the expense of language acquisition.
6. Microphone and device edge cases
No final gameplay policies were established for the following situations.
Situation	Required decision
Microphone permission denied	Determine whether to offer a retry, enable Speaking Mode OFF or use another recovery minigame.
Microphone unavailable	Determine the appropriate fallback.
Speech model unavailable	Determine how to preserve recovery access without granting false spoken evidence.
Background conversation	Establish how to identify unclear or unrelated audio.
Loud ambient noise	Establish reliable recognition and retry behavior.
Player speaks too briefly	Distinguish a valid concise answer from unusable audio.
Player speaks too long	Prevent score farming without penalizing legitimate Japanese.
Player stops speaking to think	Prevent premature submission.
Recording interrupted	Determine recovery, retry and turn-state handling.
Speech recognition crashes	Determine how to restore the challenge safely.
Device loses focus	Establish how recording and gameplay are suspended.
In every case, the game must preserve the distinction between a technical failure and an actual Japanese mistake.
7. Speaking Mode OFF balancing
The substitution mechanic itself is confirmed.

However, the following details remain open:
- Exact probability of each replacement branch. Equal 25% probabilities were proposed but not locked.
- Whether selection is purely random or influenced by learner-model needs.
- How Character Slash timing translates into recovery.
- How Echo Ricochet performance translates into recovery.
- How Grammar Forge stage completion translates into recovery.
- How Vocabulary performance translates into recovery.
- How non-speaking minigames determine the distribution between healing and cleansing.
The selected replacement branch must grant recovery instead of its ordinary combat effect.

No spoken proficiency credit is awarded.

The original decision was to avoid creating another version of Spirit Eclipse solely for Speaking Mode OFF.
8. Visual and audio production
Confirmed visual requirements include the rotating two-sided shield, gold and purple energy, distinguishable polarity symbols and visible performance feedback.

The following remain to be designed:
- Final shield artwork.
- Shield placement relative to the protagonist.
- Exact screen dimensions.
- Orb appearance and animation frames.
- Successful absorption effects.
- Incorrect absorption effects.
- Combo animation.
- Recovery animation.
- Cleansing animation.
- Optional protection animation, if approved.
- Activation sound.
- Absorption sounds.
- Combo sounds.
- Recovery resolution sound.
- Music transition during microphone activation.
Because the microphone affects audio playback on iPhone, the game cannot depend on audible cues during the speaking challenge.

All necessary feedback during recording must be visually understandable.

End of specification and additional Spirit Eclipse appendix.

The five-branch combat structure, simultaneous speaking and shield rotation, recovery role, high-score concept, and Speaking Mode OFF substitution are established design decisions. The unresolved items above are implementation and balancing questions, not invitations to redesign the fundamental minigame without JP's approval.