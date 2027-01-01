# The computer opponent

How the bot bids, draws and plays, how it is measured, what each release and difficulty rung is, and every finding the benches in `apps/web/bench/` have produced — including the ones that were wrong first. Read before changing anything in `apps/web/src/bot/`, the benches, a release, a rung, or a rating anchor.

It was moved here from `CLAUDE.md`, which had grown to some 5,000 lines, and is kept verbatim in the order it was written — so "this file" in the text means `CLAUDE.md`, and a later paragraph can supersede an earlier one. When a finding changes, add it here (or to the code's own doc comment, if it is about one piece of code) rather than to `CLAUDE.md`.

`bench/hands.ts` reports **per bot version and never pools**, which is the whole reason
`bot/release.ts` exists and is exactly what this bench did wrong at first. The version is
only the coarse axis, though — strength, boldness and the disguise change the play too,
and the shipped boldness changed with v2 — so each block prints its own configuration
census whenever it holds more than one. Its replay section is the exception and is
deliberately not split: it asks what *today's* bidder would say, so who bid at the time
has no bearing on the answer.

**What `bench/hands.ts` found once it could see the score, and it is not doubling.** Stripping every
doubled deal leaves the person **+52 ± 20** a deal over 204 deals, and it splits in opposite
directions: the computer **gains 66 a deal on contracts it declares** and loses **135 a deal on the
ones it lets the other seat buy**. Cut by vulnerability instead and almost all of it sits in one
cell — **person vulnerable and declaring, +255 a deal over 63 deals**, against **+22** for the
computer in the mirror-image position. At neither-vulnerable it is level.

**The cause is not any of the estimates, all three of which were checked and are sound.** Declaring:
bias **+0.07** tricks over 2,380 hand-strain pairs, regression slope 1.08. Defending, the blend the
bidder actually uses: bias **+0.13**, and **+0.11** at the four level. Card play: 0.49 tricks thrown
away a deal against the person's 0.53. Every component is individually calibrated and the bot still
loses, which is the signature of a wrong objective rather than a wrong number.

**What it is doing instead is settling for part-scores.** A game was cold at double dummy for the
computer in **59** of 238 deals and it bid and made one **7** times; the person had **68** and
converted **36**. Half of its own undoubled contracts — 42 of 84 — are at the one or two level on
hands worth **8.8 to 9.0 tricks at par**. That is the correct play for what `bidValue.ts` is asked
to maximize, which is expected points on *this deal* with a game in hand priced as a flat
`DEFAULT_GAME_EQUITY`. Part-scores are worth more expected points than a game that risks 200; they
just do not win rubbers, and the side that never wins a game is never the vulnerable one, which is
why the person's vulnerable contracts are where the whole deficit lives.

So the open thread is the objective, not a constant: **price calls in the probability of winning the
rubber rather than in points**, replacing `positionalValue`'s linear `equity × (games + part)` with a
lookup of P(win | standing) fitted from `bench/rubber.ts`'s own self-play. Three things fall out of
it — the contract that finishes a game gets its real worth, vulnerability gets priced because it is
part of the standing rather than a future cost nobody charges for (the gap
`DEFAULT_GAME_EQUITY`'s own comment names and leaves open), and risk posture becomes a consequence of
the probability curve rather than the `boldness` constant. Two warnings attached: the fit is circular
in the way the calibration was circular twice before, so it wants fitting, swapping in and refitting
until the coefficients stop moving; and **`bench/rubber.ts`'s headline has to become rubbers won
rather than points per rubber in the same commit**, because a bidder maximizing win probability will
trade points for wins and would otherwise measure as a regression. This file has recorded three
instrument failures of that exact shape already.

**`bench/equity.ts` measures what a standing is worth.** 3000 rubbers, 36,000 deal-start standings
recorded from both seats, fitted per games state as a logistic in the part-score and the points
margin. Three checks that do not depend on the model hold exactly: a level standing wins 0.500, one
game each wins 0.500, and a game down fits the exact negative of a game up with identical
coefficients — which is what licences imposing the antisymmetry in `equity.ts` rather than storing
four independent states.

| | worth, in chance of taking the rubber |
| --- | --- |
| holding a game to none | 0.500 → 0.670, **+0.170** |
| a 60 part-score at no games each | 0.500 → 0.564, **+0.064** |
| a 60 part-score at one game each | 0.500 → 0.650, **+0.150** |
| `DEFAULT_GAME_EQUITY`'s 400 points, at no games each | **+0.079** |

So the flat constant is worth **about half a game**, and a part-score is worth **2.3 times as much at
one game each as at love all** while `positionalValue` prices it as the same fraction of the same
constant in both. A flat term structurally cannot say the second thing at all.

**One claim here was wrong and the error bars are why it is not still wrong.** An earlier fit off 1500
rubbers put the margin coefficient at the level standing at +0.01 per hundred points, and that got
written down as a finding — "points that are not progress toward a game do not bring the rubber
closer". It was **+0.01 ± 0.02**, a number whose error bar contained everything; at 3000 rubbers it is
**+0.08 ± 0.01**, in line with every other state. `Fit` carries standard errors now for exactly that
reason, and they are documented as optimistic, since every standing inside one rubber shares that
rubber's outcome and the effective sample is nearer the rubber count than the row count. The real
check is agreement between two sample sizes.

**One thing I had backwards, and the fit corrected it.** I expected the *second* game to be worth more
than the first, and in the transition that is measurable it is not: equalising when they hold one is
+0.170, the same as winning the first from level, and that equality is *forced* by the symmetry of the
two states rather than discovered. The real non-linearity is at the end — one game up to two finishes
the rubber, worth +0.330 from 0.670, and from one game each it is worth +0.500. A constant pricing "a
game" as one number is wrong by a factor of three across those.

Calibration is monotone and close across six bands (predicted 0.20–0.35 won 0.293, 0.65–0.80 won
0.707), though in-sample.

**The objective is built, measured, and shipped as v3 Bobby Orr.** `bidValue.ts` takes an `Objective` — `"points"`
is the existing pricing untouched, `"equity"` returns the change in the chance of taking the rubber —
and `heuristicBot.ts` threads it from `BotTuning`. Against the same bidder pricing in points, with
everything else held identical, the equity objective wins **631 rubbers to 169, 78.9% ± 1.4**, twenty
standard errors from even, and +237 points a rubber as well. For scale, the change that made the
bidder price in points at all was 77.5%.

**Re-fitted under solver card play, which fixed the overreaching and nothing else.** The table was
first fitted from rubbers played with the fast heuristic, where contracts fail more often than they do
in a real game — so v3 learned to stretch in a world where stretching was safe. Re-fitting with the
solver on, 300 rubbers, and measuring against v2 at eight samples a card under identical conditions:

| | shipped table | re-fit |
| --- | --- | --- |
| rubbers won | 65.7% ± 4.0 | **65.0% ± 4.0** |
| down 2+ in its own contracts | 18% of deals | **13%** |
| what those cost | 508 a rubber | **325** |

**A third fewer disasters for the same result.** The prediction was half right and the half that
failed is worth recording: those contracts were costing points without costing games, so the win rate
did not move. `gameLead` fell 0.71 to 0.61 as expected; `level.part` went *negative*, which is not
understood and is flagged in `equity.ts` rather than trusted — that cell has taken four values across
four fits because it overlaps with the margin term.

The anchor stays at 1250, since the win rate against v2 did not change. Kept as a correction to v3
rather than a v4: with the records disposable there is no accumulated history for a version to
protect, and a permanent near-empty rung costs more than it buys. **The threshold worth stating: a
release with almost no recorded games can be corrected in place; one with a real history cannot,
because the history is the thing a version exists to protect.**

**But that number is measured under heuristic card play, and it does not survive the sampler
intact.** With eight-sample solver card play on both sides it wins 92 rubbers to 48 — 65.7% ± 4.0,
still 3.9 standard errors from even — while the points margin turns *negative* at -235 ± 128, which is
not significant but is the opposite sign. Its overreach roughly doubles, down two or more in 18% of
its own contracts against 11%, costing 508 a rubber, and rubbers stretch from 7.8 deals to 10.9.

The reading: the table learned what a standing is worth in a world where contracts fail more often
than they do under real card play, so v3 stretches too far. It is still the better bidder by the metric
it optimises, which is why it ships — but the gap narrows at every step toward better card play, and
the shipped strength is sixty samples, which is further along that road than anything measured here.
**Anything quoting 78.9% as v3's strength is quoting the heuristic-card-play number.** The rating
anchor uses the sampler one.

**The table is an opponent model, not a fixed point, and iterating the fit made it worse.** The
shipped numbers come from rubbers played by the *points* bidder. Refitting from rubbers the *equity*
bidder played moves them a long way — `gameLead` 0.71 to 0.20, the part-score term at level to
nothing — which reads like the circularity warning coming true. It is not: installing the refit drops
the bidder to **66.6% from 78.9%** and turns the points margin negative. What a standing is worth
depends on who is opposite, and a table fitted where both sides fight equally hard for games describes
a world this bidder is not in. So the open question is not convergence, it is **which population to
fit against** — and the answer is neither bot. The 293 recorded deals in the hand log are the
population that matters and nothing has fitted against them yet.

**`bench/rubber.ts` leads on rubbers won now, and that had to land in the same change.** A bidder
maximising the chance of taking the rubber will trade points for wins, so a bench headlined on points
per rubber would report exactly that as a regression. Predicted in advance this time rather than
discovered afterwards.

**And the control run found a real fault in that bench.** The same bidder against an exact copy of
itself must be 50%, and with the oracle doubler on it came out **61.8% ± 2.0 to the challenger, six
standard errors** — two identical bidders, one of them winning. With `nodouble` it is exactly **300 to
300 and a margin of exactly zero**, so the harness itself is sound and the asymmetry is entirely the
oracle. The cause: `oracleDouble` doubles off *double-dummy par*, and with `samples=0` the cards are
then played by a heuristic bot that cannot realise par, so contracts that are "down two" get made and
the double pays declarer. **Applying the oracle to a seat costs that seat about twelve points of win
rate.** It was added to make the reference able to hurt the challenger and it does the opposite under
heuristic card play. Every margin recorded against the oracle default at `samples=0` is affected;
`nodouble` is the symmetric harness and the equity result above was measured on it. Whether the oracle
is sound with a sample count is untested.

**Fitting the equity table against the recorded human deals was tried, and there is not enough of
it.** `bench/equity.ts hands=<path>` rebuilds rubbers out of the hand log — sort by when they were
played, start at an untouched standing, fold each deal in with the engine, close the rubber when that
completes it — and the chain is *checked* rather than trusted, since a run of deals that merely looks
continuous is how a table would get fitted against standings that never happened. Of 29 candidate
rubbers in 238 logged deals, **11 chain cleanly and 18 are dropped**, which gives 184 rows. Three of
the four games states have too few rows to fit at all, and the one that does returns a part-score
coefficient of **-5.31 ± 2.31** — the wrong sign, with an error bar containing everything.

The reason is structural rather than bad luck: **the table is indexed by rubber outcomes, and 293
deals is a large number of deals and a tiny number of rubbers.** Self-play needs 3000 rubbers to pin
these coefficients; the recorded games have eleven.

The fit does need one thing self-play does not, and it is worth keeping for whenever there is enough
data: a **strength term**, +1 for the person's row and -1 for the computer's, antisymmetric like
everything else so the two seats' chances still sum to one. Between two copies of one bidder a standing
is all there is to explain the result. Between a person winning 24 rubbers in 27 and a bot, most of the
result is *who is playing*, and a table without that term reads the skill gap into the value of a
part-score — which is exactly what the -5.31 is. It fits at **+3.63 ± 0.86** log-odds, the only number
in that run with a sign worth believing.

So the table stays fitted from points-bidder self-play, and the honest description of it is in
`equity.ts`: it is an opponent model of *the points bidder*, which is a real limitation and not one
this log can currently remove.

**Shipping v3 took four pieces, and one of them was the mistake this file already warned about.**
`release.ts` became a registry of two entries, each carrying the `tuning` that makes it itself — which
is what finally justified that field. `identity.ts` gains `preferredRelease`, read once per match in
`localSession.ts` for the same reason the format is, and the chosen version travels on every record
and hand log the match produces. Settings gains a **Which computer you play** row.

That row went in next to "How boldly it bids" first, which is *inside the playtester block* — the
exact mistake the trick-count toggle made, in the same file, for the same reason: the neighbouring
rows happened to be there. `test/settingsRows.test.ts` failed on it, which is what that test is for.
It was moved out to sit with Match length, on the argument that choosing the opponent is a decision
taken before sitting down — **and it has since gone back into the playtester block, which is where it
is now.** This note claimed the earlier arrangement for a while after it stopped being true; the
component is the account with something at stake and it said "a measurement tool now rather than a
preference" all along.

**What changed is that the difficulty ladder took the job.** The argument for putting it in front of
everybody was that a superseded release is a difficulty lever — an opponent that was once the best
there was, rather than one made unsure by turning the sampler down. `difficulty.ts` answers "how
hard" directly now, with three rungs and measured offsets, so "which computer" is left answering a
question only a comparison asks. There are two entries in it and they differ by about two hundred
rating points, which is a real choice — but it is a choice about *which computer*, not about how hard
it plays, and the ladder answers the second directly.

So the row stays gated, it is deliberately absent from `settingsRows.test.ts`'s list of rows everyone
must reach, and a new release reaches an ordinary player the one way it should — as the default,
through `preferredRelease` falling back to `LATEST_RELEASE`, with no new choice to explain.

**Every release is pinned, and a release with no transcripts fails the test.** `botRelease.test.ts`
loops the registry rather than naming v2, so adding a version without recording what it does is a
failure rather than an omission — which is exactly how v4 announced itself before being folded back
in. v3's transcripts are visibly different — 4H where v2 said 3H, and a
5C sacrifice over 4S.

**The rating anchor goes on the server before the client that plays it.** `botRating` falls back to
the unversioned rating for a version it does not recognise, so a client deployed first would have
every v3 match rated as beating the weakest bot in the table and quietly inflate everybody. v3 sits at
1300, from the sampler measurement rather than the heuristic one, and `ratings.ts` says why.

**The draw counts only the cards that can still appear, and this shipped as v4 for a day before
being folded back into v3.** The draw asked "do I hold the ace" in absolute terms, so behind `AH 2H` it priced the
`3H` and the `JH` at the *same* 0.065 tricks — it could not tell a jack from a three — and with the
ace, king and queen of hearts already face up on its own discard pile it valued the master jack at
**0.014** and threw it after them. `potentialTricks` scored only A/K/Q, and `rawHandValue` never saw
the discards at all: they reached `unseenPool`, which prices card 2, and stopped there.

**The correction is one principle in three places**, none of them a fitted constant: count what can
still *beat* a card rather than what outranks it in the abstract. `potentialTricks` reads its ladder
off the live cards, `topRun` runs from the highest live card rather than from the ace, and `stillOut`
stops counting dead cards among the ones that might be outstanding. A second half fell out of it and
is the larger one: **held cards count as "above" too**, so AK is 2 tricks rather than 1.5, which is
what `quickTricks` has said for a finished hand since the beginning.

| on 868 recorded Doop streams, redrawing one seat against the hand actually dealt | |
| --- | --- |
| dead-card promotion alone | **+0.014 ± 0.015 — a null** |
| honours behind one's own alone | **+0.046 ± 0.021** |
| both | **+0.078 ± 0.018, 4.3σ** |
| the person, same streams | **+0.174 ± 0.034, 5.1σ** |

**And it converts into nothing either outcome bench can see.** 320 rubbers against v3: **52.2% ± 2.8,
0.8σ, worth +15 rating points**. 300 corpus boards through `bench/field.ts compare draw`: **+1.9 ±
1.7, 1.1σ**, on a run whose control arm came in at **49.9%** against the 50% it must hit by
construction. So the instrument is sound and the answer is believable. **Fourth time in this file a
gain measured in tricks has failed to convert**, after the recall lever, `DEFENSE_SHARE` and the
defending estimate twice.

**So it is the same opponent, and it is not a version.** `release.ts` sets the bar at "results either
side are not measuring the same opponent", and by that bar two nulls say they are. It shipped as v4
Doug Harvey anyway, on an asymmetry argument — that a needless rung is cheap and reversible where a
hidden strength shift inside v3's history is not — and that argument lost to the simpler one: a rung
rated identically to the one below it is a choice offering nothing, and the anchor it needs is the one
number `ratings.ts` says must never be invented. Folded back the next day, before any result had been
recorded against it, which is what kept the decision free.

**The cost of folding is real and is paid in two places.** v3's 910 recorded Doop boards and its
rating line now span two slightly different draws with nothing in the data saying which — the second
time, after `defendingRuff`. And `bench/field.ts` can no longer rebuild the corpus bidder from
`releaseFor(3)`, because a bidder's draw decides its hands; `CORPUS_TUNING` is that configuration
written out as a literal instead. A literal is not a perfect preservation either, for the reason
`release.ts` gives — the engine, the solver and the calibration underneath it all still move — but it
is honest about naming a configuration rather than a version number whose meaning has changed.

**One argument against folding that I would not drop: "not significant" is not "equal".** The rubber
bench resolves to about ±20 rating points and both benches leaned slightly positive. If the draw
really is worth twenty points, v3's history now hides it. That was weighed and accepted rather than
waved away.

**The change is scoped per release, and the first attempt was not.** `drawDecision.ts` has no other
per-release scoping, so an unscoped correction here moved v2 and v3 as well — `botRelease.test.ts`
failed on both, which is what it is for. `BotTuning.drawCountsLive` carries it now, absent meaning off
for the reason `searchBudgetMs: 0` is spelled out. `keepTest` is deliberately left on the old ladder:
its caller is `drawSimulation.ts` guessing the opponent's hand, it passes no discards because this seat
has never seen theirs, and the sampler is shared by every release where the draw is not. The test
asserts v2's and v3's draws **differ**, so a draw change leaking across releases fails on a named
assertion rather than on eight transcripts at once.

**`potentialTricks` keeps the shipped formula verbatim rather than reducing to it, and that is a
correction to two measurements this file nearly carried.** The first implementation excluded ranks the
hand *holds* when counting what was above a card, so a king behind its own ace scored a whole trick —
a change that fires with nothing dead at all. It was reported here as +0.073 and then +0.032 for the
promotion; both numbers were the accident, and the promotion alone is a null. The old behaviour is now
the same expression it always was, taken on `live === undefined`, and a probe over 10,229 holdings
confirms zero differences. **A reduction you claim is not a reduction you checked.**

**Three control runs failed in the course of this, which is the standing lesson again.** A
re-implemented model that was meant to change nothing scored +0.060; the two above. Each was caught by
an arm that had to come out at zero and did not — and the first two were caught only because that arm
was *in* the bench. An arm whose value is known is worth its runtime.

**And the hand log's seed was meaningless for every format but a rubber.** `localSession` advanced a
`dealSeed` ref with a fresh `randomSeed()` before each `nextIn`, which is right for a rubber and wrong
everywhere else: a session's deals are its boards, `nextFieldDeal` and `nextDuplicateDeal` take no seed
and `nextIn` discards the one it is handed. So 878 logged Doop deals recorded a number that had dealt
nothing, and the one thing a seed is logged for — replaying the deal — did not work for any of them.
`seedOf` reads it off the match instead, beside `dealOf`, because only that module knows where each
format keeps it. Null only where nothing recorded it and nothing can, which is a rubber restored from
storage written before `dealt` existed. The deals already logged are recoverable through
`field_boards`, which is how the analysis above was done at all.

**How much of the draw is actually winnable, and both sides capture about half.** Each stream offers
thirteen pairs, so exactly **8,192 hands** are obtainable from it. Sampling 150 of them per board over
80 real boards, scored by the solver against the opponent hand actually dealt:

| | best-strain tricks | percentile of its own stream |
| --- | --- | --- |
| worst sampled hand | 4.64 | — |
| a hand picked at random | 7.11 | — |
| **the bot, corrected** | **8.50** | 73rd |
| **the person** | **8.55** | 71st |
| best of the 150 sampled | 9.72 | — |

So the correction has **closed the gap** on this subset, and there is 1.4 tricks of headroom above both. **The
headroom is an oracle bound, not a target**: the maximum of 150 samples is chosen knowing both hands
and all thirteen pairs, where a real policy decides card by card blind to both. It says the range
exists; it does not say a policy can reach into it. A rollout that tried came back **−0.833**.

**Its own control is what makes it trustworthy and the first version failed it.** The person's real
hand must be reconstructible as one card from each of the thirteen pairs — 80/80 — and the first
attempt reported a "best sampled hand" *below* the person's own, which is impossible. It had
identified the kept card by position in a hand `viewFor` sorts; rebuilt by set difference it is exact.

**What the person's own 50 draw decisions say, and it is where the rest of the gap is.** Fifty real
positions off their own boards, answered with reasons. The signal that dominates is not the dead
cards: it is **cards already held in the offered suit**, where their keep rate climbs 18/50/76/71/100%
across 0 to 4+ held while the bot's *falls* 22/21/19% before waking at three. The reason given eleven
times is some form of "strong diamonds already, let's make them stronger". `runOutTricks` has the
machinery for it — `beneath` cards cashing once the opponent runs out — and it is gated on `topRun`,
which is 0 for KQ74 because the run must start at the ace. The other recurring reason has no
representation in the model at all: **two-suiters**, named four times unprompted ("2 suits can be
powerful", "not too early to go for a 2 suiter"). That is a mechanism rather than a constant, which
matters because four constants were swept here — a keep bias, `DEFENSE_SHARE`, a concentration term,
a jack/ten ladder — and every one came back null.

**The cross-tab is the sharpest statement of the defect, and it clears the objection that sank the
last attempt at it.** Keep rate by card band against cards already held, person then bot, over all
11,284 logged decisions:

| held → | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 2-7 | 0 / 0 | 3 / **0** | 20 / **0** | 56 / 47 |
| 8-10 | 1 / 0 | 15 / **0** | 38 / **1** | 70 / 46 |
| J | 31 / **0** | 50 / **0** | 79 / **0** | 98 / 46 |
| Q+ | 86 / 91 | 91 / 83 | 98 / 83 | 99 / 86 |

**The bot's whole policy is two hard steps**: keep queens-and-up, or anything once a suit reaches
three. At three-plus it is flat at ~46% whether the card is a two or a jack. The person's surface is
smooth in both directions — and **keeps nothing below a jack at nought held (0%, 1%)**, which is
exactly the failure the earlier experiment was rejected for: *crediting early length made the bot keep
filler over honors*, measured 0.39 tricks worse. The person does not credit early length. They credit
it once there is some.

**A fifth constant was swept off the back of that and is also a null.** Replacing the A/K/Q step
ladder with the odds a card actually takes a trick — `(1 − THEIRS)^above`, reusing the number the whole
model is built on, so no new constant — reproduces the person's rank gradient and is worth **+0.008 ±
0.022**. Two variants of it, one keyed on rank order and one on suit length, give +0.003 and +0.026.
The control arm reads exactly +0.000, so the bench is sound and the answer is that matching the
person's *decisions* does not produce the person's *hands*.

**One caution for whoever builds it: `bench/field.ts compare` has now twice disagreed with a
hand-quality figure.** Par tricks are the right instrument for the draw's own question and the wrong
one for whether the game changes. The 300-board compare decides it.

**Two tests in this change were vacuous first, and both were caught by reverting the fix rather than
by reading them.** The record-freshness one is above. The other was `creditIn`, the one constant that
has to exist in both currencies: the first version drove the whole bidder over sixty deals and passed
with the conversion removed *altogether*, because `honestlyWeak` only lets the credit apply to a hand
whose honest bidding stops at the one level, and under the equity objective that is rare. It tests the
function directly now, which is why `creditIn` is exported at all.

**v3 was only v3 in the long format for a while, and the short format now has its own fit.** The
equity table is over rubbers, so a one-game match originally fell back to the points objective — which
meant somebody playing single games got v2's bidder recorded and *rated* as v3, and `ratings.ts` pools
the formats. The fix is `bench/equity.ts format=game`: a short match has exactly one standing to be in,
since winning a game is winning the match, so nobody is ever a game up and nobody is ever vulnerable,
and the whole table for it is two coefficients.

**Borrowing the rubber's numbers would have been inventing them, and the fit says so.** A part-score is
worth **+0.95 ± 0.04** in a single game against **+0.35** at the same nothing-to-nothing standing in a
rubber — nearly three times — because here it is progress toward the whole match rather than toward the
first of three. It lands close to the rubber's one-game-each cell (+0.92), which is the same fact from
the other side: what makes a part-score valuable is how near it is to deciding things. `equityApplies`
is gone and `bidValue.ts` has no format branch left.

`bench/rubber.ts` takes flags after the counts: `nodouble` restores the old
five-level-only reference, `equity=N` sets what the challenger prices a game at, and
`vs=N` replaces the reference with **this same bidder** at a different trust weight.
`releases=3:2` plays one release against another, challenger first, reading both
tunings out of the registry — **prefer that to `objective=equity`**, which compares
one pricing against another and only happens to name v3 against v2 for as long as
that is the only thing separating them. `format=duplicate` plays sessions, `control`
puts the challenger's exact tuning on both seats, and `memory` gives the challenger a
board's pairs on its replay (`memory=both` gives them to both, which is a symmetry
check rather than a measurement — see below). **`memory` needs a sample count to do
anything**, since it only reaches the game through the sampler and the bid search;
run at `0` samples with no search it is two identical bots, and the recognition census
in the read-out is there to say so.

**Release-versus-release is what makes releases comparable, and it is the reason they
do not need freezing.** Card play is shared, so a fix there moves both sides of any
recorded margin — but a margin that can be *re-measured on demand* needs no frozen
artefact. That is the trade this project has taken: v2's behavior may change, and
any number quoted about it is re-derivable rather than preserved. It only works
because superseded releases stay playable, which is what v1 was not.
That last one is not a variant, it is the answer to a question the legacy reference
cannot answer — see "the instrument decided this one" below.

`par` and `head` take minutes and report every 25 deals; `equity` takes about a minute for 1500
rubbers; `rubber`, `calibrate` and `auction` finish in seconds. **Piping any of them through `grep` or `tail` re-buffers stdout and hides the progress
until the end**, which makes a working run and a wedged one look identical.

**The reference bidder must be able to hurt you, and for a long time it could not.**
`bench/rubber.ts`'s reference doubled only from the five level. Recorded games showed
the bot's eight worst deals were doubled contracts, **six of them at the four level**,
carrying 78% of a 205-point-a-deal deficit — and every one of those six was invisible
to the bench. The reference now doubles off the *solver*, from down two, because a
heuristic doubler shares the estimator's blind spots and so fails to punish exactly
the hands the estimator misreads. It is a bench-level intercept rather than a `Bot`,
and it is handed the `DealState`: no bot may ever reach the solver for a seat that is
thinking, so an oracle structurally cannot be one.

**Bidding is measured by `bench/rubber.ts` and by `bench/hands.ts`, and by nothing else.** Every
other bench plays deals at love all, where a bidder has no part-score to protect, no game to stretch
for and nothing to sacrifice against — the change that turned out to be worth 464 points a rubber
looked like a wash by every other bench in the list. `bench/hands.ts` used to be in that group and
is not any more: it scores each logged deal at the standing the deal was actually bid at, which the
log records now.

**That correction is worth stating as a number, because it hid the bot losing.** The same 238
recorded deals read **+6 ± 19 a deal** to the person at love all and **+62 ± 27** at the score they
were played at, while `results` says the account is **24 rubbers to 3** against v2 — about +106 a
deal. A bench reporting a dead heat over a period when the bot lost eight rubbers in nine was not
being unlucky, it was being asked the wrong question.

**The bot is versioned, from v1 Angela James; v3 Bobby Orr is current.** `bot/release.ts` holds a *registry*
of the releases a person can sit down against, with `LATEST_RELEASE` derived from the end of it; versions are numbered from
one and named alphabetically after hockey players, so a list of them reads in the order they
existed — Angela James, Bobby Hull, Bobby Orr, Doug Harvey, Eddie Shore, Frank Mahovlich,
Gordie Howe, Hayley Wickenheiser, Igor Larionov, Jean Béliveau. **The name appears
in Settings and nowhere else.** Across the table the opponent stays the computer: a first name in
the seat opposite promises a personality that is not there.

Bump it whenever the play changes enough that results either side of the change are not measuring
the same opponent — which is the whole reason it exists. `records.ts` sends the version, the server
validates it, and `0006_bot_version.sql` stores it. Two things that will read as bugs later and are
not: the column is **nullable, and null means "before versions" rather than "unknown version"** —
nothing recorded which bot those games were against and nothing can. And a report *without* a
version is accepted rather than refused, because the service worker keeps old builds in circulation
and a rubber somebody played is worth recording whether or not their client knew the question.

**A superseded release stays playable, and it is pinned by a test rather than by a copy.** The reason is a cost
already paid: v1's code is gone, so `bench/rubber.ts` cannot play it and the 200-point gap between the v1 and v2
rating anchors rests on a measurement nobody can repeat. Keeping a superseded release playable makes the gap to
its successor measurable on demand instead of historical. v1 is therefore *not* in the registry — it is still a
rating anchor on the server, since rubbers were recorded against it, but it cannot be played and listing it
would offer a choice that does not exist.

Freezing a release's *tuning* would not preserve it. The bot calls the shared engine, the solver and
`evaluate.ts`'s calibration, so a refit or a scoring change alters how an old release plays while it goes on
claiming to be that release — a label that lies, which is worse than not keeping it. So
`test/botRelease.test.ts` pins what it *does*: eight seeded deals, both seats' draw choices and every call, at
love all and at a part-score and a game to either side. Any change to those transcripts is a change of opponent
— either the version needs bumping or the change was not meant to reach that release. Checked against a real
drift on the way in: moving `DEFAULT_GAME_EQUITY` by 100 fails it.

**What the transcripts cannot pin is the bidder people actually play, and that is structural.** The
bid search lives on the difficulty rung rather than on the release, and the default rung turns it on —
so the shipped bidder searches and the pinned transcripts do not. Moving the setting would not fix it:
the search is an *anytime* one bounded by wall-clock time, so it returns whatever it managed on that
machine at that moment, and a deadline-bounded search is structurally unpinnable. Pinning it by sample
count instead would pin something nobody plays. So the guarantee is narrower than it looks — the
transcripts pin a release's *own* bidding, the objective and estimates and disguise that distinguish
one release from another, while how hard that bidder may think is the rung's business, measured rather
than pinned, and worth about 108 rating points.

Deliberately the auction and the draw and not the card play. Those are what a bidding change moves, they are
decided by the heuristic bot with no solver in the loop, and they run in 60ms — where `strength: "strong"` is 60
samples a card and would make a pinned deal too slow to keep in `npm test`.

**What a release covers is its bidding and its draw, not its card play — and that is now a decision
rather than an accident.** `sample.ts` and `solver.ts` have no per-release tuning, so a fix there
changes every release at once. That happened the day `KEEP_STRENGTH` corrected a sampler which had
been imagining an opponent five high-card points too weak, and `test/botRelease.test.ts` did not
notice, because it pins only the auction and the draw.

Scoping it would be cheap — `BotTuning` already carries per-release values, so it is about twenty
lines across four call sites — and it was chosen against on the grounds that one person is playing and
the records are disposable. **The thing given up is worth naming: a superseded release is most useful
as a fixed reference, and a reference whose value is being unchanged is exactly what this trades
away.** So a cross-release margin measured before a card-play change cannot be quoted after one — v3
beating v2 65.7% of rubbers is history rather than a fact about the pair, and the way to have it again
is to re-run the bench, which is possible only because both releases are still playable. Reverse this
if more than one person plays, or if a release has to stay comparable across a change nobody wants to
re-measure.

**There is no per-release tuning field yet, and that is deliberate.** Two releases that differ have somewhere to
say so — `BotTuning`, which `createHeuristicBot` already takes — and one release has nothing to say. A field
with exactly one possible value is not yet a field, for the same reason a knob whose effect on behavior has
never been observed is not yet a knob. It lands with the release that needs it, and so does the Settings row
that picks between them: a picker offering one choice is not a choice.

**The bot bids, draws and plays.** What each part does is written up in `REQUIREMENTS.md` §2.1.

**There is a double-dummy solver now, and it changed how everything here is measured.**
`bot/solver.ts` returns the tricks each side takes with both hands face up and both playing
perfectly. Two hands rather than four, and a trick decided by its second card, make this a far
smaller search than in ordinary bridge — bitmask hands, a transposition table, and collapsing
adjacent cards to one move bring a full 13-trick solve to about 7ms, falling to under 1ms by the
third trick.

It is the yardstick before it is anything else. Self-play numbers like "contracts made" are not
strength metrics — a bot that underbids everything makes all of them — and head-to-head needs
thousands of deals to separate two similar bots because the deal is most of the variance. Par
cancels the deal, and says *which card* was the mistake. `bench/par.ts` reports it.

The one number to keep: `test/solver.test.ts` cross-checks the solver against a brute-force
minimax on small positions. That test immediately caught the collapsing treating the *led* card as
out of play, which silently made a queen and an ace interchangeable behind a led king. Anything
touching the search needs that cross-check to stay.

**The sampler imagined an opponent five points too weak, for as long as it has existed.** The unknown
cards are not exchangeable. Twenty-six cards are dead in this game — their discards and the undrawn
stock — so the pool `sampleOpponentHand` draws from holds thirteen the opponent *kept* and thirteen
they *threw away*, and they were choosing. Measured over 300 deals: they hold **15.4** high-card
points, a uniform sample guesses **9.9**, and their discards average 4.5. Nine-nine is almost exactly
half of the twenty points they saw, which is what a coin flip per card produces.

`KEEP_STRENGTH` corrects it — one knob, weighting the draw by rank, fitted against that observable
rather than reasoned about. Paired against the uniform sampler on the same 398 deals:

| tricks thrown away per deal | uniform | fixed | |
| --- | --- | --- | --- |
| as declarer | 0.46 | **0.36** | −22% |
| as defender | 0.44 | **0.35** | −20% |
| total | 0.90 | **0.71** | **−21%** |
| contracts made | 60% | **63%** | par allows 63% |

**A fifth of everything the bot throws away, and it now makes essentially every contract that was
makeable.** It also fixed the bidder's search, which was *worse* than counting until this landed —
mean absolute error against par 1.56 with the biased sampler, 1.14 with it fixed.

**The prediction that failed is the useful part.** I expected the gain to fall on *defence*, since that
is where the bot does most of its guessing about the missing hand, and it came out even — 22% declaring
against 20% defending. Imagining a weaker opponent does not specifically damage defence; it damages
every decision that depends on where the missing cards are, and declarer choosing a line is the same
mistake as defender choosing a card.

**The constant corrects the average and leaves the per-deal error alone, and `drawTurns` says how to
fix that.** How often a seat kept card 1 is public, and it predicts their strength strongly: over 400
deals both seats, mean points run **11.0 at nought keeps, 14.5 at three, 18.2 at six, 19.8 at seven** —
a slope of **1.09 points per keep**, correlation 0.39. So a global constant fitted to the mean of 15.4
is wrong by around four points at each end. `bench/keepsignal.ts` is that measurement.

The mechanism that gets it for free is to **simulate the draw** rather than weight by rank: the
twenty-six unknown cards are exactly the twenty-six the opponent was offered, so shuffling them into
thirteen pairs and running a draw policy over them produces a hand that is selected the way theirs was
— and conditioning on the recorded keep-or-reject choices makes it selected *by the same amount*. A
hand built from turns where they chose the card is strong; one built from sight-unseen takes is close
to random. That replaces a fitted knob with a mechanism, which is the pattern that has won every time
here, and `0.71` is now the number it has to beat. The wrinkle: mid-deal the simulation has to produce
a hand containing the cards they have already played, which means constraining the draw rather than
rejecting afterwards — so it is clean for bidding, where nothing has been played, and needs work for
card play.

**Replaying the opponent's draw beats weighting for it, and the reason is not the one I claimed.**
`drawSimulation.ts` builds the guessed hand by replaying the draw they actually had. Two facts make it
possible and both are peculiar to this game: each seat's thirteen turns consume twenty-six cards, so
the cards this seat cannot place are *exactly* the twenty-six the opponent was offered; and
`drawTurns` records publicly whether they kept the card they were shown or took the unseen one.

**It is shape, not points.** Over 300 deals, both seats:

| | real hands | replayed draw | `KEEP_STRENGTH` alone |
| --- | --- | --- | --- |
| longest suit | 5.64 | **5.65** | 4.90 |
| voids | 0.10 | **0.10** | 0.05 |

The rank weight gets the points right and the distribution wrong — hands three quarters of a suit
flatter than real ones and half the voids — because a hand assembled by a draw policy is a hand that
was *building suits*. That is why it improved the searched trick estimate where the point count showed
nothing: mean absolute error against par went 1.14 to **1.04** and r² 0.659 to **0.699**, against a
counted estimate's 1.54 and 0.434.

**Two corrections to what I first wrote, both found by testing a result that already looked good.**

The claim that this reproduced the keep-count spread — 11 points at no keeps to 20 at seven — was a
**confound**. A pool rich in honours *causes* more keeps, so keep count tracks pool strength and any
honour-weighted draw tracks it too; with the simulation switched off, `KEEP_STRENGTH` alone reproduces
that table nearly as well (10.9, 14.2, 17.3, 18.6 against 10.8, 14.6, 18.1, 18.9). The mechanism is
better, but not for the reason given.

**The choice conditioning was broken and is now fixed, and fixing it bought nothing measurable.** The
reject branch forced the shown card to be one the policy declines and then handed the *other* card
over — but "the other one, given this was unkeepable" is conditionally *good*, where card two was
taken sight-unseen and should be plainly random. Thirteen keeps and thirteen rejects came out at 15.70
and 15.81 points, indistinguishable, and a test asserting a gap is what found it. The two cards a turn
offers are independent draws and the choice speaks only about the first, so the shown card is now drawn
from the cards consistent with it and the other from whatever is left. The gap went **-0.12 to +1.20**,
points stayed right at 15.60 against 15.42, shape stayed exact at 5.64.

**And the trick estimate did not move: 1.07 against 1.04, which is inside the noise on 400 cases.**
Kept anyway, on two grounds. It is correct rather than accidentally compensating — and there is a real
possibility the old version was cancelling one bias with another, since an opponent handed
conditionally-good cards is a *stronger* opponent, which offsets the solver assuming everybody plays
perfectly. A pair of errors that happen to cancel on today's metric is not a foundation for the bidder.

**Cost per sample is part of sample quality, which I had been treating as separate.** The corrected
branch asks "would this hand keep that card" of every card in the pool on all thirteen turns, and
`chooseTake` recomputes the value of an unknown card *per candidate* — a fresh deck and forty
valuations — when it depends only on the hand. That was **55ms a sample**, which cut the bid search
from 11.7 samples inside its deadline to 4.6 and turned a better sampler into a worse estimate.
`keepTest` computes the threshold once and returns a predicate; samples recovered to 9.2.

Also not done: this only runs where the draw can be replayed, which means before the opponent has
played a card — so it helps bidding and does nothing for card play beyond the opening lead. Mid-deal it
would have to *guarantee* the cards they have already shown end up in the hand, which means
constraining the draw rather than rejecting afterwards.

**`bot/samplingBot.ts` is what the solver bought.** It guesses the hand it cannot see — everything
unaccounted for, minus any suit the opponent has shown out of — 25 times over, solves each guess,
and plays the card that does best on average. Measured against the heuristic card play it replaces:
defense went from giving away 1.03 tricks a deal to 0.55, the bot stopped beating double-dummy as
declarer (it was taking 0.57 tricks a deal more than par purely on gifts from the defense), and
head-to-head it wins by **+37 points a deal** over 240 deals, near four standard errors. Because
both bots bid and draw identically, every one of those points comes from card play alone.

That margin has been measured three times and moved a long way each time — +34, then +22, then
+37 — without the card play changing at all. What moved was the bidder underneath it. The first
refit made it timid and the margin fell; settling the intercept so it bids the hand's value
restored it and then some. **How much a card-play improvement is worth depends on how much is
being bid**, because a contract nobody stretched for is a smaller target to defend or to make.
Quote either number on its own and it misleads; the pair only means something measured together.

**The sampler reads the auction, and it is worth 15% of everything the bot throws away.** A suit
they bid is a suit they are long in, so guessed hands are drawn with a weighted race off the seeded
generator rather than a uniform shuffle — cards in a strain they named are twice as likely to be
theirs. Tricks lost against par fall from 1.23 a deal to 1.05, improving declarer and defense by
almost exactly the same amount.

That change was nearly deleted. Measured in **points** it reads as slightly *harmful* — +47.8 a
deal against +50.1 — and it is not: points per deal cannot resolve an effect this size at any
sample count worth waiting for. **Measure card play against par, never in points.** This is the
third instrument failure of the same kind here: the bidder looked like a wash until the bench played
whole rubbers, this looked harmful until it was measured in tricks, and both were real all along.
When a change that should obviously work measures as nothing, suspect the instrument before the
idea.

Sampling count is the cost *and* the difficulty lever, which is a better lever than heuristic
weakness: it makes an opponent that is unsure rather than one that is wrong on purpose.

**This is what the game against the computer now plays.** `localSession.ts` builds it with
`SAMPLES = 25`, and that has been **checked on a real phone: no stutter.** The concern was that the
action is computed synchronously on the main thread inside the pause before the bot moves, so the
180ms at the opening lead eats into an animation rather than delaying the move — it turns out to
fit inside the pause. If a future change makes it show, turning `SAMPLES` down is the first
response and a worker is the real fix; neither is needed now. `cardPlay.ts` and
`createHeuristicBot` stay — the sampling bot delegates bidding and the draw to the second, and the
first is what the benches measure against.

**The calibration in `evaluate.ts` couples all of this together**, and it is now fitted against par
rather than against the bot's own play. The three earlier fits were circular twice over: the
contracts in the sample were the ones the previous constants chose, and the tricks were whatever
the previous card play managed. Par is computable for every hand in every strain whether or not
anything would bid it, so the sample is the hands rather than the auctions. `bench/calibrate.ts`
does this in about 30 seconds.

That refit moved the constants a long way — the old ones over-predicted by 1.2 tricks — and the bot
now makes 77% of its contracts against 79% that were makeable. It is still slightly under-bidding
(over- and undertricks 0.75 against 0.36).

Anything that changes how well the bot plays still invalidates the fit. And the second rule, which
cost a whole afternoon to learn: **the fit cannot rescue a bad feature.** No affine map improves on
what it is given, so when accuracy stalls the thing to change is `rawTricks`, not the constants.

**`rawTricks` was where the accuracy actually was.** It scored a suit contract on trump *length*
alone, so AKQ and 8765 were worth the same as trumps — trump honors registered nowhere at all,
because the no-trump branch was the only place honors were read and there they are not trumps.

Fixing that alone does not work, and the way it fails is worth knowing. Once trump honors count, a
trump contract scores its own suit at least as highly as no-trump scores it, so **no hand can ever
prefer no-trump** — measured over 800 hands, no-trump stopped being the best strain even once. The
`prefers no-trump when the strength is spread` test caught it, and the test was right: paired
measurement over 800 shared opponent hands gives that hand no-trump 8.98 against clubs 8.86.

So both halves land together, and both come from the same fact — **the opponent holds only a third
of what you cannot see.** `THEIRS`, and the odds table built from it, are the whole model:

- *Trumps* concede the trumps left in the other hand once the run down from the ace has dragged out
  what it can. AKQ concedes only a fourth trump if they have one; 8765 concedes about three.
- *No-trump* adds, to each suit's winners, the cards underneath them for the share of deals in
  which the opponent has already run out. AK4 is worth about 2.3 rather than 2.
- *Side suits under a trump contract* get winners and no length credit at all, because length only
  cashes if nobody ruffs it. That asymmetry is the entire reason a balanced hand can prefer
  no-trump, and removing it is how the trump-only fix killed no-trump.

The distribution, not its mean, is the point. They hold 3.3 of the ten cards missing from a
three-card suit *on average*, so on average the third card is dead — but they hold two or fewer
about three times in ten, and then it wins. Averaging first loses that tail, and the whole
undervaluation of no-trump traced back to it.

r-squared went from 0.42 to 0.50 and average error from 1.55 tricks to 1.14. `RUNOUT` is the one
fitted knob and it is touchy: at 1.0 no-trump is over-valued by 1.3 tricks, at 0.45 it is never
bid at all. **`bench/calibrate.ts` reports bias per strain, and that is the number to watch** — a
bias that differs by strain is one a single affine calibration structurally cannot remove, and it
is what catches this class of mistake. `bench/strain.ts` settles arguments about a single hand.

**The first recorded games found the bot losing badly, and the cause was one bug.** Fifty logged
robot deals, analyzed by `bench/hands.ts` — the pass the hand logging was built for. The bot was
**205 ± 65 points a deal down**, 32 deals to 18. Card play was not the problem: it threw away 0.46
tricks a deal against the person's 0.22, which is worth tens of points, not hundreds. Eight deals
were, all of them contracts it declared and got doubled in, carrying 8,000 of the 10,250-point
deficit. The other 42 were roughly level.

The bug: **`estimateFor` blended the level they claimed into the value of *their* contract and threw
it away when pricing its own.** On a hand where the person had bid 4♥, the bot simultaneously
believed they took ten tricks and that it took eight and a half in 4NT — and bid on the flattering
half of a contradiction. `bidValue.ts` then priced that as down two, a cheap sacrifice against
conceding a game. **The pricing was never wrong; the estimate was six tricks too high.** One
function now answers "how many tricks does the declarer of this contract take" for both halves of
the decision, which is what stops the two diverging again.

**And the instrument decided this one, against the idea.** The obvious fix — trust their bid
symmetrically, at the same 0.75 — fixed all eight recorded disasters and *lost* 200 points a rubber.
That looked like the reference overclaiming, so the bench grew a `vs=` mode that plays the bidder
against **itself** at a different weight. Against a bidder as honest as its own, trusting their bid
is actively harmful: −47 at 0.25, −248 at 0.5, −354 at 0.75. The margin loss was real, not an
artifact. The reason is that trick counts are **not additive across strains** — a hand pair can be
11 tricks in hearts for one seat and 10 in clubs for the other — so "they claim ten, therefore I
hold three" is sound arithmetic only inside their own strain, and the cross-strain step is
guesswork. The weight ships at **0.25**, a wash in points that still avoids one more real disaster,
and gated to level three and up: a one-level bid is a floor rather than an estimate, and reading it
as a claim about seven tricks is what turned a bidder that competed into one that folded.

**What actually fixed the disasters was upstream, in `rawTricks`.** No-trump was over-valued by
**+1.22 tricks over 800 hands** — the largest per-strain bias in the model, against +0.06 to +0.15
for the suits. The missing term: with no dummy and no partner, **a suit this hand cannot stop is run
to the end, and every trick of it forces a discard from exactly the winners the model has just
finished counting.** A winner is only worth counting if the hand gets to cash it. `RACE_COST` prices
that, and the trend it was fitted to is about as clean as this file gets — bias against par ran
+0.31, +0.86, +1.25, +1.98, +3.07 as the unstopped length went from two or fewer up to six or more.
The race term alone cut the bot's doubled disasters by **56%** and fixed four of the eight recorded
hands on its own; r² went 0.401 to 0.448 and average error 1.57 to 1.51.

Charging the *whole* race was the mistake, and it failed exactly the way the trump-honor fix once
did: no-trump went from best strain on 41 hands in 800 to **one**, while every bias column stayed
healthy. `RACE_FREE` fixes it — every hand has a shortest suit, a flat 4-3-3-3 already expects about
0.9 cards of race, and that much is inside the fitted intercept because the intercept was fitted
over hands that all had it. **Only the excess over an ordinary hand's race is a reason to prefer a
trump contract.** Which is the same discovery the rest of the model keeps making: never the level of
a quantity, always the departure from what an average hand holds.

`bench/calibrate.ts` now also reports **what the strain choice costs against par**, because
over-debiting a denomination does not show up as bias — it shows up as a denomination that stops
being bid, and the handful that survive look fine. Reported as a trick shortfall rather than an
agreement rate, since par ties constantly and "did it pick *the* best strain" is mostly a question
about an arbitrary tie-break.

**Two knobs were revisited once the reference could punish, and only one moved.** `bold` maps to a
game equity of 550 and was the fresh-install default, chosen above the measured optimum precisely
because the old reference barely doubled. Against one that does, bold is worth nothing in points
(+612 a rubber against +635) and walks into 45% more doubled disasters, so **the default is now
normal** — the setting stays for anyone who wants a bolder opponent. `DOUBLED_FROM_DOWN` is the
opposite outcome and worth recording as such: it was flagged here as unmeasurable, it is measurable
now, and measurement says it barely matters (+633 against +635, wrecks 71 against 80, both inside
noise). **Left at 2.** A constant changed on noise is worse than one left alone on judgement.

**What the log was missing, and now records.** Vulnerability and the rubber standing the deal was
*bid* at — without it every point figure above is a love-all approximation and the bot's actual call
cannot be replayed at all, since `bidValue` prices everything against the standing. And the seed,
the starter and the draw turns, which make the deal exactly reproducible: `initialHands` is what the
draw *produced*, so 26 of a deal's 52 decisions were unmeasurable. The seed is kept in a ref in
`localSession` rather than on `DealState`, because a field holding one inside the deal is a leak
waiting for somebody to forget to strip it from `viewFor`; it is safe to send only because the deal
is over. All four are **optional** server-side, for the same reason `botVersion` is: the service
worker keeps old builds in circulation, and a deal somebody played is worth recording whether or not
their client knew to send them.

Deliberately *not* logged: what the bot thought. It is version-specific, it bloats the record, and
it is recomputable from a replayable deal. Log the deal, replay the bidder.

**How hard it plays is one setting, and it is rated per rung.** Difficulty used to be spread across
`strength`, `boldness`, the disguise and the opponent picker — four rows that all changed how hard the
game was, none of which said so, and using them meant knowing what a sample count is. `difficulty.ts`
replaces them with three rungs named for where the game is played rather than for how hard it is:
Kitchen, Club, Championship. "Easy" and "hard" describe the player; a kitchen table
describes the opponent, which is the thing being chosen. It also keeps them clear of the hockey names
on `release.ts` — one says *who* you are playing, the other says *how hard*.

**Every rung makes the bot wrong the way a person is wrong.** It thinks for less time, and at the
bottom it stops working the hand out and plays by rules of thumb. No rung makes it play a card it knows
is bad. An opponent that blunders on purpose is not a weaker player but a broken one, and that failure
has been rejected here before.

**Forgetting was the lever this was written around, and it turned out to be worth nothing** — see the
ladder thread below. `forgetful.ts` survives as a decorator wired through `botForLevel`, because
`botTurn.ts` already hands every decision the cards this seat discarded, so forgetting is exactly "pass
on less than you were given" and costs nothing to keep available. Its forgetting is **stable for the
deal**, seeded from the discards themselves: a bot that re-rolled per decision would not be forgetful
but incoherent, ruling a card out while bidding and dealing that same card to the opponent two tricks
later. Perfect recall returns the bot *unwrapped*, which is what keeps a pinned release pinned — and is
now what happens on every rung.

**The version and the rung are rated together, and the offset is per rung rather than per pair.**
`bot_version` says which computer somebody played; `difficulty` says how hard it was asked to play, and
beating it on its gentlest setting and beating it on its hardest are not one achievement. An anchor per
rung *per version* would be a table nobody will ever measure, so `DIFFICULTY_OFFSETS` is one number per
rung applied to the version's anchor — the assumption being that a rung weakens the bot by about the
same amount whichever release is underneath it, which is at least plausible because the levers a rung
pulls are shared by every release. Zero at the top, because `BOT_RATINGS` was measured at the strongest
setting and that is what the app plays by default, so retuning a rung does not shift the whole table.

**The anchors are sent to the client rather than computed there**, so the number on the difficulty row
in Settings, the number beside the computer's seat on the play screen and the number the rating walk
actually used are one number from one place.

**`GET /api/bots` is open, and it is the only route here that is.** The first version sent the anchors
down with the record, which needs a session — so the rating beside the opponent's seat was blank until
somebody had visited the *record screen*, signed in, on that device. Reported as "I don't see the ELO
of the bot when playing", and it is backwards for a number whose whole job is to sit beside the
opponent while you play them. These are constants about the bot rather than about anybody: the same
dozen numbers for every player, revealing nothing about who plays or how they do. `useBotAnchor` reads
the cached copy synchronously so a device that has seen them once draws them offline, which the robot
game requires, and only asks when it has nothing. Three copies of an anchor is three things to forget to
retune, and this ladder is going to be retuned. `botAnchor` returns **null** rather than a guess when
nothing has been fetched that says: a rating is the figure somebody quotes at the dinner table, so a
plausible-looking wrong one is worse than a blank, because nobody checks a number that looks right.

Two nullable-column readings that will look like bugs later and are not, both the same shape as
`bot_version`'s. **A null difficulty means "before the setting existed", not "unknown"**, and is rated
at the *top* rung — which is the honest reading rather than a default, since every one of those games
was played with perfect recall and the full sample count because there was no way to ask for less. And
**an unrecognised rung is stored raw and rated as the weakest known one**: the client can be deployed
ahead of the server and the service worker keeps old builds in circulation, so storing the string the
client sent lets `ratings.ts` come out right by itself once the server learns the name, where dropping
it to null would silently rate the match at the top rung and never correct. The conservative direction
throughout, for the reason v3's anchor was set low — being told you are better than you are is the
error nobody notices and nothing later fixes.

`test/ratings.test.ts` walks the app's own `DIFFICULTIES` list against the server's offset table,
because the two live in different workspaces and nothing else makes them meet. A rung missing from the
server is not an error anywhere: it is priced as the weakest, every match on it under-rates the player,
and nothing says so.

**Bidding by search is costed but not built, and the cost is the whole question.** The bidder is the
last decision in here made with a rule of thumb — it counts tricks with `evaluate.ts`, whose estimate
explains about 40% of what happens, and then spreads a fixed-width bell curve over the guess. Card play
stopped doing anything of the kind long ago and that was the largest single improvement the bot has
had. The reason bidding never followed is cost, and nobody had measured it.

`bidTiming.ts` measures it and decides nothing. **One solve answers a whole strain**, since double
dummy depends on the strain and not the level — 4♥ and 5♥ are the same position — so the cost is
(strains considered) × (samples), not (candidate contracts) × (samples), and one pass prices this hand
declaring *and* defending because a solution carries both seats.

On this machine, at the first call with thirteen cards each and nothing played, which is the worst
case: **7.1ms a solve**, so 25 samples over five strains is **889ms** and over two strains is
**342ms**. `bench/bidcost.ts` is that run.

**The same code is a row in the testing panel — "Time a bid search" — because the number that decides
the feature cannot be taken anywhere but a phone.** It blocks while it runs, on purpose: bidding by
search would block too, and hiding it behind an animation would measure the animation.

**Measured, and the prediction was wrong in the useful direction.** I expected a phone to run this two
to four times *slower* and sized the whole feature around needing a worker. On a real device it is
**2.6ms a solve against the desktop's 7.1 — nearly three times faster.** Five strains at 25 samples is
**331ms on the phone** against 889 here, two strains **123ms** against 342.

The reason, in hindsight: the solver is tight integer and bitmask work with a transposition table, which
is exactly what JavaScriptCore on a current phone SoC is best at, and the baseline is Node under
`vite-node` on a Windows laptop. **For this workload the dev machine is the slow one.** Worth
remembering before sizing anything else around an assumed phone penalty.

**The mean was the wrong summary and it hid the decision.** Reported over 40 deals, a 25-sample pass
over five strains runs **102ms at best and 5,269ms at worst**, median 956 and p90 3,286 — a fiftyfold
spread. On the newest iPhone, a dozen taps gave half under 500ms and a longest of four seconds. The
bench printed an average until this was noticed, which read as a settled cost of about 900ms.

**The cost is hand shape, not hardware.** A double-dummy search collapses where there are long suits
and clear structure and explodes on flat hands with scattered honours. So no per-device tuning of a
sample count can work, and the feature has to be an **anytime search with a deadline** — see
`REQUIREMENTS.md` §2.1 for the v4 design. The uncomfortable corollary is recorded there too: the
expensive hands are the ones a counted estimate serves worst.

**But that number was taken on the newest iPhone, so it is a ceiling and not a floor.** The device that
decides what ships is the slowest one anybody plays on, and this game is played across a family's
phones. Guessing at the spread rather than measuring it: an iPhone four or five years old is perhaps
two to three times slower single-thread, an older or budget Android four to six — so 2.6ms a solve
could be 6 to 15 elsewhere, and five strains every call becomes one to two seconds an auction.

So the design discipline stands even though the fast device does not need it: **one pass per auction
over the two or three strains actually in contention**, which is 123ms on the newest phone and
plausibly three quarters of a second on the oldest. The headroom on a current device is not headroom to
spend.

The same reasoning **withdraws an idea this measurement first suggested** — raising card play's sample
count from 60. That is 156ms a card here and 600 on a slow device, eating the animation on exactly the
phones least able to afford it.

**A sample count chosen from a measured device speed would beat a constant**, and the trade-off is
worth naming before anybody builds it: timing the first few solves and picking a count to fit a budget
adapts across devices, but makes the same seed play differently on different phones, which costs the
reproducibility the seeded engine and the hand log are built on. The way to have both is to measure
once, fix the count for the whole match, and log it beside `strength` — a match stays replayable
because the count it used is recorded.

Two caveats on the raw number as well. It is **one deal against the desktop's twenty-deal average**, and
solve time varies a good deal with shape, so it is the right order of magnitude rather than three
significant figures.

**The bidder can search for its tricks now, and it wins 65% of rubbers against the same bidder
counting them** — 78 to 42 over 120 plays, +205 points a rubber, 3.4 standard errors. Off by default;
`searchBudgetMs` and `searchSamples` turn it on, and `bench/rubber.ts search=200` measures it.

**The value is in the shape, not the centre.** Handing the bidder only the search's *mean* and keeping
the fitted bell curve around it comes out level at 47.5%. The whole distribution wins. Which is the
argument the feature was built on: a flat hand with solid honours and a wild two-suiter have different
uncertainty, and `TRICK_SPREAD` is one number for every hand.

**It measured as a disaster first — 37%, then 33%, then 28% — and all of that was two bugs of mine.**

Replacing `estimateFor` wholesale **deleted the trust in their bid level**, which is worth +651 a
rubber against +467 and is the largest single thing the bidder knows. A better estimate of one term is
not a reason to discard another.

And the mirror was wrong. `searchTricks` solves with the opponent on lead, so it answers *this* seat
declaring — and double-dummy tricks are not independent of who leads, so thirteen minus that number is
not what they take when they declare. Every pass and double was priced off a position nobody was in.
The search is now used **only for this seat's own contracts**, which is exactly what it solved.

Scoping those two took it from 28.3% to 47.5% in mean mode and to 65.0% with the full distribution.
**Both bugs were found by re-reading the code, not by the bench** — the bench said "worse" three times
and could not say why, and the diagnosis I had built on those numbers (that the counted estimate's
optimism was load-bearing) was wrong and would have shelved the feature.

**One constant was invented and deleted in the same session.** The searched distribution is narrower
than the fitted one — its own spread is 1.11 tricks against an error of 1.54 — so widening it to match
looked obviously right, and it is worth nothing: 64.2% unwidened, 66.7% at a third of a trick, 65.0% at
a full one. The theory was formed while the two bugs were making the bidder timid, and the fix removed
the problem the widening was invented for.

Still to decide: whether to switch it on. Doing so changes v3's play materially, so it wants the
record reset or a version bump, and the phone cost measured — 200ms a call, two or three calls an
auction.

**A defensive ace is discounted by how high they bid, which is the first thing to improve that
estimate.** `defendingTricks` summed winners over the four suits and took **the hand and the strain and
nothing else** — two aces counted two tricks whether they bid 2♣ or 7♣. But the higher they bid the
shorter their side suits must be, and a side-suit ace against a high trump contract does not cash, it
gets **ruffed**. `rawTricks` has said the declaring half of this from the start; the defending half
never got it.

| swept against par, 417 real auction positions | error |
| --- | --- |
| 0 — as shipped | 1.08 ± 0.03 |
| 0.12 — my guess | 1.01 |
| **0.25 — fitted** | **0.97 ± 0.03** |
| 0.35 | 1.00 |

**The turn at 0.35 is the point rather than the minimum.** A sweep improving to the edge of its range
would only say the optimum lies past where the looking stopped, and picking that endpoint is fitting to
the range. Worse either side is what makes 0.25 a fitted value. Ten percent off an estimate nothing had
improved before — the searched version measured 1.14, which is why it was removed.

**No discount in no-trump**, where an ace always cashes, which is the same asymmetry `rawTricks` draws
for declaring; **none on trump honours**, since a trump ace cannot be ruffed; and it is keyed on the
**excess above level three**, because `DEFENSE_CALIBRATION` was fitted across the levels the bidder
reaches and an ordinary contract's ruffing is already inside its intercept. The rule `RACE_FREE` states:
never the level of a quantity, always the departure from what an ordinary hand holds.

**And it buys nothing in matchpoints, which is the third time an estimate has improved without
converting.** 240 corpus boards, the same bidder either side with only the discount differing — and
because every generated run predates `defendingRuff`, the field is the uncorrected bidder and the
comparison is exactly paired:

| 240 boards | mean placing |
| --- | --- |
| counting a defensive ace flat | **49.5%** |
| discounting it by how high they bid | **49.2%** |
| difference | **+0.2 ± 0.7 — 0.3σ** |

**The reason is dilution, and I had already proved it for the previous change.** `estimateFor` blends
this hand's read with their bid level at `THEIR_BID_WEIGHT = 0.75`, so the term this corrects carries
**0.25**. Eleven hundredths of a trick of accuracy becomes **under three hundredths** in the blend —
present and inert, the same threshold `LAST_TIME_WEIGHT` at 0.20 is recorded as failing at. Having
argued exactly this to explain the defending search's null, I then built another correction to the same
quarter-weighted term and expected a different answer.

**So the structural finding is the useful one: the own-hand term cannot pay, at this weight, however
good it gets.** Which makes the follow-up a *weight* rather than another estimate. `THEIR_BID_WEIGHT`
was fitted against a counted defending estimate carrying ~1.5 tricks of error; the term is now
measurably better, so the optimal trust in their bid should have moved down. That sweep has been named
in this file since the defending search and never run.

**What is not excluded is a small benefit**: ±0.7 leaves anything from −1.2 to +1.6 on the table. What
is excluded is the multi-point win the doubling split suggested — the bot's doubles losing 121 a board
against a person is not fixed by this.

**It is a v3 correction rather than a v4, which was asked for and is a real trade.** This file's own
threshold says a release with a real history cannot be corrected in place, and v3 now has 68 sessions,
1,449 logged deals and a rating line — so **recorded v3 results now span two slightly different
opponents**, and that cannot be undone. What the change buys is a bot that stops doubling slams it
cannot set; what it costs is the exactness of that history.

**v2 is spared, and the first attempt did not spare it.** `defendingRuff` is per release, so a
superseded release stays the fixed reference it exists to be. But the parameter defaulted to the fitted
value, and an absent field arrives as `undefined` — which fires a default, so the correction reached
every release that had not asked for it. **Absent has to mean off**, which is exactly what
`searchBudgetMs: 0` is spelled out for on the difficulty rungs, one file away.

**One call moved across the eight pinned deals**, and it is the case this was built for: v3 competed
with 5♥ where it had doubled 5♦.

### Open threads

- **A doubling margin is built, the bench it asked for exists, and the margin turned out not to be the
  lever.** This thread predicted the fault as a **winner's curse** — a double is chosen by comparing two
  expected values computed from an estimate carrying a trick of error, so on close hands the coin that
  decides is the *error*, and the doubles taken are the ones it erred optimistically on. `DOUBLE_MARGIN`
  declines the marginal cases; in points, through `creditIn`, and zero by default.

  It also diagnosed, correctly, why nothing could measure it: `compare` read **+0.0 ± 0.0** at a margin
  that stopped every double and at one that stopped none, because the bot doubles ~5% of board-runs and
  the decision is diluted once into a board and again into a session mean. **The unit was wrong**, and
  it named the fix — *a bench of the decision, not of the sitting*.

  **That bench is `bench/doublepar.ts` and it says the margin does nothing.** The shipped zero is
  already the best setting, and the two predictions this thread made are both wrong: `TRICK_SPREAD` is
  **1.30 against 1.29 measured**, so there is no overconfidence to correct, and three further levers
  came back null. The surviving half of the diagnosis is the important one — *why* improvements to the
  estimate's centre buy nothing — and it is sharper now: **correcting a bias does not create
  discrimination.** See the doubling threads below, which supersede this one.

- **The defending estimate's accuracy and its points value disagree, and points wins. Three
  measurements now say the same thing.** The blend pricing a contract *they* declare is
  `(1 − w) × this hand's read + w × their bid level`, shipping at **w = 0.75**. Against double-dummy par
  over ~830 real auction positions it is plainly off the minimum:

  | w on their bid | flat own-hand term | with `defendingRuff` |
  | --- | --- | --- |
  | 0.25 | 0.986 | **0.946 ± 0.025** |
  | 0.50 | **0.975 ± 0.025** | 0.979 |
  | **0.75 — shipped** | 1.045 | 1.061 |

  Bracketed in both columns, 0.75 on the wrong side in both, and the best combination **11% more
  accurate** than what ships. The optimum also moved from 0.50 to 0.25 once the own-hand term improved —
  the one prediction in this stretch that came out right.

  **And taking it loses.** Played on 240 corpus boards, the discount *and* w = 0.25 against the bidder
  that made the field:

  | 240 boards | mean placing |
  | --- | --- |
  | the corpus bidder — flat ace, w = 0.75 | **49.5%** |
  | 11% more accurate — discount, w = 0.25 | **48.7%** |
  | difference | **+0.8 ± 1.1 to the shipped bidder** |

  Not significant, and the *sign is against the accurate bidder* — while the accuracy gap that produced
  it is eight standard errors. So this is not a null waiting on a bigger sample; it is accuracy failing
  to convert, for the third time after the defending search and the discount alone.

  **The reason is asymmetry, and it is why the original fit is not wrong.** This file records
  `THEIR_BID_WEIGHT` being fitted as a *rubber margin* — "+651 a rubber against +467, on a plateau from
  0.6 to 0.9". Trusting their bid makes the bot slower to believe it can beat a contract, so it competes
  and doubles less. That costs accuracy and buys points, because the payoff is not symmetric: **a wrong
  double at the slam level is ruinous where a missed one is cheap.** An estimator is scored on distance
  from the truth; a bidder is scored on what its errors cost, and those are different objectives.

  **So the standing rule earns another entry: measure in the currency the game is settled in.** This
  file already carries it three ways — card play in tricks rather than points, the bidder over whole
  rubbers rather than deals at love all, a mirror on matches won rather than points. Par accuracy is the
  fourth instrument to be right about its own question and wrong about the game.

  **What is left open is not the weight but the payoff.** Nothing prices a *wrong* double against a
  right one; both estimators are fitted to sit near the truth on average, and the loss the hand log
  records — the bot's doubles at **−121 a board against a person's +327** — is a loss in the tails, not
  the centre. A better estimate cannot fix that. A cost model for doubling might.
- **The bot's doubles do not lose money, and the figure that said they did was the wrong
  counterfactual.** This thread used to read "−121 a board against a person's +327", measured over 68
  Doop sessions, and it closed by naming its own flaw: *the honest figure for the doubling decision
  alone is the difference against the same board undoubled, which nothing has computed yet.* Computed
  now — re-score every doubled result at `doubling: "none"` and take the difference, which cancels the
  honors and the contract and leaves the decision:

  | what the double itself was worth | doubles | per double |
  | --- | --- | --- |
  | **the bot** | 832 | **+96 ± 9** |
  | **the person** | 42 | **+240 ± 38** |

  So the bot's doubles are **profitable**, and −121 was the cost of *conceding the contract*, most of
  which the double did not cause. The person is still better — and doubles 12.4% of the boards they
  defend against the bot's 5.2% — but the gap is 2.5× rather than a change of sign.

  **And "it should double more" is wrong, which took a bench of the decision to establish.** The
  sitting is the wrong unit: the bot doubles about 5% of board-runs, so 240 corpus boards carry a dozen
  doubles, diluted once into a board and again into a session mean — `compare dmargin=` read **+0.0 ±
  0.0** at a threshold that stopped every double and at one that stopped none, which is an instrument
  with nothing in it rather than a null. `bench/doublepar.ts` makes every settled contract a case,
  because every one of them is a double somebody took or passed up, scored against double-dummy par
  with the final contract rather than the one standing when the bot thought about it — a double can be
  run from.

  | `dmargin` | doubled | the bot's value | an oracle | its doubles set |
  | --- | --- | --- | --- | --- |
  | +100 | 0.0% | +0 | +45 | — |
  | **0 — shipped** | **2.0%** | **+4 ± 3** | **+45** | 63% |
  | −50 | 8.8% | +5 ± 4 | +45 | 57% |
  | −100 | 43.3% | **−18 ± 7** | +41 | 40% |
  | −200 | 90.5% | **−118 ± 10** | +35 | 26% |

  **The threshold is already right and nothing moves it upward.** Four times more eager bought +1;
  twenty times lost 22, and the set rate falls 63 → 57 → 40 → 26% as the line drops. So the person's
  12.4% is *downstream* of discriminating well enough to find that many, not a rate the bot can copy.

  **The bot captures 9% of what is there**, +4 of an available +45, and the available part sits where
  it is worst: **+83 a contract at level 4-5 and +108 at 6-7**, where it takes +13 and **−4**. That
  reproduces the slam coin-flip above from a second direction.

  Two caveats on every figure here: the oracle knows both hands, so +45 is a bound no blind policy
  reaches; and par is perfect defence against a bot that throws away 0.4 tricks a deal, so it flatters
  doubling on both sides of the comparison.

- **Three levers were measured on that bench and all three are nulls, which locates the fault.**
  Frequency is above. The other two:

  **The defending blend weight.** `bench/doublepar.ts weight=W`: 0.25 is **−4 ± 5**, 0.50 is **+6 ±
  4**, the shipped 0.75 is **+5 ± 3**, 0.90 is **+1 ± 1**. So 0.75 stands, and the long-standing
  disagreement between par accuracy — which prefers 0.25 — and the rubber fit, which chose 0.75, is now
  settled *in the currency of the decision itself* rather than inferred from a sitting. The asymmetric
  payoff was the right explanation.

  **The estimate's centre, which is genuinely miscalibrated and still does not pay.**
  `bench/defenddrift.ts` asks whether `estimateFor`'s defending branch sits on the truth, over **4,055
  positions where a double was legal**. It does not, and the error changes sign with the level:

  | | 1-2 | 3 | 4-5 | 6-7 |
  | --- | --- | --- | --- | --- |
  | par minus the estimate | **+0.47** | +0.11 | −0.29 | **−0.86** |

  A straight line `0.861 − 0.272 × level` removes it exactly — residual bias **+0.00**, spread 1.29 →
  1.23 — and the mechanism is plain: a one-level bid is a **floor** somebody had to start at, so the
  estimate is too harsh; a slam bid is where competitive escalation **stopped**, so the bot credits a
  slam bidder with a trick they do not have and sits there while it makes.

  `BotTuning.defendingDrift` takes it out, and over 600 deals an arm: **+4 → +6 → +5** at strengths 0,
  0.5 and 1. A null — but not a flat one. Level 4-5 improves monotonically (+9 → +15 → **+23** of an
  available 78, on ~195 contracts) and level 6-7 **collapses** (+10 → +4 → **−78**), going to doubling
  100% of them. The two cancel.

  **Which is the finding, and it is the same one three times: correcting a bias does not create
  discrimination.** At slam level the estimate carries 1.21 tricks of spread with no signal in it, so
  moving the centre takes the bot straight from never doubling past doubling the right ones to doubling
  all of them, with nothing useful in between. Every lever that moves *where the line sits* leaves *how
  well it sorts* untouched, and sorting is the whole of what the bot lacks.

  **`TRICK_SPREAD` was the other suspect and it is innocent**: 1.30 assumed against **1.29** measured,
  so there is no overconfidence and no winner's curse to widen away. That was the hypothesis this work
  started from and the measurement killed it.

  Left gated and off, because `searchDefending`'s precedent says a null lever is deleted rather than
  kept — but the level-4-5 cell is on ~195 contracts and the slam cell on 21, and capping the drift
  below slam level would mean fitting a constant **to the outcome** on that thin cell.

- **The defence-versus-declaring gap has gone, and it was noise.** At 148 boards it read 66.8%
  defending against 54.1% declaring — a 13-point split recorded here as "the person's edge is almost
  entirely on defence", and as the mirror image of the bot's own hand-log asymmetry. At 565 boards it is
  **60.1% against 58.1%, a gap of 2.0 ± 3.3**: nothing.

  Both halves moved toward each other, which is what regression to the mean looks like rather than a
  change in how anybody plays. **The narrative built on it was wrong and the error bar said so at the
  time** — the same mistake this file has now recorded three times, after the +0.01 ± 0.02 margin
  coefficient and the 0.8σ objective difference. An asymmetry worth acting on has to survive its own
  sample growing.


- **The bid search is what makes v3 overreach, and the width is most of it.** The estimate's centre is
  unbiased, so a bidder landing half a level above par had to be pushed there by something else. Three
  arms over 241 logged deals — a person's own hands, both seats driven by the arm's own bidder, par
  solved for whatever contract it settles on:

  | arm | centre | width | level bid over par |
  | --- | --- | --- | --- |
  | `counted` | counted | fitted 1.3 | **+0.07 ± 0.10** (bid 2.96) |
  | `mean` | searched | fitted 1.3 | +0.20 ± 0.10 (bid 3.25) |
  | `odds` | searched | **searched** | **+0.58 ± 0.10** (bid 3.72) |
  | | | **width alone** | **−0.37 ± 0.07, 5.3σ** |

  **The bidder with no search bids essentially at par.** All of the overreach the hand log blames v3 for
  is the search: +0.13 from its centre and **+0.37 from its width**. And +0.58 is the same figure the
  hand log measures independently on played deals (+0.46), from a different direction.

  **My prediction was exactly backwards and the reason is already written down elsewhere in this file.**
  I expected the searched spread — 1.11 tricks against the fitted 1.3 — to *narrow* the distribution and
  reduce overreach. But the two numbers are not the same quantity: `TRICK_SPREAD` was fitted against
  **how far the estimate lands from what happens**, where the search measures **how far par moves across
  the hands they might hold — no play error in it at all**. `searchTricks`' own doc says this, in the
  paragraph explaining why widening was rejected; nobody noticed it cut the other way too.

  So the searched distribution prices every contract as though the bot will play it double dummy — and
  it throws away **0.36 tricks a deal**. With a game bonus in reach the payoff is convex, so a
  distribution carrying real hand-to-hand variance and no play error captures upside the bot will not
  realise.

  **The candidate that follows is a shift, not a widening.** Nobody has tried moving the searched
  distribution *down* by what the bot actually gives away. It is one constant, it is already measured,
  and it predicts the `odds` arm should fall toward the `counted` arm's +0.07 without giving up what the
  search is worth — which the ladder prices at about **108 rating points**, so simply turning it off is
  not the answer.

  **Two cautions before anyone acts on this.** The search was measured at 65% of rubbers when it landed,
  and overreach is nearly free in a bench where nothing doubles — which is how most of this file's
  margins were taken. And this bench measures *level against par*, not points won: a bidder that bids at
  par is not automatically better, which is the whole reason `bench/rubber.ts` exists.

  **`bench/spread.ts` had a bug that only announced itself by printing `NaN`.** It pushed whatever each
  arm settled on, so a deal one arm passed out and another bid left three arrays of different lengths —
  and the paired difference subtracted one deal's figure from another's. It requires all three arms to
  settle now, or drops the deal from all three, and reports how many that excludes (59 of 300).


- **Searching the position the opponent declares is built, measured twice, and worth nothing in either
  currency.** `searchTricks` had always solved with the opponent on lead, which answers what *this* seat
  takes declaring; the branch pricing a pass, a raise or a double against a contract **they** would
  declare went on counting. `SearchOptions.defending` is a second solve of the same guessed hands with
  this seat leading — not the first read backwards, since `13 − x` is what they take *while this seat
  declares*, a position nobody is in. Gated on `BotTuning.searchDefending`, **off**.

  | | rubbers, `bench/rubber.ts 160 8 defend=500` | matchpoints, `bench/field.ts compare 200 defend` |
  | --- | --- | --- |
  | result | 46.6% ± 2.8, 320 plays | 47.9% against 48.9%, 200 boards |
  | from even | 1.2σ | **+1.0 ± 1.0 to counting** |

  **The second run was the one currency left to try, and it was my prediction.** A recorded Doop board
  went **−810 where the field went −780**: 30 points of score and **50 percentage points** of placing, so
  matchpoints price a defensive trick enormously higher and the rubber bench looked like it was diluting
  the effect away. Wrong, and instructively: the currency changes what a **trick** is worth, not what a
  **better estimate** is worth. An estimate only pays if it changes a call *for the better*, and the
  census says it already changes **a third** of the calls where their contract stands — the capability
  fires, and the changed calls simply are not better ones.

  **The baseline arm is the control and it held exactly.** A is the generator's own configuration and
  came back at **48.9%**, the same figure this file records for the corpus self-calibration null. An
  instrument reproducing its own known null to the tenth is one whose other arm can be believed.

  **What is still untested is the premise, and it is now the only candidate left.** The 1.04-against-1.54
  accuracy figure behind all of this is a **declaring** number. Nobody has measured whether a searched
  estimate beats a counted one when the *opponent* declares — and there is a specific reason to doubt it:
  the search guesses their hand from the sampler, and `impliedByTheirBid` exists precisely because this
  seat's read of a hand they have bid is weak. A par measurement in tricks costs about a minute and
  should have been run first. If the searched estimate is no more accurate, `searchDefending` should be
  deleted rather than left gated off, and the **−135 a deal** the hand log once blamed on defence wants a
  different explanation — the doubling threshold, or pricing a pass against a contract they may improve.

  **This thread was recorded once and I deleted it**, with a range edit that replaced everything between
  two other threads while writing up a later result. The code stayed, the finding did not, and it was
  only noticed because the same measurement came round again. **A range replacement over a list of
  findings is a delete of whatever happened to sit between the anchors** — this file is a record before
  it is a document, and edits to it want the same care as edits to the bench.


- **The recorded Doop boards now read 910, and the person places 58.3% ± 1.3 — the bot is losing by
  8.3 points of placing, 6.4 standard errors.** The corpus is 15,994 results on 1,998 boards, 913 of
  them human; `field_boards` plus `field_results` is the whole instrument and `wrangler d1 execute
  --remote` is how to pull it. Three things that earlier readings of it got wrong are corrected
  elsewhere in these threads — the doubling figure, the defence/declaring split, and the claim that the
  deficit sits in one place.

  **It does not sit in one place.** Split by who bought the contract, by vulnerability, by strain, by
  level, the person's placing sits between 54% and 63% almost everywhere. A deficit that uniform is not
  a bidding rule; it is the bot being slightly worse at everything, which is what sent this at the draw.

  **What the 878 hand-logged Doop deals say**, through `bench/hands.ts` — and note the log's seed was
  useless for these until `seedOf` landed, so the join is by timestamp and contract:

  | | the person | the computer |
  | --- | --- | --- |
  | tricks thrown away a deal | 0.39 | 0.42 |
  | contracts made | **65%** | **54%** |
  | makeable at par | 64% | 57% |
  | level bid over par | **−0.05** | **+0.21** |

  **Card play is at parity and the bidding is not.** The bot bids a fifth of a level over par and makes
  eleven points fewer of its contracts than the person does — in a format where a failed contract is a
  bottom rather than a small loss. That is the case for pricing a board in placings rather than points,
  and it is also what `TRICK_SPREAD`'s width predicts: the searched distribution carries par variance
  with **no play error in it**, while the bot throws away 0.36 tricks a deal.

- **How much a board's placing is worth, as a function of beating the field — measured, not assumed.**
  Over all 1,998 corpus boards, what a score N points above the board's own median places at:

  | +0 | +1 | +10 | +50 | +100 | +500 |
  | --- | --- | --- | --- | --- | --- |
  | 50% | **84%** | 84% | 91% | 93% | 99% |

  Median within-board spread is **32 points** and **23% of boards are flat** — every recorded run on
  them scored alike. So in points +500 is ten times +50; in matchpoints it is **1.09 times**. Fitted,
  the curve is a jump of **0.34** for beating the field at all and a tail of scale **145 points** after
  it — sum of squares 0.0013, against 0.2325 for the best single-scale tanh, reproducing every row to
  within a point.

  **The asymmetry is what a points bidder structurally cannot express.** Above the field the curve is
  concave, so variance is punished: a contract with a better average and a worse likely outcome places
  worse. Below it the curve is convex, so a disaster costs barely more than a small loss. This is the
  measured foundation under the matchpoint-objective thread.

- **The recorded Doop boards are a paired instrument against a human bidder, and nothing reads them
  yet.** 18 sessions, 148 boards, **mean placing 59.1%** against a corpus calibrated to 50 — so the
  person beats the bidder that generated the field. Each board is the sharpest comparison this project
  has: *same stock, same opposition, same field*, a human bidder instead of the bot. That is exactly
  what `bench/field.ts compare` does for two bots, and the deal cancels outright.

  | over 148 boards | boards | mean placing | tops | bottoms |
  | --- | --- | --- | --- | --- |
  | **they declared** | 58 | **66.8%** | 22 | 10 |
  | **you declared** | 88 | **54.1%** | 26 | 24 |

  **The person's edge is almost entirely on defence**, and that is the exact inverse of the bot's own
  hand-log split — it gains on contracts it declares and bleeds on the ones it lets the other seat buy.
  Two independent measurements pointing at the same asymmetry from opposite ends.

  And the level table is a direct target for the `TRICK_SPREAD` thread: the person opens at the one
  level on 12 boards where the field averages **1.99**, placing 49.4% — their worst bracket — and takes
  59.3% at the four level on their largest sample. Since both contracts sit against the same field, "how
  does the bot's level compare with a human's on identical cards" is a query rather than a simulation.

  **What to build when there are more: a `compare` mode that ranks the *recorded* boards instead of a
  second bot.** What not to build is an equity fit off this — a rubber-indexed table needs rubbers, and
  a session has no standing at all.

  **The sample is the thing to wait on.** 148 boards is about ±4 points on an aggregate: enough for the
  13-point defence gap, not enough per hand shape. The four-level row is already worth believing; the
  one-level row at 12 boards is not.


- **The equity table has now been re-fitted under two doubling regimes and lost both times, which
  exonerates it.** The shipped table was fitted from rubbers where **nothing ever doubles** —
  `bench/equity.ts` had no doubler at all until `bench/oracle.ts` was extracted and shared — so it
  learnt what a standing is worth in a world where overreach is free. That looked like the explanation
  for the one thing the hand log still blames v3 for: it bids **half a level above par** where v2 bid
  at par, and 273 doubled deals carry the whole remaining deficit.

  | 320 plays each, `table=refit oracle=both`, 8-sample card play | rubbers won | **points margin** | down 2+ |
  | --- | --- | --- | --- |
  | re-fit at **down 2** | 51.3% ± 2.8 (0.5σ) | **−1491 ± 394, 3.8σ** | 17% of deals, 2225 a rubber |
  | re-fit at **down 3** | 48.3% ± 2.8 (0.6σ) | **−587 ± 282, 2.1σ** | 8% of deals, 1174 a rubber |

  **Null on rubbers both times and worse on points both times**, which is coherent rather than
  contradictory: doubled penalties go *above* the line, so they bleed points without changing the race
  to a hundred below it.

  **The calibration step was right about the first failure and did not rescue the second.** Down-2
  doubles **42%** of v3's deals against a person's **19%** over 1,449 logged deals; down-3 gives 22%,
  which is the matched rate. Re-fitting there cut the damage by about two thirds — and left it the wrong
  side of zero. `ORACLE_FROM_DOWN` is a flag now (`from=N`, default 2) and is read from the command line
  inside the shared module, so the two benches cannot be run at different thresholds by accident.

  **So the conclusion is about where overreach is *not*.** Two re-fits, two regimes, both producing more
  sensible-looking coefficients than the shipped table — `level.part` came out **positive under both**,
  where every no-doubling fit made it negative — and neither beat it. **How a standing is priced is not
  what makes v3 stretch.** `EQUITY_DOUBLED` stays beside `EQUITY` as a rejected candidate so the numbers
  sit next to the result they got.

  **What `level.part` now has is a mechanism rather than a fourth value.** The shipped −0.2204 says a
  part-score at level makes you *less* likely to take the rubber, and `equity.ts` flags it as not
  understood across four fits. Under both doubling regimes it is positive. The reading: with no doubler,
  a seat merely holding a part-score is disproportionately one that **settled** when it should have
  stretched, so the fit reads "part-scores lose" as causal. Punishment removes the selection effect.
  That is worth keeping even though the tables carrying it lost.

  **Next suspect, and it is not the objective.** The estimate is unbiased — declaring bias +0.07 tricks
  over 2,380 hand-strain pairs — so a bidder that bids half a level over par with an unbiased centre is
  being pushed there by the *width*. `TRICK_SPREAD` is one fitted number applied to every hand, and an
  over-wide distribution stretches: with a game bonus in reach the upside tail is worth more than the
  downside costs, so the bidder buys a contract the centre does not support. That is testable against
  the searched spread, which measures 1.11 tricks against the fitted 1.54 — and it predicts the shipped
  bidder should overreach *less* on hands where the search completes, which the hand log can be asked
  about directly.

  **One read-out lie found while checking this, and it is the reason the run was checked at all.** The
  `oracle=both` header printed "from down 2" as a literal while the `reference` branch interpolated
  `ORACLE_FROM_DOWN`, so the log could not say which threshold had run. The flag was verified to work by
  importing the constant directly rather than by trusting the header. **A read-out that states a
  constant it does not read is not a read-out** — this directory has now recorded that failure in the
  census, in the error bar, and in a header.

- **`bench/field.ts compare` is the most sensitive instrument in here, and the reason is the
  pairing.** Two bidders over the same corpus boards, each ranked against the field already on them:
  same stock, same opposition, same field, only the bidder differs, so the deal cancels outright —
  duplication doing for a measurement what §1.8 does for a game. Every other bench fights the deal,
  which is why `bench/rubber.ts` needs hundreds of rubbers to separate two similar bidders.

  **And it calibrates itself, which no other bench here does.** The field was generated by the bot at
  a known configuration, so a bidder that plays like the corpus scores **50% by construction** — no
  reference opponent to choose and no anchor to invent. That matters because `bench/rubber.ts` has
  twice been caught by a reference quietly handicapping one side. Measured: the corpus's own
  configuration came back at **48.9% over 200 boards**, which is the null holding.

  **It has to be seeded outside the corpus's own range**, and getting that wrong is silent. Generation
  derives its runs as `seed ^ (run * 2 + 1)`, so 1 through 16 are taken; seeding the bidder under test
  at `seed ^ 1` makes it a byte-for-byte replay of corpus run 0, which ties with itself on every board
  and is dragged toward 50% however it bids. Caught only because the first run returned exactly 50.0%.

- **The field bidder was inheriting the rubber's objective, and it cost five points of placing.**
  `objectiveFor` had no case for `"field"`, so under v3 a session was priced by the change in its
  chance of taking a rubber it could never have. Measured against the same bidder pricing as a
  duplicate board:

  | | mean placing |
  | --- | --- |
  | duplicate objective | **48.9%** |
  | rubber equity objective | 44.0% |
  | difference | **+4.9 ± 1.9 over 200 boards**, 2.6σ |

  Five points of placing is a large effect in matchpoint terms, and it was live. Same shape as the bug
  `botTuning.ts` already records — a function written so two callers could not disagree, with a case
  missing rather than a caller missing.

- **Duplicate's own objective and plain points are indistinguishable in a field session, measured
  rather than assumed.** At 200 boards points was ahead by 1.5 ± 1.9, which was 0.8σ and was written
  down here as a hypothesis: what `points` adds and `duplicate` does not is `positionalValue`, a credit
  for part-scores and games a session can never bank — plainly wrong for the reason it exists, and yet
  under **matchpoints** competing hard for a part-score is *correct*, since a part-score that beats the
  field is a top. So the wrong credit might have been producing roughly right behaviour, which would
  have been the second pair of errors in here that happen to cancel.

  | over 500 boards | mean placing |
  | --- | --- |
  | duplicate objective | **48.7%** |
  | the same bidder pricing in points | **48.6%** |
  | difference | **+0.1 ± 1.2** |

  **The sign flipped and the gap vanished**, so there was nothing to explain: the credit is not
  compensating for anything, it simply does not reach far enough to change a call. Both arms sit about
  a point under the 50% self-calibration mark, which is the corpus null holding — neither pricing beats
  the bidder that generated the field.

  Worth keeping as an instrument note rather than a finding: **0.8σ is a coin flip and this file
  treated it as a direction long enough to build a mechanism for it.** The error bar said so at the
  time. Same lesson as the +0.01 ± 0.02 margin coefficient that got written down as "points that are
  not progress toward a game do not bring the rubber closer" and turned out to be +0.08.

- **The bot maximises points in a format scored on placement, and that is the same mispricing this
  file has already recorded twice.** `objectiveFor` gives Doop the `"duplicate"` objective, on the
  argument that a field board *is* a duplicate board — no rubber, prescribed vulnerability, the deal
  settled where it is played. That is right about how the **deal** is scored and wrong about how the
  **format** is: §1.8a settles a board in *matchpoints*, and duplicate settles it in points.

  In bridge those are different games and the difference is not a nuance. Under matchpoints what a
  result is worth is its **rank**, not its size: an overtrick that lifts you past one more entry is
  worth exactly what a slam bonus is, and going down 100 to beat a part-score the field is making is a
  top rather than a loss. Expected points and expected rank agree often enough to hide the gap and
  diverge precisely on **risk** — points favour the best average, matchpoints favour the likeliest
  outcome. A bidder pricing in points will take a line that is worth more on average and places worse.

  The proper objective converts the bidder's own sampled outcome distribution into **expected
  matchpoints against a plausible field** rather than into points. Two things make that tractable:
  `searchTricks` already produces a *distribution* rather than a point estimate — which is the thing
  that made searching worth 65% of rubbers, since "the whole distribution wins" and handing the bidder
  only its centre came out level — and the corpus is a real field to price against.

  **Three warnings, and the first is the one that would ruin it.** The bot must never be handed the
  board's actual traveller: the player is not given it until the deal is over (§1.8a enforces that
  server-side), and a bidder that had it would be playing a different game from the person it is being
  compared with. It has to price against a *modelled* field, not the real one. Second, the same
  circularity that bit the equity table twice applies — a field fitted from the points bidder's own
  results is an opponent model of that bidder. And third, `bench/rubber.ts` has no field mode, so
  nothing can currently play one objective against the other; building that instrument comes before
  building the objective, on this file's own repeated evidence that the instrument is what is usually
  wrong.

  Worth stating what is *not* suspect: the deal-level pricing is sound. A field deal really is scored
  by `scoreDuplicateDeal` with vulnerability prescribed and no standing, so the objective is correct
  about everything except the currency the result is finally read in.

- **The ladder was spaced on its one inert lever, and measuring one lever at a time is what fixed
  it.** The first ladder guessed four rungs varying recall 3/6/10/13, samples 6/15/30/60 and bid search
  0/40/120/250ms together. Three of the four turned out to be **the same opponent**: Tournament against
  Championship was 40–40 over 80 rubbers, Club 37–43. Only Kitchen was distinct, at 23.8%.

  A rung is three levers moved at once, so that pair measurement said the bottom was real and could not
  say *which* lever made it real. `bench/rubber.ts levels=` takes a `recall/samples/search` triple for
  exactly this — one run per lever, each moving a single setting away from Championship, 40 rubbers
  each:

  | change | win rate | worth |
  | --- | --- | --- |
  | recall 13 → 3 | 57.5% ± 7.5 | **nothing** |
  | samples 60 → 6 | 40.0% ± 7.4 | ~70 |
  | bid search off | 35.0% ± 7.3 | ~108 |
  | solver off entirely | 17.5% ± 6.1 | ~269 |

  **Memory is worth nothing and it was the lever the ladder varied hardest.** 57.5% is the *forgetful*
  side ahead, a null with the wrong sign — and that arm pits full recall against almost none, so it is
  also the draw-replay capability against nothing, since replaying the opponent's draw needs all
  thirteen. That capability improved the trick estimate when it was built (1.07 → 1.04 against par) and
  does not survive into rubber outcomes. The same lesson as the auction-reading sampler pointing the
  other way: **a change measured in tricks and a change measured in points are different claims.**

  The parts compose about additively — Kitchen moved all three and measured ~202 against the 178 the
  parts predict — so there is no interaction to hunt for.

  **There is a fifth lever now and it deliberately does not rate the rungs**: remembering a *board*
  across deals, worth +157 ± 52 points a session. It rides on the same `keeps` value, so the top rung
  has it and the rungs below do not — but it exists only in duplicate, where a stock comes round
  twice, so it cannot appear in a table of rubber margins and the offsets above are untouched by it.
  A rung is priced by the format it was measured in.

  **The rebuilt ladder is three rungs, not four, and the fourth was removed because it did not exist.**
  Four rungs would sit inside the noise of the instrument measuring them. **Kitchen 1050, Club 1200,
  Championship 1400**, measured at −357 and −191 and rounded toward zero, which is the conservative
  direction: a rung rated slightly stronger than it plays gives slightly less credit for beating it.

  **`searchBudgetMs: 0` rather than an empty tuning, and this would have shipped wrong.** The rung's
  tuning is merged *over* the release's, so a rung leaving the key out inherits whatever the release
  set rather than turning the search off. An empty object reads as "no search" and means "whatever it
  said". `test/forgetful.test.ts` requires every rung to state a budget explicitly.

  Two things worth knowing before re-measuring anything here. **`nodouble` belongs in every one of
  these runs**: the oracle doubler handicaps whichever seat it is applied to under solver card play, and
  a control run of two identical bidders came back 61.8% because of it. And **the rungs are compared to
  each other rather than to par**, so the offset is what a rubber margin says — the only bench that can
  price a bidder at all.

  **The levers do not compose, and that is the finding that shaped the final ladder.** With the bid
  search on, going from 60 samples to none is worth 172 points; with it off, the same change is worth
  70. Turning off one way of thinking makes the other matter less. So stacking every lever reaches only
  **−261**, not the −380 the parts suggest — measured, not assumed, after the parts had already been
  added up once and found wanting. That left Kitchen and Club about seventy points apart, which is the
  original failure in miniature.

  **The simple bidder is the one lever that did compose**, taking the rung from −261 to **−357**, and
  the reason is worth keeping: it is not more of the same kind of weakening. Fewer samples and less
  search are both "think less about what a contract is worth", and they saturate against each other. A
  bidder that asks a different question does not. Its behavioural signature says the same thing —
  **down two or more in its own contract fell to 2% of deals from 13%**. It is not losing by
  overreaching; it bids only what it can make and simply never competes.

  **A floor was expected and there is not one where I guessed.** At 20 rubbers the simple bidder was
  tracking 10% and I wrote that rubber outcomes have a luck floor around 10–15% that no weakening gets
  past — the draw being 26 decisions and the deal most of the variance. The second twenty went 1–19 and
  it finished at **7.5%**. The floor may well exist; it is lower than it looked, and calling it from
  half a run was the same mistake as reading a win rate off the first five rubbers.

  **So the bottom rung got a different bidder rather than less of the same one.** `simpleBidder` is the
  rule the bot used before contracts were priced in points — bid the highest contract you think you can
  make, and otherwise pass — whose replacement was worth **+464 points a rubber, 775 rubbers to 225**.
  It lived in `bench/rubber.ts` as the reference the current bidder has to beat, described there as "not
  a bot any more"; it is a bot again, and `bench/rubber.ts` imports it from `src/` rather than keeping
  a copy.

  **The argument that changed my mind had nothing to do with strength.** Every other lever makes the
  bot think *less* about the right question. This one asks a **simpler and more natural** question, and
  "can I make this?" is how a person new to the game bids — nobody who has just learned it is pricing a
  contract against a rubber standing and weighing a sacrifice. It is the only lever that makes the
  computer weak in a way you could explain to somebody, which is the standard every rung here is held
  to. It does cross the release/rung boundary — Kitchen bids what no release ever shipped — and that is
  written down in `release.ts` rather than left to be discovered.

  **That open thread got measured and it reversed the conclusion.** Recall was called worthless off one
  arm at Championship settings, and the note said the low-sample case was untested. Measuring Club
  directly settled it: at six samples and no search, recall 13 against 3 is worth about **76 points**,
  where at full strength it measured **+48** — a null with the wrong sign.

  | recall 13 → 3 | worth |
  | --- | --- |
  | at 60 samples, search on | +48 |
  | at 6 samples, no search | −76 |

  The mechanism is plain in hindsight: with sixty sampled hands a card wrongly left in the pool is
  diluted across all of them; with six it is a sixth of everything the bot believes. **Memory matters
  exactly when there is little else to lean on** — which is why it is useless at the top of a ladder and
  a real lever at the bottom, the reverse of how the first ladder used it.

  Neither figure is individually significant — 1.0 and about 1.2 standard errors, the gap between them
  around 1.8 — so it is evidence rather than proof, and it is used only to place a rung whose combined
  build has been measured directly. Club ships as recall 3, which is exactly the configuration the old
  four-rung Kitchen was measured at over 80 rubbers.

  **Kitchen went forgetful too, and there the prediction held.** A ladder where the kitchen-table
  opponent has the better memory is not a ladder, so `forgetful.test.ts` rejected the mismatch. Recall
  costs Kitchen nothing — 10.0% against 7.5%, inside the noise — because recall's 13% was earned *in the
  sampler* and this rung has none. Predicted in advance and then run anyway, which is the only reason
  it counts.

  So the ladder is measured end to end with nothing interpolated: **Championship 1400, Club 1200 (−191
  over 80 rubbers), Kitchen 1050 (−321 and −357 across two builds, −368 pooled)**. Both offsets are
  rounded *toward zero*, which rates a rung slightly stronger than it plays and so gives slightly less
  credit for beating it.

  Watching one of these run is also what caught a fault in the read-out: the plain binomial error bar
  collapses to **exactly zero** at a clean sweep, so a lopsided run opened "0% ± 0" — no uncertainty
  at all — and the headline, which divides by that bar, would have announced half a billion standard
  errors off its guard against dividing by zero. `winRate` pads with two imagined wins and two
  imagined losses, and the tally and the headline share it so they cannot disagree.

  **The range that is left is below the bottom rung, not between the top ones, and it comes from
  turning the solver off rather than turning it down.** Heuristic card play is a *different kind of
  player* rather than a less certain one, which is why it does not saturate the way a sample count
  does — it gives away about twice as many tricks on defence and loses by tens of points a deal. It is
  also still wrong the way a person is wrong: it plays by rules of thumb, which is how a beginner
  plays, rather than choosing a card it can see is bad.

  **Random draw was considered for the bottom and rejected, on a reason specific to this game.** A bot
  drawing at random does not arrive at the auction playing badly, it arrives *holding garbage*, having
  built its hand out of the cards a sensible player throws away. Every deal would be won by several
  hundred points with no auction worth having. In a game whose first half is 26 discard decisions, the
  random opponent is not an easy opponent but an absent one.

  **`samples: 0` was a landmine until `bot/build.ts` existed, and the shape of it is worth keeping.**
  Zero samples is not a quieter sampler: nothing separates the cards, so the tie-break decides
  everything and the bot plays its lowest legal card every trick of every deal. `bench/rubber.ts` had
  always branched to `createHeuristicBot` at zero and `localSession.ts` had not — so a rung written
  that way would have *measured* as a sane weak opponent and *shipped* as one that never plays a
  picture card by choice, with nothing in the types saying so. One factory now, used by both, and
  `test/botForLevel.test.ts` pins both halves: that a no-sample rung is still choosing, and that the
  bare sampler is not. The second is what stops the first passing for the wrong reason.

  Two things worth knowing before re-measuring. **`nodouble` belongs in every one of these runs**: the
  oracle doubler handicaps whichever seat it is applied to under solver card play, and a control run of
  two identical bidders came back 61.8% because of it. And **the rungs are being compared to each
  other, not to par**, so the rating offset is what a rubber margin says — which is the only bench that
  can price a bidder at all, for the reason the rest of this file keeps repeating.


- **The growing-hand thresholds were tried and left alone, which is not the same as untouched.**
  `rawTricks` counts the opponent's holding against a full thirteen — a finished-hand assumption,
  and on turn one it says a lone card wins nothing, so every card without an honor scores zero and
  the bot cannot tell a card in the suit it is building from one in a suit it is not. That is the
  same shape of mistake `potentialTricks` exists to fix for honors, and it looked like an oversight.

  Scaling the opponent's holding by how full the hand is measured **0.39 tricks a deal worse**
  (`bench/draw.ts`, about two and a half standard errors). Early in the draw the scarce thing is
  honors, not length: twelve turns remain to build a suit and no turn at all can manufacture an
  ace. Crediting early length made the bot keep filler over honors. A test asserting it keeps a
  queen on turn one failed first and was right; overriding it would have shipped the regression.

- **The open discard was built, played, and withdrawn, and the complaint it answered is still open.**
  It existed because the draw phase has no interaction in it: a turn spends two stock cards whichever
  card is taken, so nothing either player does changes what the other is offered, and 26 of a deal's 52
  decisions are two games of solitaire side by side. It went because playing it made the draw *less*
  strategic — a face-up card of known value mostly answers itself, so it crowded out the keep-or-reject
  bet against an unseen pool, which is the decision worth having. `REQUIREMENTS.md` §3.6b is the full
  record, including two things it needed and never got.

  **The complaint survives it and duplicate is the better answer.** The variant tried to make the draw
  *interactive*; duplicate makes it *scored* — thirteen private decisions against a shared stock stop
  being solitaire the moment somebody else's result on the same stock is the yardstick. The interaction
  moves into the comparison rather than into the pile, and the base game pays nothing for it.

  **What its removal bought, beyond the rule.** It was the only thing in the game that widened what a
  seat may be told, so `viewFor`'s projection has no exceptions again and the conditional permission is
  out of `packages/protocol/test/snapshot.test.ts`. And it was going to force the forgetting lever to
  be *built* rather than merely available, since a seat with perfect recall watching the pile ends the
  deal knowing the other hand — that pressure is gone, and duplicate brings it back in a different form
  (a bot replaying a board it has already played remembers the whole deal).

- **`DEFENSE_SHARE` is why the draw stopped passing up aces, and it was found by watching rather than
  by measuring.** Playing the withdrawn three-card draw turned up the bot declining a visible ace, and
  the cause was not that rule — which is why the fix outlived it. `rawHandValue` valued a growing hand
  purely as *declarer in its best strain*, and
  by that measure a low card added to an already-long suit beats an ace — an extra trump is a winner
  **and** one fewer trump left in the other hand, which `trumpTricks` prices at about 1.33 against an
  ace's flat 1.00. Right about a spade contract, silent about the deal somebody else plays, where the
  sixth spade is worth nothing and the ace is still a trick. So a growing hand is now valued as a blend
  of declaring and defending, and an ace scores in both terms where a low trump scores in one.

  **Fitted to the behavior, not to the metric, and the doc comment carries the table.** Over ~3,700
  part-built hands offered an ace, refusals ran 5.25% at weight 0 and 0.97% at 0.3 — and the column
  that decided it is *how many of those refusals had an honor as card 1*, which goes 24% → 100% between
  0.2 and 0.3. At 0.3 no low card ever beats an ace and every remaining refusal is a king or queen
  filling out a holding the hand already has, which was right all along. Above 0.3 nothing improves.

  **In hand quality it is worth nothing: +0.04 ± 0.10 tricks against the same policy at weight 0.**
  Expected, and the reason is now familiar — it flips 1.3% of draw decisions, which are by construction
  the ones already on a knife edge, the same shape as the recall finding. It ships because passing up a
  visible ace looks broken to somebody watching, which is a reason no trick metric can see. Do not
  quote the margin as evidence for it; the fit is the two-column table.

  **Two layout things that were tried and rejected, so they are not tried again.** Shrinking both piles
  to a small stack with the count beside them buys back about 120px of phone height, and the deck's
  count really is derivable from the `TurnTrack` and the opponent's hand row — but the count *printed
  across the card* is what a player actually looks at, and at a third the size there is nowhere to
  print it. The piles stay full size. What did survive from that pass is merging the opponent's seat
  label into the commentary line: their name had been on screen twice in adjacent bands, and the label
  now carries only what a sentence cannot say.

  **Two UI bugs from that work outlived the rule that produced them.** The amber mark on a takeable card
  was a single pale ring, invisible against the one ground it has to work on — the near-white card face
  — so it is two layers now, a translucent-black gap and then the amber, which needs to know nothing
  about the per-theme table color or its sheen. And the commentary line lost the space before its
  emphasized phrase and read "took theunseen card", because the `p` holding it is a **flex container**:
  every child is a flex item and whitespace at an item's edge is trimmed like a block's, so the sentence
  has to be one inline `span` for its own spaces to survive — `{" "}` does not help, since a
  whitespace-only node between two items is discarded outright.

  `bench/draw.ts` grew `vs=N` for this — the same policy at a different weight, because against
  `alwaysKeep` both weights win hugely and the difference between them drowns. Its disagreement counter
  now compares against **the reference actually in play**; hardwired to `alwaysKeep` it reported 70% of
  decisions changed when the real answer was 1.3%, which is the same instrument failure this file keeps
  recording, in the read-out rather than in the experiment. Note `rawHandValue` is used by the draw
  decision and nothing else, so none of this touches the bidder, the card play or the calibration.

- **How much should the bot remember? Closed, and it turned out to be two questions with opposite
  answers.** Discards are not shown, so recall is part of the game and a perfect-memory bot has a real
  edge; the `Bot` interface therefore takes every kind of memory as explicit state handed to it, never
  read from engine state, which is what keeps lossy memory a difficulty lever. *Within* a deal that
  memory is worth nothing at the top of the ladder and about 76 points at the bottom — the ladder
  thread above has why. *Across* deals it exists only in duplicate, where it is worth +157 ± 52 points
  a session. Both are rung business, so "whether the bot forgets" has no single answer: the top rung
  remembers everything including the boards it has played, and every rung below forgets both.
- **The bot bids in points now, and the auction is the last thing it cannot read.** Contracts are
  priced by `bidValue.ts`: play the deal out at each plausible number of tricks, hand it to the
  engine's own `scoreDeal`, fold it in with `applyDealScore`, and read how far the standing moved.
  Nothing there restates a scoring rule, so game bonuses, the 500 and 700, doubled vulnerable
  penalties and honors are all priced without anyone remembering to price them.

  Measured over 1000 rubbers against the old "can I make it" bidder, seats exchanged:
  **+464 points a rubber, 775 rubbers to 225.** Three things stopped being rules and became
  consequences of that one comparison — stretching for game, sacrificing, and not jumping to the
  top of what the hand can make. Doubling too: it was a pair of hand-picked thresholds and is now
  the same contract priced the same way.

  **The measurement is the lesson here.** Every bench played deals at love all, and by those
  numbers this change looked like a wash — 64% of contracts made against the old bidder's 68%. Of
  course it did: part-scores, game stretches, vulnerability and sacrifice are its entire point and
  a love-all bench has none of them. `bench/rubber.ts` plays full rubbers and the same change is
  worth 464 points. **A bidder measured on deals in isolation is being marked on the one part of
  its job it does not do.**

  Two things bit hard enough to be worth naming. Pricing a pass as "they make exactly what they
  bid" sounds neutral and is not — it makes defending look hopeless, so every sacrifice beats
  passing and both bots climb to the seven level; the fix was a defense calibration, fitted the
  same way against par from the defending seat. And that fit has to be taken **against the strain
  the declarer would actually pick**, not across all five: the strain that gets bid is the one they
  are long in, which is disproportionately one this hand is short in, so an unconditional fit is
  optimistic about defending by 1.47 tricks.

  **It reads the auction now, and the surprise was where the information lives.** The obvious
  inference — a suit they bid is a suit they are long in, so this hand is worth less in it — is
  correct, threads neatly into `THEIRS_BID` because the model already keeps an assumption about how
  much of a suit they hold, and is worth **nothing measurable**: +467 against +464, on a standard
  error of 30. It fires too rarely, because the bot is usually bidding its own suit rather than
  theirs.

  What pays is the *level*. Their bid says how many tricks they think they hold, and blending that
  with what this hand can see is worth **+651 a rubber against +467**, weight fitted at 0.75 on a
  plateau from 0.6 to 0.9. Their claim is better evidence than the bot's own thirteen cards — which
  is obvious in hindsight, since it is the only thing in the deal chosen by somebody who could see
  the cards being described.

  And the postscript worth keeping: trusting the bid *completely* is no longer a disaster. At 1.0
  the margin only slides back to where 0.6 sits. Taking the bid as fact was what drove both bots
  into doubled contracts at the five level earlier — but that needed a trick of optimism in the
  estimate and no price on being doubled as well. **Two bad numbers made the spiral; none of them
  did it alone**, which is worth remembering before blaming the next regression on whatever changed
  last.

- **What used to be called psyching is built, measured once under that shape, and now floored.**
  The original version let the bot name a suit it did not hold at all — a real psych, in the
  bridge sense, priced by a single `PSYCH_CREDIT`. Measured, it worked exactly as a lie should: at
  200 (about one in six deals) the other seat, playing against a sampler that reads the auction and
  can therefore be fooled, threw away 0.02 more tricks a deal in both roles. It just cost far more
  than it returned — contracts makeable at par fell from 53% to 49%, an order of magnitude the
  wrong way — because one pass closes the auction and a suit named from nothing is sometimes a suit
  the bot is stuck playing.

  That version shipped switched off and stayed switched off, but a session with it turned on for
  testing surfaced the actual failure mode: the bot opened **2 of a suit** it barely held. Not a
  bigger lie — the credit only ever touched the opening bid — but the honest, undiscounted
  consequence of one: having named a three-card suit for the credit, a normal sacrifice calculation
  later in the same auction can honestly prefer competing in it again over letting the contract go,
  and a person watching sees a computer that named and then re-raised a suit it plainly does not
  have. A credit that cannot tell "claims nothing" from "claims three cards" apart was pricing both
  as the same lie.

  **The mechanic is now a disguise rather than a lie, and it is floored rather than priced flat.**
  `DISGUISE_MIN_LENGTH` in `heuristicBot.ts` means the credit never fires under three cards, at any
  price — a suit that thin is not a real alternative, so there is nothing left to switch on that
  could produce the void-suit case above. What the credit buys instead is not naming this hand's
  objectively best suit every time, so the auction alone cannot be read as an exact map of its
  shape; every suit it can still pick this way is one it could honestly have opened. Three cards is
  kept rare rather than forbidden — `DISGUISE_THIN_FACTOR` scales the credit down hard at exactly
  three, checked against `bench/auction.ts`: 0.25 produced no three-card disguises at all in 400
  deals, 0.5 produced one, which is the "very infrequently" this was asked for rather than "never."
  Four or more cards gets the full credit and is the common case: 91 of 1000 deals in the same
  bench, against zero, ever, below the floor.

  **None of the old cost/benefit numbers describe this version.** They were measured against a
  mechanic that could bid a void; this one structurally cannot, and the floor removes what made
  those psychs the cheapest and most damaging kind. It has not been refitted against par or against
  a rubber since, and stayed off by default for a while on that basis — until a session playing
  against it live found the gap the floor did not close: the credit is flat, so on a hand strong
  enough that its own honest bidding wanted to jump, the credit could still win the comparison and
  talk it down to a one-level opening anyway. Found on a 19-count with a six-card AKT-high suit that
  opened 1♥. `honestlyWeak` in `heuristicBot.ts` closes that: the credit now only applies when the
  hand's own undisguised bidding would already stop at the cheapest level, so it is a real
  alternative for a hand that was bidding minimally regardless and never a lever on one that wants
  to climb. **On by default now** — the computer should be allowed to bid unpredictably; off is
  still there in Settings for anyone who would rather it bid exactly what it holds. What was never
  settled either way carries over unchanged: whether the disguise pays against a *person*, who forms
  a much stronger belief from an auction than a weighted sampler does and holds it far longer, is
  not measurable here — the same category as `DOUBLED_FROM_DOWN`, behavior aimed at a human that
  only a human can judge.

- **The bot remembers what it discarded, and it matters in one place rather than two.** Recall is
  handed to `chooseDraw` and `choosePlay` as explicit state by `botActionFor`, never read out of
  engine state — which is what the `Bot` interface always said it would be, and what keeps a
  forgetful opponent a matter of passing less rather than a rewrite.

  **In the draw it is worth nothing measurable**, and the argument for it was better than the
  result. Its own discards are precisely the cards it judged worse than an unknown card, so leaving
  them in the pool does bias the expected unknown card downward and does make it keep too often.
  Measured: it changes **0.6% of decisions** and moves hand quality by **+0.00 ± 0.10 tricks**.
  Removing a handful of below-average cards from a forty-card pool barely shifts a mean, and only a
  decision already on a knife edge flips. True, and irrelevant.

  **In the sampler it is not a bias at all but an impossibility, and it is worth 13%.** A card this
  seat threw away cannot be in the opponent's hand, and without recall the sampler deals them cards
  it watched itself put face down — by the last tricks roughly half of everything unaccounted for
  is exactly those thirteen. Tricks lost against par fall from 1.07 a deal to 0.93, and most of
  that lands on *defense*, which does more guessing about what declarer holds.

  Worth holding onto: the same recall, threaded into two decisions on the same afternoon, was worth
  nothing in one and 13% in the other. What separated them was not how good the reasoning sounded
  but whether the correction was to an average or to a set of possibilities. **Shifting a mean by a
  little changes almost no decisions; removing impossible cards changes what the solver is
  answering.**

- **Two-suited hands were underbid, traced to two separate bugs in `rawTricks`, both fixed and
  measured.** Found from two real games where the bot opened a 6-4 and a 5-4-2-2 monster at the one
  level instead of jumping toward game. The first diagnostic — bucketing `bench/calibrate.ts`'s bias
  by second-suit length — showed a real trend a strain-only breakdown could not see, but it turned
  out to be a noisy proxy for two different, more specific conditions underneath it.

  The first bug: a side suit's winners were counted the same way a *defender's* are, capped at two
  regardless of honors held. That cap is correct for defense — a defender's third-round winner needs
  the first two rounds gone first, and by then the lead is often elsewhere — but a declaring side
  suit headed by an unbroken AKQ cashes all three, guaranteed, nothing outranks them. Reusing the
  defensive cap silently priced every such side suit as if it were AK. Fixed by crediting the third
  card of a run beyond what the cap already gives (`runOutTricks`'s `extraRun`), gated to declaring
  only and discounted by the same "has the trump suit cleared them" probability that already gated
  the run-out credit, since a side suit's third round *can* still be ruffed under a trump contract
  even though nothing outranks it — only no-trump gets it undiscounted. Checked against a purpose-
  built bucket (does a side suit hold an unbroken run of three or more): bias went from a large
  systematic miss to +0.03 over the population that actually has this shape.

  The second, smaller bug: a void side suit got zero credit, full stop. `trumpTricks` already prices
  every one of this hand's own trump cards regardless of which trick each ends up winning — cashed
  in its own suit or spent ruffing elsewhere is the same one trick to that count, so there was nothing
  to double-charge. What was missing is the *other* side: the opponent's own cards in a suit this
  hand holds none of, which simply win for them uncontested unless something ruffs them away. Fixed
  with a flat credit (`voidRuffTricks`, fitted to `bench/calibrate.ts`'s own `shortest side` bucket),
  scaled down for a short trump suit that runs out too soon to ruff much of anything. Bias on that
  bucket went from -0.47 to -0.12 over 79 hands.

  Together: r² on "declaring, best strain only" moved from 0.498 to 0.511, and the two real hands
  that started this improved 0.68 and 0.79 tricks respectively against measured par. Both fixes are
  declaring-only by design — `bench/calibrate.ts`'s defending buckets never showed either pattern,
  and `rawHandValue`'s draw-phase valuation (a different question, covered by the open thread below)
  is untouched. This is the same part of the model that produced the "no hand can ever prefer
  no-trump" regression once before; both fixes were checked against that test and against the full
  bucketed bias, not just the overall number, on the way in.

- **Three surviving disasters were blamed on `trumpTricks` and the measurement cleared it.** Deals
  31, 33 and 39 in the log: the bot bids 4♦ on `D:AJ987543` and 4♥ on `H:AT96532`, both estimated
  near nine tricks against a par of six and seven in the deal as played. The diagnosis written here
  was that `trumpTricks` over-values a long suit with thin honors — eight diamonds to the AJ is not
  eight tricks when the opponent holds KQ10 — and the prescription was to bucket
  `bench/calibrate.ts` on trump length against trump top-run before changing anything. **Done, and
  it says no.** Over 1,200 declaring observations in the strain the bidder actually picks:

  | trumps under the run | 0 | 1 | 2 | 3 | 4 | 5 | 6+ |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | bias | +0.12 | −0.09 | −0.16 | +0.01 | −0.06 | −0.02 | +0.17 |

  Dead flat, and holding the length at six or more and varying only the top gives no trend either
  (+0.08 / +0.20 / −0.13 / +0.36). `bench/strain.ts` says the same thing about the two hands
  themselves, which is the sharper test: over 300 shared opponent hands the diamond hand measures
  **8.81** in diamonds against an estimate of 9.17, and the heart hand **7.66** against 8.27. Both
  within half a trick, and that is before refitting.

  **So those deals were the lie of the cards, not a systematic bias.** Par in the deal as played was
  six; par averaged over 300 plausible opponents is 8.81. Those are not in conflict, and reading the
  first as evidence about the model was the mistake — the same one as reading a win rate off five
  rubbers. **Three deals is a hypothesis, not a measurement**, and this file had written the
  hypothesis down as a cause.

- **What the same buckets did find is keyed on side-suit length, and the obvious fix made things
  worse.** Over 1,200 declaring observations, bias by how many side-suit cards sit past the third:

  | side cards past the third | 0 | 1 | 2 |
  | --- | --- | --- | --- |
  | bias | **+0.26** | **−0.26** | **−0.54** |

  Monotone, about 0.8 tricks across the range, on exactly the population the bidder faces. It is one
  effect rather than two: `trumpsDrawn` showed a matching +0.28 in its top band, and holding side
  length fixed while varying the discount flattens it — the same hands seen twice, which is what the
  second-suit-length proxy already turned out to be.

  The term accused is `runOutTricks`, which prices the cards below the honour run as
  `RUNOUT × beneath × exhaustedBy(missing, run)` — one probability applied to every card. That is
  arithmetically wrong: if they hold `h` of the missing cards, this hand's `i`th card outlasts theirs
  whenever `h < i`, so the fourth card of a suit asks about three and the fifth about four, where the
  code asks about the run for all of them. **Summing the correct question per card was built,
  measured and reverted.**

  | | before | per-card |
  | --- | --- | --- |
  | side past the third, 0 / 1 / 2 | +0.26 / −0.26 / −0.54 | +0.33 / −0.06 / −0.49 |
  | no-trump chosen | 14 of 800 | **147 of 1,200** |
  | no-trump bias | +0.55 | **+1.08** |
  | strain choice against par | 0.14 tricks a hand | **0.22** |

  **It barely moved the bias it was aimed at and broke the strain choice**, because a side suit under
  a trump contract is multiplied by `trumpsDrawn`, which is under 0.25 on half of all hands — so
  almost none of the extra credit reached the trump contracts the bias lives in, and all of it
  reached no-trump, where the discount is 1 and there are four suits to collect it in. This file
  already records that `RUNOUT` at 1.0 over-values no-trump by 1.3 tricks, and summing per card is
  worth about as much as raising `RUNOUT` to 0.9, so the outcome was predictable from a number
  already written down. **A constant fitted under a pessimistic form cannot have the form corrected
  underneath it without being refitted.**

  Two things are left. The bias is real and unexplained: it is roughly uniform in trump quality, so
  it is not "the side suit cashes once trumps are drawn" — the likelier mechanism is *establishing* a
  second suit by ruffing out their high cards in it, which no term prices and which `voidRuffTricks`
  only touches for an actual void. And the honest reading of the failed attempt is that the per-card
  form is more nearly correct and would need `RUNOUT` refitted with it; that is a fit of a knob these
  notes call touchy, so it wants doing deliberately rather than as a side effect. Measure the ruffing
  condition first, keyed on trump length against second-suit length together.

- **No-trump is chosen on 13 hands in 800 where par ranks it joint-best on 169.** The race term is
  not costing tricks — the strain choice's shortfall against par *improved*, 0.15 to 0.12 — but it
  may be costing points, and the trick metric structurally cannot see that: 3NT is worth game where
  4♣ at the same nine tricks is not. `bidValue.ts` prices in points and should catch it, but the
  estimate it is handed is now about 0.6 tricks lower for no-trump, so the comparison starts behind.
  Worth a bench that scores strain choice in points rather than in tricks before touching
  `RACE_FREE`.

  **One data point on that now, from the failed per-card change above, and it argues the other way.**
  That change raised no-trump selection from 14 hands in 800 to 147 in 1,200 — from 1.8% to 12%
  against par's 21% — which is the direction this thread wants, and the strain choice's cost against
  par got *worse*, 0.14 to 0.22 tricks a hand. So the shortfall is not simply timidity waiting to be
  corrected: at least some of the hands no-trump is not being chosen on are hands it should not be
  chosen on. The points bench is still the right instrument; it now has a tricks-side result to beat
  rather than only a suspicion.
