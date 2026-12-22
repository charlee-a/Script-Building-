# Story Ideation Prompt Bank (adapted from Alderson's prompt method)

Source: Martha Alderson, *The Plot Whisperer Book of Writing Prompts* (2013), which supplies 120 daily plot and writing prompts across four phases of her "Universal Story". This file turns those prompts into **self-questions an LLM runs** when it generates ad story concepts. It works alongside the main Alderson structure files (plot phases and energetic markers) and the Schwartz brief.

**Slots:** `{product}` `{customer}` (the protagonist) `{desire}` (Schwartz mass desire / LF8 root) `{problem}` `{mechanism}` (why the product works) `{antagonist}` (person, force, habit, or the customer's own flaw) `{old_way}` (failed alternatives) `{wound}` `{flaw}` `{gift}` (hidden ability) `{dream}`.

**Hard rules carried over from Alderson:**
- **The customer is the protagonist, not the product.** The product is the tool, ally or catalyst that lets the customer reclaim something they already had. Alderson: the hero's journey is "not to gain something new but to regain what was lost".
- **Every beat must serve the plot.** No free-floating mood shots.
- **Show emotion through body, voice and action**, never by labeling it ("they felt anxious").
- **Never repeat a beat; deepen it.** A returning character, object or location must reveal something new.
- **Wait for the second idea.** Discard the first, most obvious answer to any prompt and take the less clichéd one that is still tied to the theme by cause and effect.
- **Beginnings hook; endings create fans.** Know the ending before writing the hook, because the end is set up in the beginning.

---

## 1. Ad-length mapping of the four energetic markers

Alderson's stories turn on four surges of energy: the End of the Beginning (threshold), the Halfway recommitment, the Crisis (darkest moment) and the Climax.

**Timings live in one place:** use the beat maps in `story-structure.md` §3 (15/30/60/90s, the 150s drama and serials). In short: the beginning takes about 13–23% of runtime depending on length; the crisis sits at about 55–75% for 30s and longer; a 15s ad is a single wave whose crisis fuses with the climax at about 40–60%.

**Scene energy rule ("above or below the line"):** beats where the antagonist or problem controls things carry energy; beats where the customer is calm and in control slow the ad. Follow `story-structure.md` §1.3: **at least 75% of runtime above the line**, never two calm beats in a row, and no calm beat longer than about 2s except the post-crisis breath and the closing resolution + CTA.

**Beat sequencing around any big moment:** (1) preparation and anticipation, (2) the event, (3) reaction and aftermath. If there's room for only one, keep the reaction; it carries the emotion.

---

## 2. Protagonist profile prompts (run first, for every concept)

Fill these in before generating scenes. Each answer must be **filmable** (an action, object, place or line of dialogue), not an abstraction.

1. **Goal (dramatic action):** "Right now {customer} is trying to ___, and we can see it because they ___."
2. **Desire beneath the goal:** "What they really want is {desire}. The visible goal is only the step they think will get them there."
3. **Obstacle:** "What stops them, on camera, is ___ ({antagonist} / {problem})."
4. **Potential loss (stakes):** "If they fail, they lose ___, and this matters because ___ (person, pet, reputation, money, time, self-respect)."
5. **Flaw:** "Their coping habit that makes it worse is ___ (perfectionism, procrastination, people-pleasing, stubbornness, denial, overspending, control)." Alderson: the flaw is armor built after a loss, and in the second half it becomes an antagonist in its own right.
6. **Backstory wound:** "The moment it started was ___. It was small and specific: one remark, one photo, one failure." Hint at it early, reveal it fully only after the crisis.
7. **Fear:** "The thing they dread most is ___. This is precisely what the climax must make them face."
8. **Strength:** "They are already good at ___. Show it in the first beat, then make it fail in the middle and come back changed at the climax."
9. **Hidden gift:** "The ability they lost, forgot or gave away is ___. {product} via {mechanism} gives it back."
10. **Dream:** "Something they long for but believe they can't achieve alone is ___. Plant it early; fulfil it as the closing twist."
11. **Theme (one sentence):** "This story says that ___ about people like {customer}." Check that the theme and the {desire} point the same way.
12. **Mirror character:** "Who in the scene already embodies the trait {customer} needs (an ally, friend, child or rival)? What do they show the customer?"

---

## 3. Beginning prompts (hook and setup)

Purpose: the ordinary world, the goal, the flaw in action, the antagonist's arrival and the threshold. Alderson's rule for the beginning is front story only: no flashbacks, and make the viewer wonder.

- **B1 Moment of change:** "Open at the instant something shifts for {customer}: ___ breaks, arrives, is said, is noticed." Never open on a calm routine without a disturbance in the same frame.
- **B2 Goal in action:** "Show {customer} actively trying to ___ in their own distinctive way (voice, quirk, gesture)."
- **B3 Place with meaning:** "One establishing image where the setting itself presses on {customer}: ___ (cramped bathroom, 6am kitchen, empty inbox, crowded gym)."
- **B4 Sensory signature:** "Out of everything in the room, {customer} notices ___. It shows who they were before {problem}."
- **B5 Antagonist entrance:** "{antagonist} appears as ___ with one memorable trait: ___." If the antagonist is a force (time, nature, a symptom), personify it with sound, a recurring visual or a counter.
- **B6 Flaw reflex:** "When blocked, {customer} reacts the way they always do: ___. The viewer sees the flaw; the customer doesn't yet."
- **B7 Cost to others:** "{customer}'s flaw or {problem} spills onto ___ (partner, kid, coworker, pet)." This raises the stakes cheaply.
- **B8 Ordinary-world attachment:** "What they cling to that will have to go: ___ ({old_way}, a belief, a product, a ritual)."
- **B9 Curiosity gap:** "{customer} can't ___ and we don't know why yet." Withhold the reason.
- **B10 Foreshadow the ending:** "Plant an image or object now that pays off in the final beat: ___." For example, if the win is a confident smile, show the smile hidden behind a hand in beat 1.
- **B11 Symbol to revisit:** "An object, phrase or sound introduced here, ___, returns changed at the climax."
- **B12 Threshold:** "The beat where {customer} can't go back: ___ (orders the thing, says it out loud, closes the old app, walks into the room)." Slow this moment down, and don't reveal yet where it leads.

---

## 4. Middle prompts (struggle, attempts and alternatives)

Purpose: resistance and struggle. The antagonist controls the world, the old rules stop working, and the flaw keeps backfiring. In ads, the middle is where **failed alternatives ({old_way})** and **the mechanism** live.

- **M1 New world:** "Once {customer} commits, the world looks different: ___. Show them studying it and not fitting in yet."
- **M2 First plan:** "{customer}'s plan is ___. The first step goes ___ (worse than expected)."
- **M3 Old way fails:** "They try {old_way} and it fails because ___. Show the failure physically (the expensive cream untouched, the gym pass expired)."
- **M4 Flaw backfire:** "Their usual strength or strategy, ___, falls flat this time because ___."
- **M5 Unwitting antagonist:** "Someone who means well, ___, unknowingly holds them back by ___." (A partner who says "you look fine", a parent with outdated advice.)
- **M6 Surrender of power:** "{customer} hands control to ___ (a habit, an expert, an algorithm, other people's opinion)." This pays off when they take it back at the climax.
- **M7 Ally's hint:** "An ally shows or says ___, a first glimpse of {mechanism} or of the customer's lost {gift}." Keep it a hint, not the solution.
- **M8 Something they hate:** "Put {customer} face to face with what they most hate about {problem}: ___." Hate gives the character depth and a dark side.
- **M9 Asked to break a rule:** "Someone asks them to do ___, which goes against everything they've believed about {problem}." This is the seed of belief change and Schwartz's redefinition.
- **M10 Time limit:** "Introduce a clock: ___ (wedding in 3 weeks, the review on Friday, the kid's recital tonight)." Count it down on screen.
- **M11 Resistance behaviors:** Show avoidance instead of naming it: leaving the room, scrolling, procrastinating, eating, changing the subject, being late, looking out the window, a convenient breakdown.
- **M12 Midpoint recommit (60s+ only):** "Faced with quitting, {customer} recommits by ___. The viewer should feel 'something is coming'."

---

## 5. Crisis prompts (the dark moment)

Purpose: the antagonist's peak, which is also the protagonist's lowest point. Alderson: "the protagonist's crisis is the antagonist's climax." The flaw should **cause or worsen** the crisis. Keep it brief in ads, but never skip it, because without a low point the win has no weight.

- **C1 All power to the antagonist:** "{antagonist} wins this round decisively: ___."
- **C2 The flaw causes it:** "Because of {flaw}, {customer} ___, and it hurts ___ (someone they love, their chance, their self-image)."
- **C3 Loss of everything:** "The worst plausible version for this category is ___ (a photo they untag, a missed moment, a public embarrassment, a scary number)." Keep it proportional to the product and true to the category.
- **C4 Mirror moment:** "{customer} sees themselves clearly for the first time: ___ (literal mirror, reflection in a screen, a candid photo, a child copying their behavior)."
- **C5 Admission:** "They say or show ___, owning their part instead of blaming." This is the turn from flaw to growth.
- **C6 Hollow prize:** "They finally get what they thought they wanted (___) and it doesn't fix it." Use this to show that {old_way} misses the real {desire}.
- **C7 Wound revealed:** "Now reveal the backstory moment: ___. One line or one image, no more."

---

## 6. Climax and resolution prompts (product-enabled transformation)

Purpose: transformation and return. The customer **acts**. The product makes the action possible but doesn't take it for them.

- **E1 Reclaimed gift:** "With {product} working through {mechanism}, {customer} can finally ___, something their old self couldn't do."
- **E2 Same action, transformed:** "Repeat the opening action from B2 or B6, now done differently: ___." This is the strongest proof of change in a short ad.
- **E3 Facing the fear:** "They walk straight into the dreaded situation from profile item 7: ___. This time it goes ___."
- **E4 Taking power back:** "Where they once deferred to ___ (M6), now they ___."
- **E5 Ally assist:** "A secondary character steps in at the end to help finish it: ___." This makes good social proof (a friend's reaction, a partner noticing).
- **E6 Ally's own win:** "Someone close also gets what they wanted: ___." Ripple effect; this hits LF7 and LF8.
- **E7 Dream twist:** "The dream planted in B10 or profile item 10 comes true in a way they didn't expect: ___. It should feel surprising but inevitable."
- **E8 Details of the new self:** "Final frame details that prove the change: ___ (the jar now on the counter, a calendar full, a relaxed shoulder line)."
- **E9 Leave one loose thread:** "End on an open question that the CTA answers: ___." (For example: "What would you do with the extra hour?")

---

## 7. Tension-raising prompts (apply anywhere)

- "What is the **worst** thing that could happen in this beat that is still believable? Use that, or the next one down."
- "Raise the price of failure: who *else* loses if {customer} fails?"
- "Shorten the clock: what if the deadline were tonight?"
- "Make the antagonist smarter: what's the cleverest way {problem} defeats the obvious fix?"
- "Shift power: in this beat, does {customer} lose ground? If not, take some away."
- "End every beat on a small cliffhanger: a failure, an unanswered question or a mishap that forces the next beat."
- "Chain by cause and effect: beat N's reaction must cause beat N+1's action. If you could swap two beats, the chain is broken."
- "Several antagonists at once: stack the symptom, the social judgment and the time pressure in one beat."
- "Nature or circumstance as antagonist: weather, traffic, a power cut. Give the event a thematic meaning, not a random one."
- "Let the customer win a small goal, then add a sense of doom: the relief lasts one beat before {problem} returns."

---

## 8. Twist and reversal prompts

- **The prize is hollow:** "They get {old_way}'s promised result and it doesn't touch {desire}." This sets up {mechanism} as the real answer.
- **The antagonist is the customer:** "Reveal that the real blocker was {flaw} all along, and {product} helps them stop fighting themselves."
- **The helper is the hindrance:** "The well-meaning ally (M5) turns out to be the obstacle; the 'harsh' character turns out to be the teacher."
- **Antagonists become teachers:** "Looking back, each obstacle taught ___." Works for testimonial-style retrospectives.
- **Twist on the old tool:** "Take the object or habit from the opening and use it in a completely new way at the end."
- **Role swap:** "The person who mocked or doubted is now asking where they got it."
- **Dream arrives sideways:** "They chased X and got the deeper Y, the true {desire}."
- **Reveal the narrator:** "The voice we thought was the customer is their future self, their kid or their pet."
- **Mirror character payoff:** "The opposite character from profile item 12 turns out to have been using {product} the whole time."

---

## 9. Prompts by Schwartz awareness level

| Awareness | Story emphasis | Key prompts |
|---|---|---|
| **Unaware** | Long beginning, identification first; the product arrives late as the ally | B1, B4, B6, B9, M8, C4, E2. The hook is a recognizable moment from {customer}'s life, with no category language. |
| **Problem-aware** | {problem} is the antagonist; vivid crisis; fast turn to the fix | B5, B7, M10, C2, C3, E3. Make the antagonist feel personal and present. |
| **Solution-aware** | Middle-heavy: failed {old_way}, then {mechanism} as the "new skill" | M3, M4, M9, C6, E1. The twist reframes why the alternatives failed. |
| **Product-aware** | Skeptic's arc: doubt is the antagonist; proof is the climax | M5 (a doubting voice), C5, E5, E6, "role swap" twist. Story-of-skepticism opening. |
| **Most aware** | Compressed: threshold plus climax only; the deal is the threshold | B12 (buying moment as threshold), E8, E9. Under 15s, with a callback to a known story or character. |

---

## 10. Scene-generation templates (fill-in, one beat each)

- "**[Place]**, **[time]**. {customer} is trying to ___ when ___ happens. They react by ___ (body, not label). We hear ___. The beat ends on ___ (cliffhanger)."
- "Split beat: **then** {customer} ___ with {old_way}; **now** ___ with {product}. The same framing and action make the contrast."
- "POV beat: through {customer}'s eyes we notice ___, ___, ___ (three sensory details that reveal {desire})."
- "Dialogue beat: {antagonist or ally} says '___'. {customer} answers with ___ (word, silence or action) that shows {flaw} or growth."
- "Summary beat (montage, 2–4s): days or weeks pass as ___ repeats, compressing the routine before the next real scene."

**Emotion direction bank** (for performance notes; always show these through behavior): exhausted, confused, guilty, suspicious, frustrated, embarrassed, ashamed, overwhelmed, lonely, jealous, anxious, hopeful, relieved, smug, mischievous, courageous, elated, empowered, accepting, amused. Plan for the customer's emotion to **change within each beat**, not only across the ad.

---

## 11. Format variants

- **AI drama / micro-series ads:** the concept chooses 3–5 episodes using the splits in `story-structure.md` §3.7, and every episode but the last ends on an energetic marker. Draw the first episode from B1–B12 (ending on the threshold), the middle episodes from the M-prompts (ending on a reversal or the crisis), and the final episode from the C7 and E-prompts. Each episode must work on its own: hook, a tension turn, and an unresolved question. The product appears in every episode (in the background, mentioned, rejected, then used), is taken up as the ally only after the crisis, and never solves the problem off-screen.
- **Music / song ads:** verse 1 = ordinary world and flaw (B-prompts); pre-chorus = the struggle and failed {old_way} (M3); bridge = the crisis or mirror moment (C4); final chorus = the transformed repeat of the opening line (E2) plus the dream twist (E7). The chorus hook carries the {desire} in plain words.
- **Testimonial / UGC:** run the full arc in past tense, with the speaker as protagonist: "I used to ___ (B6) … I tried ___ (M3) … the night ___ (C3) … now I ___ (E2)."

---

## 12. Concept QA (run before handing off)

1. Is {customer}, not {product}, the one who acts at the climax?
2. Does the ad have a visible low point before the win?
3. Does the closing beat echo the opening beat in a transformed way?
4. Is every beat caused by the one before it?
5. Is the flaw or {old_way} shown failing on screen, not described?
6. Is emotion shown through behavior?
7. Is the theme sentence true to the Schwartz {desire}, and is the product's role in it believable given {mechanism}?
8. Was the first idea discarded for a less clichéd one?
