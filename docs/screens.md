# Screens and layout

Design decisions on the screens every format shares: the phone frame, the draw screen, the trick rings, help and the walkthrough, achievements, the record screen, Home and Settings, sound. Read before changing what a screen shows or where.

It was moved here from `CLAUDE.md`, which had grown to some 5,000 lines, and is kept verbatim in the order it was written — so "this file" in the text means `CLAUDE.md`, and a later paragraph can supersede an earlier one. When a finding changes, add it here (or to the code's own doc comment, if it is about one piece of code) rather than to `CLAUDE.md`.

**Done.** The rules engine: draw phase, auction, trick play, deal and rubber scoring, and the
player-view projection. Fully playable headlessly.

**Done, deliberately rough.** `apps/web` plays a full rubber against a bot that picks uniformly at
random from the legal actions — draw phase, auction, 13 tricks, deal scoring, part-scores and
vulnerability carried deal to deal, rubber bonus, new rubber, and a scorepad showing every deal of
the rubber. The play screen is plain on purpose. 208 tests across the four workspaces, typecheck
clean.

The rubber is *derived*, not accumulated: `useGameSession` holds the rubber as it stood before the
current deal and computes the standing including it, so re-rendering cannot score a deal twice.
`nextDeal` is what commits it.

The whole app is capped at a phone's width and centered, since every screen is laid out for a hand
holding a phone — on a desktop monitor a full-bleed layout makes rows of buttons absurdly wide
rather than usefully bigger.

**The width cap alone was half the answer, and the other half is the height.** Capped horizontally
and not vertically, the app on a desktop is a 28rem column stretched to the whole window: a strip
rather than a phone, with `justify-between` spreading one screen's content over three times the room
it was designed for. So above 480px wide *and* 720px tall the frame caps its height too and becomes a
card on a ground — rounded, a hairline to read as a device edge, a shadow to lift it off the
`--color-table-dark` that `body` already paints. No new colour: the ground is the app's own token and
switches with the theme.

**Gated on height as well as width**, so a landscape phone or a short window stays full-bleed rather
than becoming a letterbox, and the 900px cap is generous enough never to bind on a real phone in
portrait — the tallest are 932 CSS pixels, and a gap above the board on an actual phone would be this
bug in reverse.

Two things that made it more than a one-liner. `html` has no height, so `body` and `#root`'s
`height: 100%` resolve against an auto containing block and collapse to their content — which never
mattered while the frame set its own `100dvh`, but centering needs something to centre *in*, and a
container as tall as the card centres nothing. And `min(100dvh - 4rem, 900px)` is invalid without
`dvh` support, where the whole declaration drops and lands back on the full-height rule — the very
strip this exists to stop — so it carries the static fallback the class next to it already documents.

**Done, and the part that got real attention.** The draw screen, specified in `REQUIREMENTS.md`
§1.3 and animated with Framer Motion. Each turn plays out as two cards leaving the stock, one
landing in a hand and one in the discard. This is not decoration: the destinations *are* the
keep-or-reject choice, and the animation is what shows you your own card 2, which the rules
require and the first build silently omitted. All draw-phase pacing lives in `game/timing.ts` —
tune there first if the 26 turns drag.

**`useShownPhase` decides during render, and the reason is worth keeping.** It holds the outgoing
phase so the last thing that happened in one gets the same ending as everything before it, and it
used to set that hold in a layout effect. A layout effect runs before *paint*, which is what it was
chosen for — but after *commit*, and that is a real difference: for one committed render the hook
reported the phase the engine had reached rather than the one still on screen. Nobody saw it. Every
passive effect reading it did, and the victory horn was keyed on exactly that — it sounded once on a
"complete" that was never a screen, and again when the screen arrived. **A phase that has to be held
is a pure function of the transition, so it belongs in the render, not in an effect after it.** The
same change fixes it in the other direction too: a stale `held` was a frame of the last phase at the
start of the next one.

The horn is also armed once per *match* rather than on the rising edge of that screen, which is
belt-and-braces on purpose: a final score can be reached, left and reached again — a remount, an
effect either side of the release — without a second match having been won.

**Card size is allocated by how badly a mis-tap would hurt — §1.5 — and getting there cost two
reverts of the same mistake.** Both were "draw the opponent's hand at your hand's size", first on the
play screen and then on the draw screen, justified as symmetry and then as "their hand growing is the
subject of that screen". Both shipped and both came back. The rule that replaced the reasoning:
**nothing you cannot touch should compete with something you can.**

Two things worth keeping from it. A change about two hands matching has to cover both screens that
draw two hands — `DrawPhase` keeps its own opponent row rather than sharing `PlayPhase`'s, so grep
`CardBack size` before believing that kind of change is done. And the size jump at the reveal, which
I cited as evidence the rows were inconsistent, is actually what marks the moment their cards stop
being a number and become information; I read a meaningful transition as an accident.

What survived is the hairline on both screens and one spacing rule for every row of cards
(`spreadStep`).

**The hairline itself took three placements, and the test that finally settled it is worth reusing:
read each player's side outward from the middle of the table and compare the two as sequences.** Every
wrong version looked defensible on its own screen — below their whole side, then between their dots
and their label — and the disagreement only showed up written out side by side, where one side read
label/dots/rule/hand and the other did not. Settling it moved their seat label below their hand, so
there is no seat asymmetry left to chase.

**Not started.** The dev control that force-drops the socket, which §3.6 calls the only way to
exercise reconnection deliberately rather than hoping. Nothing persists a rubber across a refresh
in the robot game. And the play screen has one considered thing on it now — the ring below — and
otherwise still none of the polish the draw screen got.

**The play screen counts down the tricks each side needs, and the design took seven passes to get
small.** §1.6 has the rule and the several rejected versions; what belongs here is the engineering.

**The arithmetic is `trickOutlook` in the engine, not in the component** — declarer needs level + 6
and the defender 8 − level, which is a rule, and `scoreDeal` now reads its own requirement from the
same function so the rings and the score cannot disagree. `packages/engine/test/outlook.test.ts`
pins exactly that across every level and every possible trick split, which is the test to keep.

**Both rings hang off the trick slots, in `PlayPhase`, and that is the third placement.** Each sits
eight pixels off its own seat's played card, so which is whose is answered by position and needs no
label or colour. The two rejected placements are in §1.6; the one worth knowing here is that they were
at the right edge of the two hand rows first, in two different files — `PlayPhase` and `GameBoard`'s
footer — which was both harder to change and wrong on screen. A ring changes only when a trick
resolves, and that is exactly the moment nobody is looking at the edges.

They are `absolute` inside `Slot` rather than items in the row, which is what keeps them off
`spreadStep`: in the flow they would be one more thing thirteen cards have to make room for, and §1.5
does not trade the size of the cards you tap for anything.

**Neither ring is keyed on `view.phase`, and a version that was shipped broken.** The engine
completes a deal the instant its thirteenth card lands, so `view.phase === "play"` unmounted both
rings in the same render that would have drawn the check — every deal settled on the last trick, which
is most of them, showed nothing. `PlayPhase` only renders while the *shown* phase is "play", and that
window stays open for the last trick's hold and sweep, so the condition is just "is there a contract".
What ends the rings is the slots unmounting at the reveal.

**The reveal is one event, and the result headline used to jump the queue.** `revealedHands` goes
non-null the instant the thirteenth card lands, and the headline branch was gated on that alone where
the opponent's hand, both slots and the seat label all wait for `swept`. So a headline and its score
columns arrived in a band that had been holding one line, and everything below — the played cards and
the hand under them — visibly shifted down while the last trick was still sitting there. Gated on
`swept` now, so the hands turning face up, the slots clearing and the headline are one moment.

Worth noting what it cost to leave: nothing was *missing* during the hold, since the phase is over and
no lead or claim line is due either, and `min-h-10` already holds the height. The band is simply empty
for a beat, which is what it should have been all along.

**The test that missed it had explicitly skipped it** — it walked until a deal was decided and then
bailed if the deal was over, which is exactly the case. There is now a test for the last trick that
was checked against the bug: restore `view.phase === "play"` and it fails. Note it has to settle
*inside* the hold, since a full `settle` runs the sweep and the reveal that follows removes the rings.

**Both rings are computed in one expression rather than two.** They were two
expressions in two files briefly, and the divergence that caused is worth keeping: this seat's read
the *shown* phase, which stays "play" through the last-trick hold and the reveal, so it outlived
theirs and the two sides of the table disagreed about whether the deal was still being counted. One
expression for the pair is the fix, not a matching pair of conditions.

**A preference in the "Testing only" panel is unreachable, and this happened.** The trick-count
toggle shipped inside the `playtester` block, which is gated on an account flag — so the only people
who could switch it off were the ones who had volunteered for unfinished behavior. §3.6 has always
said what that panel is for; the mistake was putting an ordinary matter of taste in it because that
is where the neighbouring rows happened to be. `test/settingsRows.test.ts` now renders the screen
with the flag off and walks a list of the rows everyone must be able to reach, with the panel's own
heading asserted *absent* so it cannot pass by rendering the gated version.

That test also needed `vitest.config.ts` to carry `define` values for `__APP_VERSION__`,
`__BUILD_ID__` and `__BUILD_TIME__`. They are Vite `define` substitutions rather than real globals,
so any component that prints one throws a bare `ReferenceError` under the runner — which is why no
test had rendered this screen before.

**The trick count is back, inside the ring, and that reverses a decision recorded here.** A numeral in
the middle was drawn and dropped on the argument that a discrete ring already carries its own number, so
the two together said one thing twice. **That is true of the information and false of the reading**:
counting nine lit segments out of ten, at a glance, mid-trick, is work — and the count had meanwhile
left `ContractBar`, so there was nowhere else to look. Reported as wanting to know the tricks taken from
time to time, which is evidence about the reading that the original argument could not have had.

It costs a bigger ring — **44px against 32** — because a numeral inside a 32px ring is about eleven
pixels of type. Affordable here and nowhere else on this screen: the rings are absolutely positioned
beside the trick slots, so they take no room from the cards, which §1.5 does not trade for anything. The
offset grew with them, to `-right-[3.25rem]`, keeping the same eight pixels clear of the card — left at
40 a wider ring would have crept back over the thing it sits beside.

**The numeral needs no new state and cannot disagree with the ring**: `target - need` already *is* the
tricks that seat has taken, and it saturates at the target exactly when the ring is replaced by the
decided disc — so the one position where the two could differ is the one where the numeral is not drawn.
`test/trickRing.test.ts` checks it against the engine on every trick of a whole deal rather than at one
position, and counts both the live and the decided readings so a walk that never reached either fails
instead of passing.

**The ring has one live colour, and two escalating ramps were built and deleted to get there.**
White resting with amber at the edge, then amber resting with orange one trick out and white at the
edge itself. Both were a colour on one ring restating what the *other* ring was already saying in
tricks, and tricks are the clearer channel — so `TrickOutlook` lost a `jeopardy` state, a `tight`
state and the `slack` field they were cut from on the way back out. **If a third ramp gets proposed,
this is the argument against it**: with both seats' counts on screen, "you are in trouble" is already
drawn.

**Reaching the target turns the whole ring green and keeps the count**, and it was a green disc with a
check until the numeral came back. The disc was argued for here on the grounds that a ring is live and a
disc is decided — a green disc cannot be misread as progress where a nearly-complete green ring could.
That held while the ring carried no number, and it **cost the number**, because the disc covered it
exactly when overtricks become the interesting part.

The ambiguity it guarded against does not arise: `lit` reaches `target` only when the target is reached,
so **a full ring is a decided ring** and there is no nearly-complete green one to confuse it with. The
numeral turns green with the segments rather than staying white, so the mark reads as one thing.

**Only one ring can ever be green**, because a seat reaching its target and its opponent being out of
reach are the same event: the targets sum to fourteen against thirteen tricks. It is green on either
ring — it marks that side reaching its own target, the same mark for a contract made and a contract set
— which is why `TrickRing` does not know whose ring it is at all. `trickRingLabel` still takes `mine`,
because a sentence has to name somebody where a shape does not.

**The numeral is passed in rather than derived, and that is what the change forced.** `target - need`
saturates — `need` is zero once the target is reached — so a declarer who made an overtrick would have
read as the contract exactly. Harmless while a disc covered the number; wrong the moment it stays.

**The outcome sound moved from scoring to the deciding trick, and that gave the verdict two possible
sources.** So it is a latch, not a rising edge — whichever of the deciding trick and the score
arrives first is the announcement and the other is silent. This file has now recorded the same
double-announcement bug three times (the fog horn, the unlock chime, and this), which is why
`test/trickRing.test.ts` asserts the count rather than merely that it fired. It also stopped being a
fact about the *contract*: it used to be handed `score.detail.made`, so a defender who had just
broken a contract heard the triumphant chime for it.

**Help now has a scoring page, and it exists against an argument that was right.** `HelpOverlay`
deliberately said nothing about scoring, on the grounds that a scoring table written out by hand is
a second account of the rules with no way to stay honest as the first one changes — "the one kind of
help worth less than none". That objection is not waved away, it is **answered**: every figure on
the page is asked of the engine's own scoring functions through `game/scoringFacts.ts`, so nothing
is typed out. 3NT, 4♥ and 5♣ are *searched* for as the cheapest level reaching `GAME_THRESHOLD`
rather than stated; the doubled penalties come from `undertrickPoints`; honors come from
`honorsFor` handed a constructed holding. `GAME_THRESHOLD`, `GAME_BONUS` and `matchBonusFor` were
exported from the engine for exactly this and nothing else.

**`test/scoringPage.test.ts` is what makes the page allowed to exist**, and it computes its
expectations from `@hb/engine` directly rather than from `scoringFacts.ts` — comparing the page
against the module feeding it would pass whatever either said. Checked against a real drift on the
way in: hardcoding one figure in the table fails it.

**Its own destination rather than a section, for two reasons that are not about length.** The help
screen states at the top that it assumes you play bridge and covers only the differences — and
scoring is the first thing in this app written for somebody who does not. And it is what a person
opens *during* an auction, which is not a moment for scrolling past four collapsed headings.

**The one opinion on it is the last block, and the trap it avoids is worth recording.** The obvious
beginner rule — "bid what you are sure you can make" — is literally `simpleBidder`, which is what
Kitchen plays and what measured **−464 points a rubber** against pricing contracts properly. So the
page teaches the *scoring* and lets the consequence follow: the worked example shows eleven tricks
in hearts scoring 90 below and 60 above at 3♥ against 120 and 30 at 4♥, same tricks, and only one of
them a game. Both rows are computed, so if overtricks ever counted below the line the argument would
change with them.

**The tables are real `<table>` markup rather than a grid of spans**, which is the same lesson the
record screen's row test taught from the other side: a test that selects on a padding class breaks
when a second control shares it, where `caption` and `tbody tr` are what the thing actually is.

**There is a walkthrough now, and it covers the draw and nothing else** (`REQUIREMENTS.md` §1.3a).
A four-step spotlight **tour** on the first turn, then two **notes** on the second and third, because
the auction and the play are ordinary bridge while the draw exists nowhere else.

The tour and the notes do different jobs, and it was built as notes alone first, which was wrong: the
notes explain the *rules* while the tour names the *screen*, and roughly half the draw screen carries
no label — the opponent's hand row does not say whose it is, and the turn-track dots say nothing at
all. The counter-argument, that a tour would restate the labels the two cards already have, is true
of those two cards and false of everything else on the board. The notes stay notes because there is
nothing for them to point at: "the card you threw is gone" is a fact about a place that deliberately
does not exist.

Not a scripted deal either — every deal teaches the mechanic identically, and a hand-picked seed is
only needed to teach strategy. Robot game only, since at a table the other seat would be watching
somebody read with no idea why. **What a tour step may describe is decided by what its cutout frames**, which is a real constraint
and caught the dots. The `opponent` step anchors on their row of card backs only, so their turn
track is outside the highlight and the tour says nothing about it — that fact lives on the rules
screen instead, which is where a fact with nothing to point at belongs. The `you` step does take in
the turn track along with the hand, so that is where the dot colours are named. Grep the anchors in
`DrawPhase` before writing copy about a part of the screen.

`walkthrough.ts` holds the copy; `Spotlight` does the cutout with one
element and a 9999px `box-shadow` spread rather than four bands agreeing on a rect. `DrawPhase` keys
the notes off `handSizes[me] + 1`, and a gap in the numbering would mean a walkthrough that never
completes and so restarts every deal — there is a test for that. Done is stored when the *tour*
finishes rather than the last note, so walking it and then leaving does not earn a second tour.

**Achievements have three tiers and for a long time drew them all in one amber.** Bronze, silver and
gold *is* the ranking, and both places that show it — the unlock notification and the Achievements
screen you go to afterwards — rendered a held tier as `bg-amber-200/15 text-amber-100` regardless of
which tier it was. So earning a gold looked exactly like earning a bronze, which is why the
notification did not land as a reward: the one fact it was announcing was the one fact it did not
draw. `--color-tier-*` are the metals, per theme, and `ui/tiers.ts` is the single vocabulary both
screens read so they cannot drift apart again. Warm/cool/warm is deliberate — two warm metals are
hard to separate at badge size, and silver sitting cool between them is what makes three colours read
as a ranking.

The toast is built around the badge rather than as a row, and has one control instead of three. What
was *not* changed, having been argued for and then dropped: an unread mark on Home, moving the
announcement inline into the hands reveal, and reserving ceremony for the rare tiers. All three were
a redesign of the notification's architecture off a complaint about how it looked — and the premise
was wrong anyway. Unlocks are rare (the counter families cross at 50, 250 and 1000; most of the rest
are once-ever), so a modal every few sessions is a moment rather than an interruption.

**An unlock has a sound now, and a way to be looked at without waiting for one.** The cue is four
bells up a major triad with a shimmer over it, and the hard constraint was *not sounding like a made
contract* — that one is a rising three-note triangle chime at 523/659/784 and an unlock lands seconds
after it on the deal that earned it, so two rising chimes in a row would read as one event
stuttering. This starts where that one ends, climbs an octave above it, and is sine rather than
triangle, which reads as a bell where the other reads as a beep. The whole figure is offset a quarter
second so it arrives *after* whatever the deal had to say.

It fires on the rising edge of `justUnlocked`, not on "is non-empty" — the list accumulates, and over
a network the server pushes deal unlocks and rubber unlocks as separate messages, both of which can
land before anybody taps the notification away. That is one announcement. `test/unlockSound.test.ts`
pins it, and it is the same bug shape as the double fog horn, which is why it has a test at all.

**"Preview an unlock" in the testing panel** shows the notification with a bronze, a silver and a
gold at once and plays the cue, because unlocks are far too rare to check by playing — and it is the
only way to compare the three metals side by side. What it does *not* exercise is the detection:
whether a real unlock reaches `justUnlocked` is `useAchievementTracker`'s business against the
computer and the server's at a table, and nothing in the preview stands in for either.

**Every family has its own glyph now, and the trophy stood for all thirteen before.** A Grand Slam
and Hands Played were the same icon on both screens that show one, so the notification announced a
title without saying what kind of thing it was. `FamilyIcon` in `icons.tsx` holds them; the trophy
stays on Home, where it stands for the idea rather than for a family, and on Take the Rubber, which
is the one achievement that actually is a trophy. Played/Won/Lost share a base — the same three cards
with a chevron up, down, or absent — because they *are* one family of three and played is the
superset. All thirteen are built from rectangles, straight lines and simple polygons rather than
fitted curves: at badge size a bezier suit pip is a smudge, and a shape assembled from primitives is
one whose result can be predicted from reading the source, which matters when there are thirteen of
them and no way to see them from here.

**Resetting achievements is a checkbox on the record reset, not a button of its own.** The argument
for taking them automatically is real and is about the *counters*: Hands Played is a running tally of
exactly the matches being deleted, so leaving it behind leaves a count of 257 outliving the 257 hands
it counted. The argument against is about everything else — a record is relative and ongoing, so
clearing it is a fresh start against the people you play, while a collection of titles has no fresh
start and a new season is no reason to give up a Grand Slam made in March. Two different wishes, so
the caller says which; off by default, since it is the less destructive reading.

Server-side it is `{ achievements: boolean }` on `POST /api/results/reset`, and **absent means no** —
which is both the safe reading of a body the route did not used to take and what an older client
still in circulation via the service worker gets. Deletes are scoped to the verified account and
nothing else can reach them: there is no admin path, and the three branches (off, on, no body at all)
were each checked against real local D1 rather than read.

**A held tier implies every tier below it, and nothing used to say so.** Each tier was awarded from
the single highest threshold a deal reached, so setting a contract by seven awarded the Axe in gold and
never in silver or bronze — the screen showed a gold badge above two locked rows, and the only way to
fill them in was to set another contract by exactly five. Reported from real play, and it reads as
broken because it is: the tiers are a ladder.

`withImpliedTiers` in the engine is the rule, and it is a rule rather than a table of exceptions
because every tiered family here is a ladder — a redouble cannot happen without a double, a grand slam
takes the twelve tricks a small one needed, a thousand hands contains fifty. A family whose tiers are
genuinely not a ladder would have to opt out and would owe an explanation.

**Applied on read as well as on write, which is what repairs the accounts that already hold a bare
gold.** No migration: the stored rows stay short and the answer comes out right anyway, which is the
same reasoning `ratings.ts` recomputes ratings for. It is idempotent, and it is applied where the badge
list *enters* the client as well as on the server's way out, so a phone running an older bundle against
a new server — or the reverse — still draws the ladder correctly.

**`REQUIREMENTS.md` has no section on achievements at all** — the feature was built without one, so
what each family is for and why it exists lives only in `labels.ts`. Worth writing before the next
change to them, since the code is currently its own source of truth here.

**A row of five dim figures is unreadable, and the fix was mostly subtraction.** The record screen's
per-format summary ran "20 matches · 146 deals · 12,430–11,789 pts (+641)" at 12px in 40% white, and
that was four problems rather than one: **"N matches" is won plus lost**, already stated by the
`13–7` directly above it; **the point totals wore a bare `N–N`**, the same shape as the record, so
the eye had to work out which kind of pair it was reading; counts, points and a signed difference
**shared one separator** despite being three kinds of number; and none of it had the contrast of
something meant to be read.

It ended up as **one line per opponent and format**: `name · won–lost · margin`, and nothing else.
Two fuller versions were built on the way — a sentence of middot-separated figures, then four
captioned columns — and the columns read well; they just cost five lines for an opponent who has
played both formats, on a screen that is a list of one or two people. **A standings list is scanned,
not read.** So it holds the two things being compared and hands the rest to the match list below it,
where every individual game already appears with its own points.

Everything dropped was either duplicated or available elsewhere. "N matches" is won plus lost. "Last
played" is what the list's own most-recent-first sort says — `whenPlayed` and its thirteen assertions
went with it, rather than being left behind for a display that no longer exists. The point totals and
the per-deal margin are in the match list. **The per-deal figure is the one worth remembering**,
because it was right on its own terms — a total of +641 means nothing until you know it took 146
deals, the same lesson as everything in `bench/` — and it still lost to the line budget.

**A row opens on a tap, and the history it opens into had to come down with the record.** The panel
carries what the columns cannot: the exact point totals the bar only draws as a proportion, every rate
derived from them, and that opponent's own matches. The captions come back inside it, which is
affordable there and was not on the row — there is one open panel rather than one per opponent, which
is exactly what made a captioned table cost five lines a person.

**It could not be a second request.** `opponentKey` is handed out positionally per response —
`opponent-0`, `opponent-1` — so it is deliberately not an identifier a client can send back; a new
opponent shifts every key after it. `recordsFor` already reads every row to tally, so the matches ride
down on `OpponentRecord.matches`, capped at `MATCHES_PER_OPPONENT`. **The cap is why nothing treats
`matches.length` as the number played** — `won + lost` is that, and the panel says what it is not
showing rather than presenting a partial history as a whole one. It is also empty from a server too
old to send it, which has to read as a record with no history rather than as an error.

One at a time, because a panel breaks the column alignment where it sits and that alignment is the
whole reason the table works. And the row is a real `button` with `aria-expanded`: a decorated `div`
would leave the keyboard and a screen reader with no way to know the panel exists.

**Deals won and lost is not available and should not be added.** `results` records a match winner, a
deal *count* and each side's points; there is no per-deal outcome, so it would need a column blank for
every game already recorded. It is also weaker than the margin beside it: a deal can be passed out
with nobody winning it, and a rubber is settled in points.

**The sound stopped coming back, and the cause is a state the spec does not have.** Reported as it
just stopping mid-session with nothing to do but restart the app. `AudioContextState` names three
values and WebKit has a fourth: an `AudioContext` on iOS goes to **`"interrupted"`** when something
else takes the audio — a call, Siri, an alarm, another app, the phone locking. `soundEffects.ts`
tested for `"suspended"`, which that is not, so it never resumed and every cue afterwards did
nothing.

**Testing `!== "running"` is the fix and is better than naming the state**, which TypeScript's own
type does not contain — and it covers whatever WebKit adds next. A **closed** context is replaced
rather than resumed, since `resume` throws on one and iOS closes the context of a page it has
evicted.

**The second half is the one that made it permanent.** The gesture listener that unlocks audio was
`{ once: true }`, on the reasoning that unlocking is a one-time thing. True of the *first* unlock and
false for the rest of a session: an interruption arrives long afterwards, and by then the only
listener that could revive it had removed itself — and WebKit honors a `resume` **only** inside a
gesture handler, so there was no remaining moment in the app's life when the resume could legally
happen. It stays attached now; the cost is a state comparison per tap.

**`{ once: true }` deserves suspicion wherever the thing it guards can be undone.** It is right for a
one-way unlock and wrong for a condition that can recur, and the two look identical at the call site.

`test/soundRevival.test.ts` drives the listener rather than playing anything, because that listener
is the only place a resume is honored at all. Its anti-vacuity half is that a *running* context is
left alone — a listener resuming on every tap regardless would pass the interruption test while
noticing nothing. Checked by restoring both halves of the fault: two of its five fail.

**What is being played moved from Settings to Home, and the test is not when a setting is read.** All
of them are read once, when a match starts — the useful question is **how often the answer changes**.
The format changes session to session; how hard it plays, which computer and the two dials beside them
are set once and left for months, so they stay put and keep their "takes effect on the next match"
caveat, which is fair for something touched twice a year. Moved rather than copied: a preference in
two places can disagree with itself. `test/homeFormat.test.ts` holds it there, because
`settingsRows.test.ts` structurally cannot — its list is of rows everyone must be able to *reach*, and
a format row in either place satisfies it.

**A surface that fills the screen says "Back"; a panel floating over what you were doing gets a
cross.** The question is not where you came from, which varies -- Help opens from Home, from Settings
and from the middle of an auction -- but whether the thing you were doing is still on screen behind
it. If it is, you are dismissing something; if it is not, you are going back. By that rule Help and
Settings were the only two wrong: both are `absolute inset-0` over an opaque ground, so they are
screens wearing the word "overlay" in their filenames, and they said "Close" while the record, the
achievements, the account page and the scoring page all said "Back" from the identical position. The
rule is written on `Overlay` itself, which is the component the other half of it belongs to.

**The replay order is a setting, because the three orders are different games rather than three
arrangements of one.** Back to back makes the comparison immediate and recall complete, so the board
turns purely on what each side did with one stock; halves is what a duplicate evening is, and working
out which board you are on is part of it; shuffled has no floor at all, because a floor is what would
stop it being shuffled. `minGapFor` therefore applies to halves alone. Every order still deals each
board exactly twice with the replay after its first run, and **all three cancel between identical
players** — asserted, because that is the property the format exists for.

Agreeing it at a table takes both seats, on the same reasoning duplicate itself does: there is no
"shorter wins" between two different games, and an order nobody asked for is one handed over unasked.
A disagreement falls back to halves, which is also the default.

**The row lives in Settings, not on Home, and it moved there on Home's own test.** What is being
played is on Home because the format changes session to session; the order does not -- it is how you
like duplicate played, set once and left, the same shape as the pace. It was on Home only because the
*format* is, which is a reason about where its neighbour lives rather than about how often the answer
changes. It also cost a fixed line on the one screen that must not scroll, in service of one format in
three. Shown to everybody rather than only while duplicate is chosen: a row that comes and goes is one
nobody can find when they want it, and `test/settingsRows.test.ts` holds it on the list of rows
everyone must be able to reach.

**Home fits without scrolling now, and the three ways to reach a person are one row.** "Find an
opponent", "Start a table" and "Join a table" were three full-width buttons with a line of description
each -- about 240px, on the screen with the least to spare. They are a row of three cells now, each
two lines (Find / whoever is free, Invite / send a link, Join / with a code), with the "needs an
account" line said once underneath instead of three times. The primary button stays full width,
because it needs nothing and is what most taps are. Two lines per cell rather than one: a bare "Find"
does not say what it finds, and a shared caption reading "whoever is looking, send a link, enter a
code" makes the reader match three phrases to three buttons by position, which is a puzzle rather than
a label. `overflow-y-auto` stays as a safety net -- clipped is worse than scrolled -- but nothing is
meant to reach it.

**The two boxes are Rubbers and Duplicate, and the rubber cell is Standard.** The first box was called
"Games" because the natural mirror of "Duplicate" is "Rubbers", and that collided with the cell called
Rubber inside it — a family sharing a name with one of its own members reads as though the other member
is an exception to it. Renaming the cell removes the collision rather than overruling it, and the two
boxes then name the thing that actually separates them: **rubber scoring against a board settled where
it is played**. "Games" named a *length*, which the line underneath already says.

**A rule sits between the two cells of each box**, inset top and bottom. Without it the pair reads as
one wide control with a highlight somewhere in it: the selected cell carries a background and the other
carries nothing, so on the unselected side there is no edge at all. Inset rather than full height,
because a rule meeting the box's own border makes a grid of four boxes out of two — which is the thing
the `fieldset` exists to avoid saying.

**And every format now names its family on the record**: `Rubbers – Standard`, `Rubbers – Mirror`,
`Duplicate – Replay`, `Duplicate – Doop`. Home can leave the family to the box a cell sits in; a record
row has no box, so a line reading "Doop sessions" beside one reading "mirror matches" gave a reader no
way to tell which of them are scored the same way. It also makes the ordering legible rather than merely
true — `FORMAT_ORDER` puts the rubber-scored formats first, and with these names that grouping is
visible.

**A single game stays "Single game", which is the one asymmetry and is deliberate.** It is not a third
rubber variant — it is the standard rubber at a length of one, which is exactly what `RubberFormat`'s
two values say — so naming it as a sibling of Standard and Mirror would invent a distinction the stored
data does not have.

**And the record breakdown sorted Doop first, because `FORMAT_ORDER` never got `"field"`.** `indexOf`
answers −1 for a format it does not know, which sorts ahead of `rubber` at 0 — so the newest format
silently led every opponent's list. **Fifth time a list of formats has failed to be widened**, after the
two validating readers, `formatFor`'s board count and the passed-out sentence. It is checked by the
compiler now: a type-level assertion that the list covers `MatchFormat`, which fails to compile the next
time one is added — the same guard `preferredFormat` and `helpOverlay` already carry. Verified by
dropping `"field"` and watching three errors appear.

**The row is two cells now, because "One game" was never a third format.** It is a rubber that stops
at the first game, which is exactly what `RubberFormat`'s two values already say — so sitting it
beside Duplicate made the row mix categories: two of three cells were the same game at different
lengths and the third was a different game. The row holds the two games that genuinely differ, and how
long a rubber runs moved to the line underneath, where duplicate's length already lived. Both formats
state their length in the same words now, which is the argument for a two-stop stepper over a toggle.

**Nothing stored changed, and that was the constraint.** `preferredFormat` still keeps `"game"` or
`"rubber"`, `matchNoun` still says which, and a single game is still recorded and rated as one. It
matters because `ratings.ts` pools the formats and a match recorded under a new name would quietly
leave the pool — so this is a truer description of two existing values rather than a re-modelling of
them. No new stored setting either: the cell and the stepper are both derived from the one format
value, so there is no second source to disagree with it.

**And the format row now says what it is choosing.** Three words sat at the top of the screen with a
line under them explaining whichever was selected, so somebody meeting it could read "Best of three
games" and still not know that was one of three answers to a question nobody had asked. A
"What you're playing" label above the row is the question.

`scheduleKindOf` reads the order back off a session's own schedule rather than storing it twice, so a
new session inherits how the last one was played with nothing to disagree with itself about.

There was a `DUPLICATE.md` while this was being built, deliberately temporary and deliberately never
cited from here or from `REQUIREMENTS.md`. It is gone: the rules are §1.8, the choice is §3.6a, and
the engineering is above. **A working design document earns its keep only while the design is
unsettled** — kept afterwards it becomes a third account of the rules with nothing keeping it honest,
which is the argument `HelpOverlay` already lost once over the scoring page.

**A drawn match read as "Lost" in both match lists, for as long as draws have existed.** `won` false
with `drawn` true is a draw and `won` false with `drawn` false is a loss — and both lists read only
`won`. Reported as a record showing three losses beside a recent-form line counting two and a draw: the
form line was right, because it was written after draws existed and read both fields.

**The server already had this exact rule as a function, with the argument for it written out** —
`outcomeOf`, kept because "a rule about hidden state should have one testable answer rather than a
comparison repeated at four call sites". The client had the same rule, two call sites, and no such
function. It has one now, returning the *kind* rather than a class name: the two lists paint it at
different weights, and a composed class like `` `${ink}/80` `` is one Tailwind cannot see to emit.

A draw takes neither side's colour, since amber would read as a quiet loss.

**Nothing covered a drawn match in either list**, which is why the change passed 449 tests before a
test for it existed. The new one asserts the label *and* the form line together, because their
disagreement is the failure rather than either alone.

**The record gained a recent-form line and a range, and the range was briefly on the wrong screen.**
`Recently 8–2` over the last ten, because a lifetime tally cannot say how somebody is playing *now*.

**Best and worst belongs to the record, not to a session.** It went on the session pad first, where it
said which *board* of the eight was best — a fact about one sitting, and one already legible from the
rows above it. On the record it says which *session* was best, which is what a mean over dozens of them
cannot: a board is scored by rank, so eight boards is a short sample and sessions swing widely around
their own average. Absent when every session placed alike, which would invent a spread the record does
not have.

**It replaced a repetition rather than being added beside one.** The Score line read "over 31 sessions"
directly above a Matches line reading "31 played" — the same number twice, on a panel whose whole job is
to fit a history into a few lines. And `Hands` became **`Boards`** for this format: a Doop session's unit
is a board, played once and ranked against a field, so counting hands was true and read as the wrong
quantity beside a column of placings.

- **Draw-phase pacing is settled: fast.** This was the longest-standing open question here — the
  durations in `game/timing.ts` were first guesses, a turn costs roughly 0.6s to 1.5s of animation
  times 26, and whether that reads as deliberate or as waiting is not something a bench has an
  opinion about. It is the whole reason the thing went onto a phone this early, and playing it is
  what answered it: **fast**, the 0.6 multiplier, which is what it had defaulted to all along.

  So the `Pace` row graduated out of the testing panel into the ordinary settings, which is not a
  contradiction — the *question* is closed and an ordinary preference is what is left. It earns its
  place out there because the game is now shared beyond the family: the fastest pace is not the right
  one for somebody meeting the draw for the first time, which is exactly who the walkthrough is for,
  and behind the playtester flag they could not have reached it. `"brisk"` was renamed `"fast"` to
  match what the row says; `pace()` treats anything unrecognized as fast, so the old spelling carries
  across without a migration.

  One of the three "settings that exist to answer a question" remains — `boldness` — and the note on
  it in `identity.ts` still says what has to happen when it gets its answer. `strength` is gone, and
  the way it went is worth recording: it did not get an answer, it got a **better question**. It was
  asking "how much sampling is worth sitting down to", which turned out to be the player's to answer
  rather than a constant to find, so it became a rung on the difficulty ladder. It was also, briefly,
  a **dead control** — the rung took ownership of the sample count while the row stayed on screen
  still promising to change it. A setting that lies is worse than one that is merely unanswered.

- **Turn clock.** None in v1. Revisit if the 26-turn draw phase drags.

**The draw's two cards say what taking them does, and the turn-track colours are keyed.** "Face up"
and "Unseen" described what was already visible; the question every turn asks is what to do, so the
labels became "Keep K♥" — naming the card, through `CardText` so a red suit keeps its ink — and "Take
unseen". And the dot colours (blue kept face up, violet took unseen) were explained once by the
walkthrough and never again, so a one-line key sits under your track on every turn, drawn whether or
not a turn has been spent so the screen never grows a line. `test/turnTrack.test.ts` scopes its dot
counts to `[data-track]` for that reason — the key draws a dot of each colour too.

**The draw screen is two groups now, the table and your decision.** It spread four groups evenly down
its height — their side, the piles, the choice, yours — which put the piles, the largest and loudest
thing there while rarely deciding anything, above the two cards that are the decision, with a band of
empty table between each. Picked from four mocked layouts: their cards, turns and name now sit with the
piles in one compact group at the top, and the choice with your name, turns and key is one group centred
in what is left. **The piles kept their counts on the cards**, the reason the earlier compact-strip
attempt failed, and shrank to two-thirds (scaled rather than redrawn, so layering, count and flight
targets all come along) with a lighter badge. Turned down beside it: piles either side of the choice
cards, and the counts as a line of text.
