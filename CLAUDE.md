# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## What this is

Honeymoon Bridge — a two-player contract bridge variant, played in a phone browser.
Personal project, built to play with family. Two versions: a single-player game against a
computer opponent, and a live two-device game over a network.

**`REQUIREMENTS.md` is the source of truth for the rules and the product decisions.** Read it
before changing engine behavior. It records not just what was decided but why, and several
decisions are deliberate and counter-intuitive (see "Rules that surprise people" below). If a
change contradicts it, either the change is wrong or the document needs updating first — do not
let the code and the document drift.

## Commands

```bash
npm install              # workspace install from the repo root

npm test                 # all workspaces
npm run typecheck        # tsc --noEmit, all workspaces
npm run build            # all workspaces (nothing to build yet)

# Engine only
npm test    --workspace @hb/engine
npm run test:watch --workspace @hb/engine

# Web app
npm run dev     --workspace @hb/web   # localhost only
npm run dev:lan --workspace @hb/web   # also on the LAN, for testing on the phone
npm run build   --workspace @hb/web
npm run deploy  --workspace @hb/web   # Cloudflare Pages; live at honeymoon-bridge.ericonice.com

# A single test file or test. Run these from the workspace directory, not the repo root:
# `vitest --workspace` takes a *config file* path, so `--workspace @hb/engine` resolves to the
# package's `main` and fails with "must export a default array of project paths".
cd packages/engine && npx vitest run test/scoring.test.ts
cd apps/web      && npx vitest run -t "the ring counts down this seat's own target"

# Measuring the bot. Not tests — slow, and they print numbers rather than pass.
# All from the repo root. Everything after `--` is passed to the bench.
npm run bench:rubber    --workspace @hb/web -- 500      # two bidders over full rubbers
npm run bench:par       --workspace @hb/web -- 300 sampling   # tricks lost against perfect play
npm run bench:head      --workspace @hb/web -- 120 25   # two card-play policies, in points
npm run bench:calibrate --workspace @hb/web -- 400      # refit the estimates against par
npm run bench:auction   --workspace @hb/web -- 12       # why the bidder bid that
npm run bench:bidcost   --workspace @hb/web -- 25       # what bidding by search would cost
npm run bench:strain    --workspace @hb/web -- "S:AK4 H:AK4 D:A43 C:AK32"
npm run bench:draw      --workspace @hb/web -- 300      # draw policies against each other
npm run bench:equity    --workspace @hb/web -- 1500      # what a standing is worth, as a win chance
npx vite-node bench/honors.ts -- 300 0                  # whether honors decide anything
npx vite-node bench/field.ts -- 12 8                    # how much the bot varies on one stock
npx vite-node bench/field.ts -- generate 200 8          # write a field corpus — §1.8a, hours
# What remembering a board is worth. Ten minutes; needs a sample count to do anything.
npm run bench:rubber --workspace @hb/web -- 60 8 format=duplicate control nodouble memory

# Deals a person actually played, from the hand log. Not generated — pass the file.
npx vite-node bench/hands.ts hands.json         # from apps/web; add v=2 for one version
```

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

npm workspaces, not pnpm — pnpm is not installed on this machine. Node 24, npm 11.

## Layout

```
packages/engine/     @hb/engine — headless rules engine. No UI, no I/O, no network.
packages/protocol/   @hb/protocol — what crosses the wire, and the tests that it is only that.
apps/web/            @hb/web — Vite + React PWA.
apps/web/src/bot/    the computer opponent, and the double-dummy solver it plays with.
apps/web/bench/      how the bot is measured. Not tests: slow, and they print numbers.
apps/server/         @hb/server — Cloudflare Worker + one Durable Object per table.
```

`bench/` is not shipped and not run by `npm test`. It exists because almost every claim about the
bot in this file was wrong the first time it was measured, and several were wrong in the direction
that felt most obviously right.

**Before measuring what a setting is worth, measure that it does anything.** Two psych settings once
came back six points apart with *identical* win-loss counts, which read as a clean null and was
nothing of the kind: the credit being tested produced two psychs in four hundred deals, so both
runs were the same bot playing itself. Two hundred rubbers of the slowest bench in here, spent
comparing nothing against nothing. `bench/auction.ts` reports how often the behavior actually
fires; a knob whose effect on behavior has never been observed is not yet a knob.

The engine is consumed as TypeScript source (`main` points at `src/index.ts`), not as a build
artifact. Vite and Wrangler both bundle it directly, so there is no build step to keep in sync.

## Architecture

**One engine, two hosts.** The rules exist exactly once and run in two places: in the browser for
the robot game, and on the server as the authority for network play. This is the reason the stack
is TypeScript end to end. Never reimplement a rule in the UI or in the server — if the UI needs to
know something about legality, the engine should expose it.

**The engine is a pure reducer.** `startDeal` → `applyAction(state, player, action)` → new state.
No mutation, no clocks, no randomness outside a seeded `Rng`. This is what makes the server able
to reconstruct a table after a restart and makes every rule testable headlessly.

**A deal is not the whole game — `table.ts` covers the sitting.** `TableState` holds the deal on
the table, the rubber behind it and the deals already scored into it; `summarize` derives the
standing, the scorepad and vulnerability. It lives in the engine because *two* hosts need it: the
browser runs it for the game against the computer and the server runs it for a game between two
people. A rubber that advanced differently in the two would be the same class of bug as a rule
that did. Note `rubberBefore` — the rubber as it stood when the current deal *began*, since
vulnerability is fixed for a deal and deriving the current score means it cannot be applied twice.

**Randomness is always seeded.** The engine never calls `Math.random` — `createRng(seed)` is the
only source. `randomSeed()` exists for callers to own that boundary. Once networking lands, deal
seeds must be generated server-side and never sent to a client: a leaked seed reconstructs the
entire stock order.

### Hidden information — the part most likely to be broken by accident

`DealState` is the *privileged* view. It contains both hands, the undrawn stock and every discard.
**It must never be serialized to a client.** `viewFor(state, player)` in `view.ts` produces the
only shape allowed to cross the wire, and the only shape a bot may be given.

`PlayerView` deliberately omits three things:

1. The opponent's hand and the undrawn stock — otherwise the game is cheatable from devtools.
2. The opponent's discards — face down and permanently gone.
3. **The player's own discards** — because the app does not show them back. A player has seen 13
   cards they threw away, and remembering them is intentionally part of the game. This is enforced
   by the data that crosses the wire, not by the UI declining to render something it was sent.

When adding a field to `PlayerView`, ask what it leaks. There are tests asserting these omissions;
if one starts failing, the fix is almost certainly the code, not the test.

In the web app, `useLocalSession` is the only thing that holds a `TableState`. Every component
takes a `GameSession`, and every bot a `PlayerView`, so the UI is already written against the shape
the server will send. Keep it that way — a component reaching for `DealState` would work fine in
the robot game and be a hole in the networked one.

`GameSession` (`game/session.ts`) is deliberately silent about *where* the game runs, so the
networked mode is a second implementation rather than a second UI. Strip its three methods and
what remains is exactly `SessionSnapshot` — which is what makes §2.2's "explicit, tested boundary"
one shape to test rather than a whole UI to audit.

**`snapshotFor` is that boundary, and `packages/protocol/test/snapshot.test.ts` is what enforces
it.** The test walks the serialized snapshot for anything card-shaped and checks it against what
the seat may not see: the opponent's hand, the undrawn stock, their card 1, their discards, and
every one of this seat's own discards bar the card its own last turn threw — and that one only
while that turn is the one that just resolved, since `lastDraw` names it so §1.3's reveal can show
the card being thrown away as it goes. The moment the opponent draws, it is forbidden too. It is
deliberately blind to the snapshot's shape, so a field added later is walked without anyone
remembering to update it. There is also an anti-vacuity test asserting the seat *does* get its own
hand — a leak test that passes by sending nothing is worse than none.

Per-seat derivations live beside `viewFor` in `view.ts` — `drawRevealFor`, `ownDrawPairFor` — for
the same reason: they answer "what may this seat be told", and the server has to get them right
per seat or it hands over a card nobody should see.

`legalActions(state, player)` needs the privileged state; `legalActionsForView(view)` answers the
same question for anyone who only has a view. Both call the same rules. Use the second in the UI
and in bots.

## Rules that surprise people

Read `REQUIREMENTS.md` §1 for the full statement. The ones that trip up an assumption borrowed
from ordinary bridge:

- **The draw phase is two-step by design.** `DealState.pending` holds card 1, visible only to the
  player on turn; their decision then consumes card 2. Rejecting card 1 takes card 2 *sight-unseen*.
  The engine structurally cannot reveal card 2 before the decision — do not "simplify" this into a
  single draw-two-pick-one action, which is a different and lesser game.
- **Sight-unseen means before the decision, not ever.** A player looks at *both* cards on every
  turn, so on a keep they must be shown card 2 as it is thrown away — see `REQUIREMENTS.md` §1.3.
  Each player has therefore seen 26 cards by the end of the phase, and those 13 discards are half
  of what makes recall a skill. A UI that quietly skips card 2 deletes that half; this was wrong
  in the first build of the draw screen, so check it if you touch the animation.
- **A turn always spends two cards and yields one.** 26 turns, 13 cards each, deck exactly
  exhausted, 26 cards never in play. Invariant tests cover this; treat them as load-bearing.
- **One pass closes the auction.** The three-pass rule is a four-player artifact. Two opening
  passes pass the deal out. Declarer is simply whoever made the final bid.
- **No dummy, no partner.** Both hands stay concealed. There are therefore no bidding conventions
  and no carding signals — the auction is pure competitive negotiation. Do not add Stayman.
- **Every deal is played to all 13 tricks.** No claim, no concede, no undo.
- **Honors are in**, awarded automatically to whichever player holds them, defender included.
- **There are no house rules and no variants — §1 is the whole game.** There was one, the open
  discard, and it is withdrawn: `REQUIREMENTS.md` §3.6b keeps the record of what it was, why it was
  built and why it went. `DealRules` and `DealState.rules` are gone with it, so a deal is described by
  its seed and its starter and nothing else. Deals in the hand log may still carry
  `rules: { openDiscard: true }`, which means what it says — that deal really was played that way, and
  `bench/hands.ts` keeps them separable rather than pooling them with the game as specified.
- **Rubber scoring, and duplicate as a second format.** A rubber earns vulnerability by winning a
  game; a duplicate session prescribes it by board and pays for a game on the spot. Not Chicago.
  `MatchFormat` is the wide vocabulary and `RubberFormat` is the narrow one the rubber machinery
  keeps, so nothing has to invent a meaning for a rubber that is a duplicate.
- **Duplicate is two formats: Replay and Doop.** Replay plays a board twice and settles the
  difference in points or IMPs; Doop plays it once and ranks you among the results already recorded
  on it, in matchpoints. Same board, same prescribed vulnerability, same deal settled where it is
  played — only the source of the comparison differs. §1.8 and §1.8a.

## Conventions

### TypeScript

- `strict`, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Indexing an array
  yields `T | undefined` — handle it or use `!` where an invariant genuinely guarantees presence.
- `verbatimModuleSyntax` is on: use `import type` for type-only imports.
- ESM with explicit `.js` extensions on relative imports, even from `.ts` files.
- Prefer `readonly` on interface members and `readonly T[]` for collections that are not mutated.
- Per-player data is a fixed two-element tuple `Pair<T>`, indexed by `PlayerId` (`0 | 1`).

### Style

- Always use braces, even for single-line bodies.
- Alphabetical members on interfaces, type literals and object literals. Renaming a property may
  require moving it.
- Avoid an `Is` prefix on booleans — `made`, not `isMade`.
- Numeric suffixes over letter suffixes — `client1`/`client2`, never `clientA`/`clientB`.
- Prefer an options object over three or more positional parameters.
- Extract logic into named functions; a top-level function should orchestrate, not mix branching,
  data building and execution.
- Comments explain *why*, in plain language. No ticket references or "Decision 3"-style pointers.

### Tests

- Vitest, in `test/`, named `*.test.ts`.
- Test names read as sentences describing behavior: `"rejecting card 1 takes card 2 sight-unseen"`.
- No section-header banner comments. `describe` blocks are the structure.
- Prefer seeded deals and deterministic assertions over anything probabilistic. When a test needs a
  specific hand, construct it directly rather than searching seeds for one.
- **`suitInk.test.ts` is the second blind walker in the repo, and it is blind for the same reason
  `packages/protocol/test/snapshot.test.ts` is.** §1.5 keeps two reds, one per ground, and both are
  red — so a swap is invisible to a person and catchable only by walking the rendered text of a whole
  deal, working out what ground each glyph stands on, and checking the red against it. No component
  is asked anything, so a new screen that names a card is covered without anyone updating this.

  **It passed vacuously twice, and catching that is the reason it counts what it found.** Once
  because it did not know a new wash class was a light ground; once because the auction it drives bid
  clubs, so it never put a red suit on the region under test at all. Both fixes are in it: the walk
  deliberately bids a red strain, and the paper check names classes rather than opacities so the one
  number that tunes them can move without breaking the test. A walker is only as good as what you
  march past it.

  It is also the smaller half of what it once asserted. The rule it was written for — every suit on
  paper, everywhere — is gone; §1.5 has the four mechanisms tried, and why a white spade in prose was
  right all along.

- **The board itself is testable now, and `apps/web/test/support/board.ts` is how.** jsdom plus
  Testing Library, `renderBoard` for a `GameBoard` fed a `GameSession` built exactly as
  `networkSession.ts` builds one, over a `TableState` the test advances as the Durable Object would.
  Files that use it carry `// @vitest-environment jsdom` and use `createElement` rather than JSX,
  since `vitest.config.ts` collects only `*.test.ts` and has no React plugin.

  It exists because "the last card cannot be played" was a report that no headless test could either
  confirm or deny — the rules said the card was legal and the question was whether the screen would
  take it. What it covers now: every card of several consecutive deals, from either seat, by real
  pointer gestures as well as by click, with tap-to-select on and off, and with the seat opposite
  moving before any animation has finished. Use it for anything phrased as "the UI will not let me",
  and reach for the real `wrangler dev` above for anything phrased as "nothing happens".

  Two things it deliberately does *not* model, so do not read a pass as covering them: React
  `StrictMode`, which the real app runs under and which diverges enough in this harness to be
  misleading, and the local session's bot, whose solver makes a whole rubber too slow to drive.

## Working agreements

- Discuss design decisions conversationally, one at a time, in prose — not as multiple-choice.

## Status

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

**Done, unwired.** `packages/protocol` and `apps/server`. A Worker mints invite codes and routes
a socket to one Durable Object per table; the object owns the `TableState`, deals the seeds,
validates every action through the engine and sends each seat a `snapshotFor` projection. Sockets
go through the Hibernation API, state is persisted so a rubber survives a deploy, and a token
reclaims a seat after a drop.

**Nothing after `applyTableAction` in `Table#act` may cost the move, and one thing did.** The
achievements write was the only database work in a whole deal, it sat on the one action that
completes one, and it was not wrapped — so a database that was slow, unreachable or a migration
behind would take out exactly the last card of every deal, with the client shown nothing at all,
because the state it was waiting for was never saved and never broadcast. `#recordIfWon` had said
why this is wrong since it was written ("a rubber is a real thing that happened whether or not the
database was reachable"); the rule just had not been applied to the neighbour added later. A failed
run leaves `dealAchievementsApplied` false so a resent action retries — the flag is there to stop
double-counting, not to record an attempt.

Verified against a real `wrangler dev` — two seats, 26 draw turns, an out-of-turn action refused
by the server, and a reconnect resuming mid-auction with the hand intact. `npm run dev --workspace
@hb/server`, then drive it over a WebSocket.

**Done.** `useNetworkSession` — the second implementation of `GameSession`, so the same `GameBoard`
serves a reducer in the tab and a Durable Object on Cloudflare. Invite links, a matchmaking queue
(one Durable Object holding no state; the socket *is* the place in the queue), the "waiting for X"
countdown, and reconnection on backoff, on `online`, and on the tab becoming visible.

**The trick hold had no effect at a table, and the reason is worth generalising: a beat enforced by
holding the opponent cannot survive the opponent moving to another device.** Against the computer,
`localSession` sets `trickAwaitingDismissal` the instant a trick resolves and the bot's scheduling
effect refuses to run while it is set — so nothing can land on a trick nobody has seen. `networkSession`
hardcoded that flag false and `dismissTrick` to a no-op, arguing that holding this side of a resolved
trick "would be a screen with no effect on the game underneath it". True of the *other* seat's move,
and beside the point: what it also stopped doing was pacing this screen. Reported as their card
landing and the next trick starting with no delay, which is exactly what it was — `tableTrick` prefers
`view.currentTrick` the moment it is non-empty, so the resolved trick was not rushed but **replaced,
with no sweep and no sight of who took it.**

**The fix has to be on the receiver, because a card that has arrived cannot be unseen.** Gating the
sender was the other candidate and does not work: a player who taps straight through their own hold
still sends straight away. So `useTrickGate` sits *above* `GameSession` and decides which snapshot a
session is built from at all — a play that would open a new trick over a resolved one waits, and
everything else (a card that *completes* a trick, a deal ending, a reconnect, a null snapshot before
both seats are filled) lands at once.

**It costs nothing when the other player is not rushing, which is the whole design.** The hold runs
until `dismiss`, which `PlayPhase` calls when its own sweep finishes and a tap calls early — so it is
measured from when the trick landed *here*, not from when the next card arrived. An opponent who lets
their own hold run has already spent it and nothing waits. Only a lead that beats this screen's
choreography waits, and only for the remainder. `trickStageTime` is a *failsafe* ceiling rather than
the mechanism: a held snapshot must never be strandable, and if `PlayPhase` has gone before its sweep
fires there is nothing left to call `dismiss` and the game would simply stop.

**This seat's own card is never held**, which is a rule rather than an optimisation — it flies from
the hand that was just tapped, and a tap that does nothing for two seconds reads as a dead screen.

Two things worth knowing. `test/support/board.ts` deliberately does **not** wire the gate in, and its
doc comment now says so: the gate is above `GameSession`, and pulling it in would make every "the
opponent never waits" walk in `networkPlay.test.ts` wait for something those tests are not about.
`test/trickGate.test.ts` covers it instead, fed real `snapshotFor` output from a driven `TableState`
rather than constructed objects — a hand-built snapshot would agree with the predicate by construction
and say nothing about whether the predicate describes anything the server sends. Checked by reverting:
three of its six fail with the hold removed, and it counts what it held so a walk that never triggered
the case fails rather than passes. And `receive` is asserted **stable across renders**, because
`useNetworkSession` lists it among the connect effect's dependencies and an identity that changed per
render would tear the socket down and rebuild it on every incoming message.

**One neighbour of this is still open**: the opponent's *opening lead* of a deal can arrive while
`useShownPhase` is still holding the closed auction, so their card is already on the table when you
tap through rather than flying in. Same class, different held screen — the gate cannot see the shown
phase, which lives inside `GameBoard`.

**Done, and it reversed a rule.** Playing a person requires an account (§3.7). The gate is on
*sitting down*, not on staying seated: a reconnect whose device token matches a seat resumes it
whatever the session says, so a rotated secret or a deploy cannot take a rubber off somebody
mid-game. The seat's name comes from the account and no longer travels in `join` at all — the
server reads it off the session it just verified, which deleted the several scattered decisions
about what to call a nameless player. Where somebody was going survives the sign-in round trip in
two places at once, stashed locally *and* encoded in the mailed link, because the browser that
opens the mail is often not the one that asked.

Two things this made load-bearing that were not before. Mail is now on the critical path, so a
per-IP limit guards the send quota and the per-address limit is loose enough to absorb an impatient
person. And two-player testing would otherwise cost an email per window per run, so `npm run dev
--workspace @hb/server` passes `DEV_SIGNIN`, which is the one dev control that is compiled out of
the client *and* refused by any server the dev script did not start — §3.6 explains why this one
cannot ship when the others can.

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

**Found on a real device, and fixed.** A sign-in link cannot reach an installed PWA on iOS. The
home-screen app has its own storage, Mail opens links in Safari, and a link works once — so tapping
it signs Safari in, leaves the app untouched, and burns the credential. Sign-in is therefore a
**typed code** now, with the link demoted to a convenience and omitted entirely when the request
comes from a standalone app. The code is six characters of the invite alphabet, looked up by
address *and* code, with five attempts before the outstanding codes for that address are burned.

The general lesson is worth more than the bug: anything that leaves the app and comes back cannot
be assumed to come back to the same app, and desktop Chrome will insist that it does.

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

**A rubber somebody played must not depend on the network at the moment it ended, and for a long
time it did.** A robot rubber went missing, and the cause was structural rather than a bug on the
winner path: four reporters — `reportRobotRubber`, both achievement reports and `reportHandLog` —
were each a single fire-and-forget `fetch` inside `try {} catch {}`. Two ways to lose a game:

- **A dropped connection lost it silently and permanently.** No retry, nothing on disk, and no
  `keepalive`, so a request still in flight when the page went away was simply cancelled. The end of
  a rubber is exactly when somebody puts the phone down.
- **A refused body lost it just as silently.** None of the four looked at `response.ok`, so a 400
  and a 201 were indistinguishable. A record could vanish with the network working perfectly.

`game/outbox.ts` replaces all four. The report is written to `localStorage` *before* the request, so
the worst case is late rather than never; it is removed only on a 2xx; and it drains on launch, on
`online`, and on the tab becoming visible again — the last being the one that fires after a phone
suspended the app mid-send. Two rules worth keeping: **a 4xx other than 401/408/429 is permanent**,
because a body the server has read and refused will be refused identically forever, and **`drain`
re-reads the queue each step rather than iterating a snapshot** — a rubber's own result and its
achievements are enqueued a moment apart, so the second used to be invisible to the pass the first
had already started.

**The diagnosis surface is the outbox itself**, which is why the answer to "can we add logging" was
not logging. Settings shows unsent reports in the footer beside the build stamp rather than behind the
playtester flag — the person who needs to read it out is whoever the game went missing for. **An empty
outbox alongside a missing record is a different search**, on the server side, and `wrangler d1
execute --remote` answers that one directly.

**The record read waits for the outbox, and without that it showed yesterday's record.** A rubber's
result is enqueued the moment the match ends and `enqueue` starts a pass immediately, so `useRecords`
asking the server straight afterwards is a race the read usually wins: the report is still in flight,
the answer is the record from before the match, and nothing refetches — which is why it only looked
right after a reload. `reload` now waits on `flush()` before fetching, and so does `useRecentMatches`,
where a game somebody has just played is most obviously missing. `flush` joins a pass already running
rather than starting a second, so the wait is the report's own round trip and nothing at all when the
queue is empty.

**The first fix was worse than the bug and had to be reversed.** Making the read *wait* on `flush()`
did stop the staleness, and it also made the screen depend on a network round trip that has no
timeout: `send` awaits `fetch` with nothing bounding it, so one slow or hanging report held the record
and achievements screens — sometimes for a while, sometimes forever. Reported from real use as "takes
quite a while to display, or never does". **A screen that never appears is a worse failure than a
screen showing yesterday's number.** So the read never depends on the send now: it fetches
immediately, and fetches *again* after the pass, and only when `outboxState()` says something was
waiting — which is the case that needed it, after a match rather than every time the screen opens.

**And a hanging request wedges the outbox for the life of the page.** `flush()` joins the pass already
running rather than starting a second, which is deliberate and right — but a request that never
settles means `running` never clears, so every later flush joins a promise that will never resolve and
nothing is sent again. It showed up as one test leaking into the next and it is a real property, not
test housekeeping. Not fixed: the obvious guard is an `AbortController` timeout, and aborting a request
the server actually received would leave the item queued for a retry that duplicates it, since the
bodies carry no idempotency key. Worth doing deliberately rather than as a side effect.

**The test was vacuous first, and that is the third time in this file.** It asserted the order the two
requests were *issued* in — report-then-read either way, because the send starts synchronously before
the screen asks for anything — so it passed against the bug. It now pins both halves of the contract,
read-at-once and read-again, each checked by reverting the corresponding half.

The first version of that row printed a status only for *refused* reports and told everything else it
would be "filed the next time the app has a connection", which is a guess dressed as an explanation:
a report failing every attempt for some other reason read identically to one waiting out a tunnel.
Every pending report now prints its own line — kind, how long it has been queued, how many tries, and
what happened last. **A CORS failure, a blocked request and a real outage all surface as `offline`
from `fetch`**, so the try count is what separates "just now" from "forty attempts over two days".

**`enqueue` must not be able to throw.** By the time it runs the caller has already marked the rubber
reported, so a throw loses the record with nothing queued *and* nothing shown — the one failure worse
than the bug this file exists to fix. `crypto.randomUUID` needs a secure context and a new enough
browser, so the id falls back to a counter; only uniqueness within one device's queue matters.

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

**Duplicate is a second format, and a board is a seed rather than a hand.** `packages/engine/src/duplicate.ts`
is the whole of the rules: N boards, each played twice with the starter reversed, scored on the
difference between its two runs. Ordinary duplicate fixes the cards and has different people play
them; this game has no cards to fix, so what gets duplicated is the **stock**.

**Two properties of the reducer make that exact, and both are asserted rather than assumed.** A turn
spends exactly two stock cards and turns alternate unconditionally, so each seat's thirteen offers
are a function of the seed alone and cannot be perturbed by anything either player does — checked by
driving one seed under two opposite policies. And `startDeal` hands the starter the first pair, so
flipping the starter swaps the two streams exactly, which is the seat swap and needs no engine change
at all.

**The test to keep is the control run: two identical players score a dead heat on every board.**
Driven by one policy from both seats, a replay is its own first run with the seats relabelled, so
every margin must be exactly zero. It is the duplicate counterpart of `bench/rubber.ts`'s own control
— one bidder against a copy of itself must be 50% — which is what caught the oracle doubler
handicapping whichever seat it was applied to. A format claiming to cancel the deal has to cancel it
exactly when nothing else separates the players. It is asserted twice, in the engine and again in
`test/match.test.ts`, because the second is the path the app takes and a host that dealt a board
wrong would still pass the first.

**The memory advantage on a replayed board is not closeable, and every dial attacks retrieval rather
than knowledge.** Every deal is played to all thirteen tricks, so both hands are public by the end —
`finishedHandsFor` says so in as many words. So the second half of a session is inherently
memory-advantaged, and the dials only decide how *usable* that is: the board count sets the average
gap, `minGapFor` sets the worst one, and the replay order is a **random permutation** so that
withholding a board's identity means something — under a fixed order the identity is implicit in the
count. Deferring the hands reveal was designed and rejected: it withholds nothing, it is the only
feedback on 26 draw decisions, and it is what makes a replay "I know this one" rather than a blind
repeat. **If memory dominates in play, the length is what to move**, which is why it is a control.

**The length is chosen in deals and the floor scales with it.** A session's length is a *deal* count
because that is the question a player answers — how long is this game — while the engine's unit is the
board, and `boardsForDeals` is the one place the two meet. Every count is even, and that is a rule
rather than a tidy choice: a board is worth the difference between its two runs, so an odd count would
leave one board played once, which is a score with nothing to compare against.

Making it configurable forced one change that is worth more than the control. `MIN_REPLAY_GAP` was a
flat 3, and **a flat floor does not compose with a variable count**: at three boards a floor of three
admits only the identity permutation, so the schedule stops being random at all, and at twelve boards
the same floor lets a board back after three deals when the average is twelve. So it is
`minGapFor(boards)` — a fraction of the average rather than a number of deals. It exists at all because
how many deals it takes to forget a board is the one thing no bench can settle, and the draw's pacing
spent months as a setting for exactly the same reason before it was answered.

**The computer plays duplicate, and it now remembers a board it has played.** `botActionFor` hands the
bot `state.discards[seat]` — *this deal's* discards — and `DealState` is per-deal, so there was nowhere
for a previous board to live and the first version of this section recorded that as a happy accident:
no cross-deal memory, nothing to switch off, and a session's memory advantage entirely the person's.
That was a description of a missing feature rather than a design, and `boardRecall.ts` is the feature.

**What it remembers is the thirteen pairs it was offered, and the reason that is enough is the seat
swap.** A replay hands each seat the *other* stream, so the pairs a seat faced on the first run are
precisely what its opponent faces on the second. `sampleOpponentHand` then takes one card from each of
thirteen pairs instead of any thirteen of twenty-six — **about ten million hands down to 8,192**, and
every one of them a hand they could actually be holding. The mirror is the pleasant half: its memory
says **nothing about its own draw**, because its own stream is the one it has never seen, so knowing
the board structurally cannot let it see card 2 before deciding. That is why `chooseDraw` takes no
memory while `chooseCall` and `choosePlay` do.

**It is not told which board it is on, and that was the decision worth taking slowly.** The host
knows — the whole design is built on a board being a seed — and passing it over is one field. But
being told is not remembering, it is being handed the answer, and working out where you are from the
cards is most of what a person does on a replay. So the memory arrives unlabelled and
`offersFacingOpponent` matches it: every card offered to this seat this deal must belong to the
*other* twenty-six of exactly one remembered board. **Ambiguity reads as not knowing** rather than as
a guess between two, because a wrong pairing makes every sampled hand confidently impossible, which is
worse than sampling without one. The pleasant consequence is that lossy recall then costs the bot
twice — in what it remembers *and* in whether it can tell where it is, which is how a person fails.

**Worth +157 ± 52 points a session, three standard errors**, over 120 sessions of one bidder against an
exact copy of itself with memory the only difference. On sessions won it is 57.7% ± 4.6, only 1.7
standard errors — the same result through a less sensitive statistic, since the winner is the sign of
the margin and throws away its size. **The lever's own census is what made the number believable and
the first run of it was worthless**: it reported *0 of 480 deals recognised*, which reads exactly like
a capability that does not work. The bug was in the observable, not the bot — it asked at the deal's
first action, which is during the draw, when the seat has been offered almost nothing to identify a
board by. Asked at the first call instead it is **50% of deals: every replay, every time.** A census
taken at the wrong moment is the same instrument failure this file keeps recording, moved into the
read-out.

**A rubber already stored at a table broke on the deploy that added this, and the repair is on
read.** `TableState` gained four fields, and a Durable Object holds a table across deploys — so a
sitting already under way came back without them, and `nextDeal` indexes `replay` by `dealt.length`,
which throws on `undefined`. Every action of that rubber failed. `restoreTable` fills them in where
the object hands the state back, the same way `matchFrom` already wrapped a bare `TableState` and
`withImpliedTiers` repairs a stored achievement: the old shape stays in storage and the answer comes
out right anyway. `dealt` comes back **empty**, which is the honest answer — nothing recorded what
those deals were dealt from and nothing can now — so `canReturn` also requires a non-empty `dealt`,
and such a rubber simply never offers to be played back. The test deletes the fields rather than
constructing a complete table, because a test that built one would have passed against the bug.

**The general shape, and it is the second time: adding a field to something a Durable Object persists
is a migration whether or not anybody writes one.** The engine's types describe what a *new* table
has; storage holds what an old one had.

**A return match ends by showing what the pair came to.** Its own final score answers half a question
— the boards have been played twice and the interesting number is how the halves add up — so the
finishing screen carries `First match` and `Both together` beside `Final score`. Read **unreversed**,
unlike every other figure this feature draws: per deal the unit is the cards, so a seat is compared
against whoever held them, but across a whole match each player has had both sides of every board, so
the totals compare the players.

`previousPoints` is carried as a **total** rather than re-derived from the scorepad that travels with
it, and the test says why: a rubber's totals are not the sum of its deals, since `matchBonusFor` pays
500 or 700 for winning it and that lands on the rubber rather than on any deal in it. Summing the pad
would be short by the bonus, and short in a way nobody would notice.

**The scorepad shows the two games side by side, a column each — and that is the third shape it has
taken.** First one row a deal with the earlier run's figures *reversed* under the "You" heading, which
lined the comparison up by telling the reader they had declared a contract their opponent declared.
Then rows-are-holdings, columns-are-players: correct, nothing reversed, the like-for-like sitting in a
column — and still hard to read, because it asked the reader to hold "which stream was this" in their
head on every line.

What a two-game match actually turns on is simpler than either: two games happened on one set of
deals, and their totals add up to the result. So a **column is a game**, a **row is a deal**, and every
figure is signed this seat's way. Nothing is reversed and nothing needs a caption to be read
correctly. Each column is footed with that game's own figure, because the pair of them is what decides
the match.

**What it deliberately does not claim is that a row is a like-for-like comparison**, and the caption
says so. The seats swap, so on any board you held one stream in the first game and the other in the
second: reading across says how that board went *for you* twice, not who did better with the same
cards. That comparison is real but subtle, and two shapes of this pad were spent trying to put it on
screen automatically. The honest place for it is the pair of game totals.

**Honors are a fifth of the deals and almost none of the results, and that is measured rather than
argued.** They looked like a candidate for removal: 100 or 150 against a part-score of 60 to 90, on a
fifth to a quarter of deals, going to whoever *holds* them and so uncorrelated with anything the
contract did. `bench/honors.ts` asks the only question that settles it — how often the winner changes
if they are stripped out:

| | deals paying honors | share of all points | **winner flips without them** |
| --- | --- | --- | --- |
| rubber (300) | 23% | 15% | **2%** |
| single game (200) | 20% | 9% | **4%** |
| mirror (200) | 21% | 14% | **1%** |

**A quarter of rubbers have honors swinging 200 or more to one side, and it changes the result in
two percent of them** — they land roughly evenly over a match, so a big swing usually goes to whoever
was winning anyway. **Mirror is the least affected of the three**, which is duplication doing its job:
the same deals are played from both sides, so the honors in them are largely met twice.

So they stay. They are colour rather than a decider, and the reason to keep them was always good —
in a game whose first half is 26 discard decisions, four of a suit's honors is something a player
did rather than something they were dealt.

**One caveat the number does not cover.** Play is held fixed and the deals re-scored, so this misses
that honors depend on the *strain* — a bidder can chase them by naming a suit it holds four of, and
`bidValue` prices them because `scoreDeal` includes them. Removing them would change what gets bid,
which this cannot see. It is the right first question anyway: if holding everything else constant
flips only one match in fifty, the bidding is not going to make honors decisive.

**And the bench had to be told its two seats must differ.** The first run put the same bot on both
and reported *zero decided mirrors in two hundred* — which reads as a broken measurement and is the
format working perfectly: identical players on mirrored deals draw exactly, every time, so there is
no winner to flip. Third time a control run has been mistaken for a measurement in this directory.

**And the signed net told a fourth kind of lie, which honors make ordinary here.** A deal that nets
zero was drawn as a dash, and a dash says nothing happened — but five clubs made pays declarer 100
below the line while a defender holding four club honours takes 100 above, so the deal nets zero with
two hundred points on the table. Reported as a hand scoring "no change, which is not possible unless
it was passed out", and it was not passed out. Zero is drawn as a zero now; blank is reserved for a
row with no deal in that column at all, which is the distinction the dash was wrongly carrying.

**The game rule sits under the deal that won the half, and at the foot it was drifting.** Ruled after
all the rows, it slid down with every deal played — a line marking a moment that had already happened,
moving, which is the one thing a mark on a record must not do. A paper scorepad rules its line where
the game ended and leaves it. Each column is ruled on its own row, since the two halves need not end
on the same deal, and a column is ruled exactly when it has a bonus: that figure is the gap between
the half's real total and its deals added up, and only `matchBonusFor` sits in that gap.

**A cell says how the contract went, in bridge's notation rather than in prose.** The one-column pad
has room for "made +2" and says it; a column of the two-game pad is about half a phone wide and
already carries a contract, a declarer and a signed total, so it said nothing about the result at all
— a reader could see `4♥ you +120` and not know whether that was a squeeze or a scrape. `+2` and `−1`
fit where the words do not, and `resultMark` sits beside `dealResultText` so the notation and the
prose are one place to be wrong rather than two. **Made exactly is `=` and not a blank**, which is the
same lesson this pad learnt from the dash: an empty cell has to mean there is no deal there.

**And the two-column pad names honors, which is the one component the row cannot already explain.**
Overtricks, the doubling insult and a slam bonus all follow from the contract, which is right there in
the cell; honors go to whoever *holds* them, so a figure can be surprising with nothing beside it to
account for the surprise. A faint line under the deal, the figure in the column that paid it, on the
one deal in five that pays any. **Named rather than marked** — a dot or an "h" is cheaper in width and
is a key the reader has to learn, and it is the same word `DealComplete` and the single-column pad
already use, so three surfaces agree instead of a fourth vocabulary appearing.

**Two vacuous probes on the way to it, both worth recording.** The first drove a whole mirror with
identical bots on both seats and found nothing — of course it did: identical players on mirrored
boards are a control run, so the halves come out the same length and the same shape, and it
structurally could not produce the case. The second was the test itself, asserting the cell
`toContain("0")` on a row that already held a 100. It passed with the bug still in. It asserts the
*absence of the dash* now.

**The lesson across all three: a display can be correct and still be wrong.** The second version was
truthful in every cell and defensible in every detail, and it lost to the version that needs no
explanation.

**The version before them shipped a lie.** The first attempt kept one row a deal and *reversed* the earlier run's figures under the
"You" heading, so the comparison lined up — and it also reversed the word "you", which names a person
rather than a position, so the line said you declared a contract your opponent had declared. Reported
as "hard to tell which hand I played".

Per deal it cannot be fixed with a better label: a replay swaps the seats, so the two figures worth
comparing are always diagonally opposite. **The handle that resolves it is the draw position** —
flipping the starter swaps which *player* draws first, but the first drawer still gets the same cards,
so "the first drawer's holding" is one thing with a stable identity across both runs. So a board is
two rows, one per holding, each showing what *each* player made with it: you in one run, them in the
other. Every cell is a player's own score, nothing is reversed, and the comparison reads down a
column. `DealRecord` gains `starter` to make it possible, which is safe to project where the seed
beside it is not — both players watch the draw.

The cost is the chronology: pairs rather than the order played. Taken only here, because on a replay
the order is not news and the comparison is. Both auctions survive on their own labelled lines, since
a run supplies one cell of each row and so belongs to a diagonal rather than to either.

**Perfect recall only, so it lives on the top rung and nowhere else.** `forgetful.ts` hands over no
boards at all — all or nothing, because thirteen exact pairs from a deal played some time ago is a
strictly harder feat than the thirteen cards this seat just threw, and `sampleFromOffers` needs a
complete set anyway, so half a board was already worth nothing. Interpolating would be an invented
constant. So the championship computer knows a board when it meets it again and the club one does not,
which is a difference you could explain to somebody.

**And it un-cancels the deal, which is worth stating against the format's own selling point.** With
memory off, the control is `0 to 0` — *every session a dead heat*, because a replay is its own first
run with the seats relabelled. With both seats remembering it is 54 to 54 across 108 decided sessions
and none drawn. **Memory is the first thing that makes a board's two runs different games**, so
duplication no longer cancels the deal exactly. That is the point of the format having memory content
at all, and it is also a real cost to the thing duplication was for.

Note what that symmetric run does and does not check. Its mean margin is **exactly zero and forced to
be** — in `control` both seats play identically, so exchanging which one is called the challenger
scores the same game from two sides and the margins are exact negatives. It is a configuration check,
not a result. The challenger-only arm is a real measurement precisely because its two runs are
different games.

`test/boardRecall.test.ts` drives a real board and its replay and asserts the property the sampler
lives on: exactly one card of each remembered pair is in the opponent's hand. **Its anti-vacuity half
corrected the claim it was written to make.** I asserted that an unconstrained sampler deals cards the
opponent was never offered, and it does not — 26 turns spend two stock cards each, so the deck is
exactly exhausted and the pool a seat cannot place *already is* the 26 they faced. Nothing impossible
was ever being dealt. What memory buys is the structure inside those 26: they were offered them two at
a time and kept one of each, so a hand holding **both** cards of a pair is impossible, and that is
what the test pins.

**`bidValue.ts` takes a third `Objective`, and it is the format's choice rather than a release's.** A
session has no standing, so the equity table has nothing to look up and the positional credit has
nothing to price — which makes duplicate the *simplest* of the three rather than a special case.
`objectiveFor` is where the two sources meet, as a function, because a single-game match was once
played by one bidder and recorded as another for want of exactly that. One claim was wrong first: the
duplicate objective ignores the **rubber standing**, not vulnerability, which a board prescribes
rather than earns.

**And for as long as that function existed, nothing in the app called it.** `localSession` built the
bot's tuning from the release and the rung and stopped, so the format never reached the bidder: a
duplicate session was played by whatever pricing the release happened to carry — under v3, the change
in its chance of taking a rubber that was freshly minted, never advanced and could not be won.
`duplicateFrom`, the pricing written for the format, is reached by `bench/hands.ts` and by
`test/duplicateObjective.test.ts` and **was never reached by the game**.

The shape is the same as the mirror memory bug found the same afternoon, and the lesson is sharper
than either: **a function whose whole purpose is to stop two callers disagreeing is worth nothing
until both of them call it**, and a test that asks the function its own question cannot tell you
whether anybody asks. `duplicateObjective.test.ts` asserted `objectiveFor("duplicate", "equity") ===
"duplicate"` and passed throughout.

`game/botTuning.ts` is the merge, extracted from the hook for the reason `boardKeyOf` was: **a
precedence inlined at its one call site cannot be tested.** It states the order — release, then rung,
then the player's dials, then the format — and `test/botTuning.test.ts` pins each step, including that
the two releases really do price a rubber differently, without which the "left to the release" case
would hold against a merge that ignored the release entirely.

**And it was not a theoretical mispricing — v3 in a session was playing worse than v2 would have.**
Both objectives measured over 240 sessions each against the same reference, the bidder pricing in
rubber points, at four samples a card with `nodouble`:

| challenger, in duplicate | sessions won | margin per session |
| --- | --- | --- |
| equity — what was shipping | **38.5% ± 3.1** | **−364 ± 78** |
| duplicate — what ships now | **56.9% ± 3.2** | **+152 ± 58** |

About **+127 rating points**, though that composes two runs against a common yardstick rather than
measuring the pair head to head, which the bench cannot currently do; the composed error is ±97 and the
conclusion is five standard errors clear either way.

**The mechanism is worth keeping, because it says which formats are at risk of the same thing.**
`botStanding` for a session is a *fresh rubber, every deal, forever*, so the equity objective was
returning `equityOf(afterThisDeal) − equityOf(untouched)`. The table's `part` and `gameLead` terms
exist to price progress toward a game — and a session has no game to progress toward, since every deal
is settled where it is played. So it valued below-the-line progress at a large premium over
above-the-line points, in a format where a hundred either side of the line is worth exactly a hundred,
and discounted hardest the penalties, honors and overtricks that are most of what a board turns on.

The points objective is nearly right for the same reason and not quite: it gets the differential right
and then adds `positionalValue`, a credit for games and part-scores a session will never bank. That
last step is what the +152 buys.

**The same question asked of a mirror is a clean null, and that is what rules out the cheap fix.** A
mirror was the obvious next suspect — its verdict is the pair's aggregate *points*, while each half
carries `RubberState.format === "game"`, so `equityOf` prices it out of the cell fitted on "winning a
game **is** winning the match", which in a pair is false. Measured the same way, 480 matches at four
samples: **239 to 241, 49.8% ± 2.3, one tenth of a standard error from even**, margin −59 ± 44. The
two pricings are indistinguishable.

The reason, in hindsight: winning a mirror half pays `GAME_BONUS` **into the aggregate**, so
"maximise the chance of winning this half" and "maximise points" are nearly the same instruction. The
equity table is aimed at the wrong target and mostly hits the right one anyway.

**So switching mirror to the points objective is worth nothing, and that is the useful finding** — it
was the cheap half of the design and it is now measured rather than assumed. A mirror bidder that is
actually better has to be the expensive version: an objective that knows the **margin carried out of
the first half**, which is the one fact that makes the pair a pair and the one thing `Standing` cannot
currently say. Nothing short of that is worth building.

One number from that run is worth watching rather than acting on: the equity bidder went **down two or
more in 21% of its own deals, costing 499 a match** — high against the 13% this file records for the
re-fitted v3, though at four samples a card rather than eight. The plausible story is the same
mispricing seen from the other side: a table that thinks winning the game ends the match will stretch
for a game that ends nothing. It is a hypothesis, and this file has a standing rule about how those go
wrong.

**`bench/equity.ts format=mirror` fits the pair, and it says the mispricing is real and is entirely in
the part-score.** 400 matches, 5,978 deal-start standings, four samples a card, split by which half is
being played, with the margin recorded as the **running aggregate** — carried plus what this half has
banked — because the aggregate is what settles a mirror:

| | even score | per part-score | per 100 points |
| --- | --- | --- | --- |
| first half | +0.00 ± 0.04 | **−0.06 ± 0.09** | +0.14 ± 0.02 |
| second half | +0.00 ± 0.04 | **+0.46 ± 0.09** | +0.21 ± 0.02 |
| shipped `game` cell, used for both | — | **+0.95** | +0.17 |

**The margin term is about right and the part-score term is wrong by the width of the table.** In the
first half the two definitions coincide, so that row is a like-for-like comparison: the bidder is
being told a part-score is worth +0.95 where it is worth nothing measurable. That is a bidder chasing
progress toward a game bonus that a whole second half is about to swamp, which is a mechanism for the
21% of deals it goes down two in rather than a coincidence beside it.

**And it says a part-score is worth nothing in the first half and +0.46 in the second**, which one cell
structurally cannot say — the same shape of failure as pricing "a game" with one constant across
transitions worth 0.170 and 0.500.

**The prediction was written down before the run and it held.** A point carried out of the first half
is worth **−0.09 ± 0.02** against one banked in the half being played — four and a half standard errors
— so a carried point is worth **0.12 per 100 against a fresh point's 0.21, about 57%**. The mechanism
is the format's own: the boards come back, so a big first-half margin partly says the cards were good
and the other seat is about to hold them. Duplication showing up as a discount on your own lead is
this format working, and a single aggregate feature would have priced it away.

Three caveats, all of them the ones this file already knows to state. It is fitted from the **points**
bidder, so it is an opponent model of that bidder exactly as the rubber table is. Calibration is
monotone but compressed in the middle bands (predicted 0.20–0.35 won 0.389, 0.65–0.80 won 0.611), and
in-sample. And it is four samples a card, where the rubber table had to be re-fitted once already for
being fitted under card play that failed contracts too often.

**A level pair is 17% of matches, which is why they are labelled 0.5 rather than dropped.** `playRubber`
discards a rubber nobody won because that essentially cannot happen; here it happens constantly, and
throwing away 17% of matches selected for being close would have biased the fit toward the standings
that ran away.

**Installing it needs `Standing` to carry two numbers, not one** — which half, and how much of the
aggregate was carried — which is `Standing.pair`, an optional `PairStanding` beside the rubber rather
than a field inside it: a half's rubber is a real single game and means what it means anywhere else,
and what differs is the sitting around it, which is what `Standing` is for.

**Installed, and it is worth ten points of win rate.** Measured against the same points-bidder
reference the equity objective was measured against, so the two are directly comparable:

| challenger, in a mirror | matches won | down 2+ in its own contract |
| --- | --- | --- |
| equity — what was shipping | 49.8% ± 2.3 | 21% of deals, costing 499 a match |
| mirror — what ships now | **60.2% ± 2.3**, 4.5σ | **10% of deals, costing 224** |

**The census is the part worth keeping, because it confirms the mechanism rather than the number.**
The overreach halved, which is exactly what the fit predicted would happen: a bidder told a part-score
is worth +0.95 when it is worth nothing stretches for a game that ends nothing. The points margin goes
the other way at −191, which is not a regression but the thing this file predicted in advance for the
rubber equity objective — a bidder maximising the chance of taking the match will trade points for
wins, and `bench/rubber.ts` leads on matches won for that reason.

**`mirrorEquityOf` has one branch a rubber has no equivalent of.** `equityOf` answers 1 or 0 the moment
its rubber is complete, because there the rubber *is* the match. A finished first half is not a result:
everything it banked becomes carry, the part-score is spent, and the state is the second half opening
at that number. Reading it the other way is the error the cell exists to correct, so it has its own
test.

**The bot takes account of what happened the first time now, and that is where a board's memory
actually pays.** `BoardOffers` carries a `BoardOutcome` beside the pairs — the contract, the tricks and
whether this seat declared — and `chooseCall` blends it into the estimate at `LAST_TIME_WEIGHT`.

**The evidence is crossed, which is the whole of the design.** A replay hands each seat the other
stream, so the cards this seat now holds are the ones the opponent held last time: what *they* did is
evidence about this hand, and what this seat did is evidence about theirs. Of the four combinations
only two transfer, and both restrictions are objections this file already records elsewhere. **The
strain must match**, because trick counts are not additive across strains. And **the same stock must be
declaring**, because double-dummy tricks depend on who leads, so the same material declaring from the
other side is a different position whose split nothing knows. The other two are dropped rather than
rotated.

It is blended rather than believed because **the replay does not deal the same thirteen cards**: the
same twenty-six are offered and this seat makes its own keep-or-reject decisions, so it holds a
different hand built from the same material — and "made four" is what that play produced rather than
what the cards were worth.

**Worth 57.3% ± 2.4 over 480 matches, 3.1 standard errors, +132 ± 63 points a match.** One bidder
against an exact copy of itself with the board memory as the only difference. The margin is *positive*
here where the mirror objective's was negative, and that difference is in kind rather than in degree: an
objective change trades points for wins by design, where better information about the same question
should win on both. It does.

**Which relocates what a board's memory is for.** The pairs alone measured **+17 ± 34 rating points,
52.5% ± 4.9 — a null** — and that was the number that let a mirror be rated at the rubber anchor. Adding
what happened takes the same lever to 3.1 standard errors. The intuition it confirms is the human one:
somebody replaying a board is not mainly re-deriving the opponent's holding from thirteen remembered
pairs, they are remembering that the contract was 2♥ and it made four.

**The decomposition was run, and it reverses that reading.** `memory=pairs` hands over the thirteen
pairs and withholds what the board came to — possible only because `BoardOffers.result` is optional,
which was built so a rung could withhold it. Both arms against a bot with no memory at all, 240 matches
each, at the fitted weight:

| | matches won | margin | down 2+ |
| --- | --- | --- | --- |
| pairs **and** result | 58.2% ± 2.3, 3.5σ | +139 | 10%, 271 |
| **pairs only** | **56.7% ± 2.3, 2.9σ** | +113 | 11%, 327 |

**The pairs carry nearly all of it, which is the opposite of what was predicted here** — the prediction
was that the pairs would land near even and the result would carry it.

**So the old pairs-only null was wrong, and it was load-bearing.** 52.5% ± 4.9 is what rated a mirror at
the plain rubber anchor, on the argument that if perfect board recall is worth nothing then the gap
between perfect and human recall is worth at most that. At 56.7% and 2.9 standard errors that argument
does not hold and **the mirror anchor is owed a second look**. The likely cause of the old figure is
that it was taken under a different bidder at eight samples — a null measured on a bot nobody plays,
which is the same shape as the duplicate rating anchor's own objection.

**And the run cannot answer the question it was built for, which is the instrument lesson.** The two
arms differ by 1.5 points with ±2.3 each — about half a standard error, indistinguishable from zero. It
does not say the result is worth 1.5 points; it says **this design cannot tell**. Comparing two strong
configurations against a weak common reference is far less sensitive than playing them against each
other: both are already winning handily and the gap compresses. In log-odds the two arms differ by 0.06
where the head-to-head sweep measured 0.24, a factor of four that compression does not explain.

**The sweep was the sensitive instrument all along** — 0.6 against a bot holding the result and
ignoring it, 56.0% ± 2.6, everything else identical. That is what the `vs=`-shaped flags exist for, and
reaching the same quantity by subtracting two win rates against a third opponent was the wrong route.
One secondary signal agrees with the sweep rather than the subtraction: without the result the bidder
goes down two or more in 11% of deals costing 327, against 10% and 271 with it.

**`LAST_TIME_WEIGHT` is fitted at 0.6, and the guess it replaces was too low.** Measuring the memory on
against off says whether the evidence is worth anything; it cannot say what it is worth. So the weight
became a `BotTuning` field — the shape `theirBidOnOwnWeight` already has, for the reason it has it —
and `bench/rubber.ts lastweight=W:0` plays the same bidder against itself at two trusts, both sides
carrying the memory so only the trust differs:

| weight | matches won | margin | down 2+ |
| --- | --- | --- | --- |
| 0.20 | 51.3% ± 2.6 | +68 | 10%, 273 |
| 0.35 — the guess | 54.2% ± 2.6 | +92 | 9%, 257 |
| **0.60** | **56.0% ± 2.6** | +67 | 10%, 265 |
| 1.00 | 56.3% ± 2.6 | +38 | 11%, 312 |

**0.20 is a null, and it is a threshold rather than a small effect.** The blend moves the estimate by
about a third of a trick there, which almost never crosses the line between bidding three and bidding
four — the evidence is present and inert. Half a trick starts flipping decisions.

**The win rate then flattens and the points do not**, which is what picks 0.6 out of the plateau. 0.60
and 1.00 are indistinguishable on matches won and are the only two arms clearing two standard errors;
but past 0.35 the margin falls steadily and at 1.00 the bidder goes down two or more in 11% of its own
deals against 9%. Believing last time outright buys no extra wins and pays for them.

**That the curve does not fall at 1.00 is the surprise, and worth stating.** Ignoring the hand
count entirely and taking last time's trick total as the estimate wins as often as blending does — so
on the deals where it applies, what the stock produced before is about as good a predictor as counting
the cards in front of you. It just costs more to use that way.

No adjacent pair is separated by more than noise; the evidence is the monotone shape across four
points, which is the standard the difficulty ladder was spaced on when its own arms were 1.0 and 1.2
standard errors.

Recognition ran at **34% of deals**, against the 43% recorded for the pairs-only run; matches are
shorter here (8.3 deals against 9.1), so more of the second half is played on boards past the first
half's length and therefore never seen before.

**The circularity check was run rather than promised, and the refit loses.** `equity.ts` states the
discipline in its own comment — fit, swap it in, refit, report whether the coefficients moved — and this
table was fitted from the *points* bidder then installed in a bidder whose overreach immediately halved.
Refitting from its own play:

| | fitted from the points bidder | refit from the mirror bidder |
| --- | --- | --- |
| first half, per 100 | +0.14 ± 0.02 | +0.28 ± 0.03 |
| second half, per part-score | **+0.46 ± 0.09** | **−0.32 ± 0.11** |
| second half, per 100 | +0.21 ± 0.02 | +0.34 ± 0.02 |
| a carried 100 | −0.09 ± 0.02 | −0.19 ± 0.02 |
| **installed, against the same reference** | **60.2% ± 2.3** | **50.6% ± 2.3** |

**Ten points of win rate, which is the rubber table's story repeated almost exactly** (78.9% to 66.6%
there). The shipped numbers stay and the honest description of them is the one `equity.ts` already
carries for the rubber: an opponent model of the points bidder.

**The mechanism is a selection effect promoted to a policy, and it is worth recognising again.** Under
this bidder, a seat merely holding a part-score in the second half is one that **settled** when it
should have stretched — so the refit reads "part-scores lose" as causal and produces a bidder that
avoids them. It is timid rather than better: down two or more in 6% of its deals against 10%, and −314
points a match. Level pairs also fall from 17% of matches to 5%, so the two fits are not describing the
same population at all, which is enough on its own to raise every margin coefficient.

**Two smaller things pointed the same way before the run did.** The refit's *in-sample* calibration is
worse — its 0.20–0.35 band won 0.426 against the original's 0.389 — which is over-confidence against the
very data it was fitted on. And `test/mirrorEquity.test.ts` failed on exactly one assertion when the
refit was swapped in, the one saying a part-score is worth something in the second half, while all five
structural assertions held. A test that notices a table changing its mind about a finding, and not
about arithmetic, is the right shape.

**And `creditIn` had to learn the new currency.** The disguise credit is a fitted constant in points and
was converted only for `"equity"`; a mirror objective is a probability on the same scale, so 200 added
raw would have been a landslide rather than a nudge. It converts through the mirror table, since what
200 points is worth depends on where the pair stands.

**Scoring is points, and `impsFor` is written and unused.** (True of Replay, and overtaken for Doop
— see below, which is matchpointed and reaches this setting not at all.) IMPs was the first proposal, on the
grounds that a concave scale stops one doubled disaster deciding a session. What weakened it is that
duplication has *already* cancelled the deal, so a duplicate margin is far better behaved than a
rubber margin to begin with. It cannot be a setting either — a session can be won on points and lost
on IMPs, so offering both is offering two formats, two rating pools and two things for the bidder to
maximise. So it is settled by measurement: a session records its board seeds, its schedule seed and
both runs' scores, so any played session can be re-scored the other way and the two answers compared.
Honors stay in, against duplicate bridge's own practice, because here a hand is built over 26
decisions and four aces is something a player did.

**Duplicate is two formats now — Replay and Doop — and the second is the one that is duplicate in
the ordinary sense.** §1.8a. A board is played **once** and ranked against the results already
recorded on it, where §1.8 manufactures its comparison by having you play the stock twice yourself.
The screen calls the old one **Replay** and the new one **Doop**; nothing stored moved, so recorded
sessions stay `"duplicate"` and stay in the same rating pool — a relabelling of one value rather than
a re-modelling of it, the same constraint the one-game length respected. The names are forced by
width as much as by meaning: four cells in a phone's column leave about seventy pixels each, or
roughly seven characters, so nothing on that row can be as long as "Duplicate".

**It was called Field first, and the rename is the better name rather than a nicer one.** Doop is what
real bridge calls this — duplicate's comparison at a single table, by playing boards that have already
been played and scoring against what the people before you made of them, which is §1.8a exactly.
"Field" named the *yardstick* rather than the game, and it is still the right word inside the format:
`FieldEntry`, `fieldBoardsFor`, "the field is hidden until you have played". **So the rename is UI-only
and deliberately shallow.** The stored value stays `"field"`, because `ratings.ts` keys on the string
and renaming it would move every recorded session out of its pool — the same constraint the one-game
length respected, taken for the second time.

**Help said nothing about it at all, through shipping, playing, a rename and a deploy.** Help is the
one surface with nothing that breaks when it falls behind: no test fails, no type complains, and the
format worked perfectly while the screen explaining the game did not mention it existed. It has a
section now, and `test/helpOverlay.test.ts` holds it there with a `Record<MatchFormat, string>` of
which heading explains which format — **so adding a format fails to compile rather than shipping
undocumented**, the same guard `preferredFormat.test.ts` uses on the union it validates.

Two stale claims went with it, both found by reading Help against this file rather than by anything
failing. The Replay section said duplicate was "against the computer only for now", which stopped being
true when a table could deal one. And the Mirror section said the computer's recall was "worth almost
nothing here" — which rested on 52.5% ± 4.9, the null this file has since recorded as **wrong and
load-bearing**; it is 56.7% at 2.9σ re-measured. The rating treatment has not changed, so that sentence
stayed; the claim about the measurement did not. **A help screen quoting a number this file has
retracted is the one kind of help worth less than none**, which is the objection `ScoringOverlay` was
built to answer and the same objection applies to prose.

**Scoring is matchpoints, and that overturned the entry above about `impsFor`.** A replay compares
two runs, so a board can only say a *margin* and the argument is about how to scale one. A field of
eight says *where you came*. Compressing eight real results into a datum and taking a difference from
it throws the distribution away and then needs a concave scale to undo the damage. So a board is two
matchpoints for every result beaten and one for every tie, as a percentage; the session is the **mean
of its ranked boards** rather than a total, so a board whose field has not come back is not quietly
dragging the figure down. The points-or-IMPs setting governs Replay alone.

**A percentage rather than a count of results beaten, because fields differ in size.** Boards fill
unevenly — one three people have played holds more results than an untouched one — and a count is not
comparable across two boards where a percentage is. `test/field.test.ts` pins exactly that.

**The bot's run-to-run variation started as a defect and became the feature, which is the most useful
reversal in this whole thread.** Generating a board's yardstick as a *single figure* made the spread
across runs error: `bench/field.ts` measured a board where 4♥ makes on some runs and fails on others
swinging +100 to +520, which would have sat permanently in a number everybody is measured against.
Ranked instead, those eight outcomes **are** the field and the spread is the board saying the contract
is on a knife edge. **The awkward case inverted with it**: a board whose runs all agree — 4 of 12
measured — now gives a traveller with no resolution, where any result either beats everything or loses
to everything. Kept anyway. A hand where solid play always reaches the same contract for the same
tricks is a *flat board*, which is a real thing in duplicate, and filtering them out would bias the
corpus toward hands with something in them.

**Along the way an arm was run to make the runs agree, and it says the opposite.** The hypothesis was
that the disagreement was bid-search sampling error waiting to be averaged down, so the search was
pinned to its sample count and the count quadrupled. Over the same 12 boards × 8 runs:

| | 25 samples | 100 samples |
| --- | --- | --- |
| boards whose runs all scored alike | 4 of 12 | **3 of 12** |
| mean spread across runs | 101 points | **114 points** |
| cost of a run | 7.9s | **26.5s** |

Four times the sampling, three and a half times the cost, and *more* variation. Whatever makes the
bidder say 2♠ on one run and 3♠ on the next is not short of samples. It also settles the generator's
configuration by cost alone: eight runs across 200 seeds is about 3.5 hours at 25 samples and roughly
12 at 100.

**The corpus is generated by `bench/field.ts generate <seeds> <runs>`, and one deal fills both of a
stock's boards.** A board is a seed *and one side of it*; a single run scores both seats, so the run
played with `starter: 0` gives the starter-0 board seat 0's score and the starter-1 board seat 1's.
**The second board's entry has to be turned round and that is the trap**: a person playing the
starter-1 board sits in seat 0 and draws *second*, which is the seat the generated deal called 1 — so
its declarer, tricks and score are read with the seats exchanged. Stored as they came, every
second-stream board in the corpus would name the wrong declarer and credit the wrong side.

**Human results displace the computer's, oldest first, and "oldest" is unbiased rather than
arbitrary.** Choosing which machine run to drop looks like it needs care — drop the median and the
field widens, drop an extreme and it narrows — but the generated runs are **exchangeable by
construction**: they differ only in a derived seed and nothing distinguishes them. So oldest is
exactly as unbiased as a coin flip and is deterministic where a coin flip is not. Once they are gone
nothing is retired: people are not dropped to preserve a shape that existed for the machine's benefit.

**Three kinds of result sit on a board and the traveller says which** — computer against computer,
human against computer, human against human. They are not the same evidence: a score made across the
table from a person was shaped by that person where a solo one was made against the opposition
everybody else faced. All three count. Derived rather than stored, because they already are: a
generated row has no account and a table result is one recorded with an opponent
(`0014_field_opponent.sql`, where **null means the computer rather than "unknown"** — every row
written before that column existed was solo play).

**A passed-out Doop board was told a rubber's rule, which is the fourth time this shape has bitten.**
The sentence branched on `standing.kind === "duplicate"` and fell through to the rubber wording for
everything else — so Doop said the deal was "thrown in and redealt with the same player drawing first",
where `nextFieldDeal` advances unconditionally and does no such thing. **Neither board format redeals**:
the board is spent and the pass is the result.

The two board formats now say so separately, because they agree about the rule and differ about what
the board is then worth. Doop's says what it *costs* — §1.8a ranks a passed-out board against everybody
who bid something on the same cards, so it is not a private zero but a near-bottom placing.

`test/fieldScreens.test.ts` pins it **per standing kind rather than by asserting a wording**, so the
guard is against a format falling through rather than against a particular sentence. Its anti-vacuity
half asserts a rubber *does* still promise a redeal — without it, deleting the sentence outright would
pass. Checked by reverting.

**The running score moved before the screen that explains it, and in Doop it grew a line while doing
so.** The engine settles a deal the instant its thirteenth card lands, so the strip's total stepped
while the player was still looking at the trick — and a Doop session additionally printed **"1 board not
back yet"** underneath the placing for the length of a field fetch and then took it away again, because
§1.8a fetches a board's field *after* the deal. Reported as a line appearing below Placing that was gone
before it could be read, and as jitter. Both, and the same moment causes both.

Two fixes, and neither is a delay. **The strip holds the standing until the pad is on screen** — keyed on `revealedHands`, so a
*passed-out* deal never holds at all, there being no reveal to wait for and a passed-out field board
still moving the placing.

**Releasing at the reveal was the first attempt and was not enough**, which is worth recording because
the reason is specific to this format: a Doop placing does not move when the board is committed. The
session figure is the **mean of its ranked boards**, so it moves when the **field fetch lands** — around
or after the reveal, at a moment network timing picks. Reported a second time as the score still
updating too early. The hold now runs through the reveal's first stage and releases at the second, which
is the stage that draws the pad and so the moment those figures are meant to be read. The ref is
written during render rather than in an effect, which is the rule `useShownPhase` already states: a hold
is a pure function of the transition, and an effect runs after the commit it would correct. Only the
strip takes the held value — the reveal's own pad and `DealComplete` are reached after it releases, so
no two surfaces ever disagree.

And **`waitingFor` is silent about the board just played**. One board outstanding is the ordinary state
the moment a deal ends and says nothing; two or more means a field that went out earlier has not come
back, which is what the row was written for. Its height is reserved either way, since suppressing the
text alone would leave the same shift the first time it did have something to say.

**`test/standingHold.test.ts` drives the real board to its last card and reads the strip**, rather than
calling the hook: what is being checked is *when a number reaches the screen*, and a hook test would
assert the hold against the same expression that implements it. It compares the Total row alone — the
whole strip is too broad, since the contract label arrives on its own schedule — and asserts that figure
is non-empty first, or both comparisons would hold trivially. Checked by reverting the hold.

**The last hand of a match skipped the stage every other hand gets, in every format.** `PlayPhase`'s
reveal stages twice when `matchDetail` is on — the hand's own breakdown, then the pad — and the second
stage was gated on `onContinue !== null`, which is false **exactly** when the deal also finishes the
match. So the final hand went straight from the reveal to the result, and the board just played was the
one board of a Doop session you never saw on its own. Reported as jumping to the final screen.

The argument for skipping it is in the code and is half right: `DealComplete` shows the standing
anyway, so staging here would be the same figure twice. True of a rubber, where both places draw the
same `Scorepad` — and **false of a Doop session**, where this stage draws the *board just played* and
the final screen draws the whole session. Even where it does repeat, one tap is what makes the last
hand end like the others.

**`test/finalHorn.test.ts` documented the old behaviour in its own comment** — "Only one tap: this deal
also finishes the match, so the reveal never stages the match pad of its own" — and failed on the
change, which is what that walk is for. It taps twice now.

**A finished session shows the whole session, and for a while it was the one format that made you
ask.** `FieldPad` has two modes — the board just played, and a row a board opening into its traveller —
and the deal-complete screen used the first on *every* deal including the last, with the session behind
a "See the whole session" link. Between deals that staging is right: a reveal is about the hand that
just finished, and redrawing every earlier board under it buries that in a scroll. On the last one it
was wrong, because **every other format's final screen is its entire pad** — a rubber ends on its whole
scorepad — so this was the only sitting whose result took an extra tap to find. Reported as exactly
that.

**`openLast` made that free rather than a trade, and then stopped being needed.** The staging existed
for a real reason, written in the component: showing the session at the end skipped the last board's
own traveller, making it the one deal of the sitting whose result you never saw. Opening that board's
row answered the objection instead of accepting it. The link went at the same time, since a finished
session is already showing all of itself and the control would offer what is on screen.

**The row is shut again now that the reveal stages that traveller on its own** — see the last-hand
staging above. With both, the same traveller was drawn twice in consecutive screens. `openLast` is gone
rather than left as an unused prop: the objection it answered is answered a screen earlier.

**Both replaced tests pinned the old behaviour and one of them is worth copying.** "Opens the last
board's traveller" asserts that board 1 is `aria-expanded="false"` as well as that the last is `"true"` —
without the negative it passes against a pad that opens every row, which is a different screen with the
same assertion. Checked by reverting both props.

**A traveller says why a figure is the size it is, and it took tags rather than a sentence.** A Doop
board's rows are the same deal at four figures — 420, 620, 720, 750 — and nothing on them accounted for
the differences. Vulnerability and honors are what the contract cannot say, so `contractTags` puts both
beside it in the slot `defending` already used: `vul` and `honors +100`, faint, in the same white.

**The tag qualifies the *contract*, which is what makes it per row rather than per board.** `4♥ = vul`
means that contract was played vulnerable, and the role tag sits next to it so the pair reads "4♠
played vulnerable, and I was defending it". The first design said it once in the traveller's caption, on the
argument the pad already makes about the opposition — and a caption **structurally cannot reach the
collapsed list**, which is five boards each at their own prescribed vulnerability with +110 and +720 in
the same column. Not red, though bridge draws vulnerability red everywhere: red means "this is a red
suit" in this app and a red `vul` would sit two characters from a red pip.

**Honors are derived from the recorded score rather than stored, and they can be because
`scoreDeal` reads the hands for exactly one purpose.** Scoring the same contract and tricks with *empty*
hands gives what that contract pays with no honors in it, and the recorded figure less that is the
honors — so `honorsOn` puts back what `honorsFor` took out, and every one of the 15,000 entries already
in the corpus can say so with no column to add and nothing to backfill. **It is self-checking**, which
is what makes a derivation allowable here: honors pay 100 or 150 to at most one side, so a sound row
lands on 0, ±100 or ±150 and anything else comes back null. A row this code has misread says nothing
rather than blaming honors for a gap it cannot explain. The awards themselves come from `honorsFor` on a
constructed holding rather than being typed out, the same discipline `scoringFacts.ts` applies.

**A finished board can be looked at again, and Doop is the one format where that costs nothing.** A
placing says how a board went and nothing about why; the why is what was held and what was bid.
`BoardReview` is that, behind a tap on the board's row — and the rule is about the format rather than
the screen: a board here is played once and `fieldBoardsFor` excludes seeds met in earlier sessions, so
nothing learnt from looking back can be spent on a board still to come. In Replay, a mirror or a return
match the same panel would hand over the second run.

**Kept by the client rather than carried on the wire.** The tempting version hangs the hands off
`FieldResult`, which puts them inside `snapshotFor` and re-introduces the conditional permission in
`packages/protocol/test/snapshot.test.ts` that withdrawing the open discard removed. `useBoardReviews`
files what this device saw, so the projection keeps having no exceptions — and it lives and dies with
the mount, which is exactly the life of a sitting.

**The hands are card faces rather than a written hand record**, which was chosen against a good
alternative: four suit lines a hand is the idiom for looking a deal up and is more compact. Cards win on
continuity — they are how a hand has looked on every screen up to now, and a review that asks you to
re-read your own hand in another notation is a second thing to learn at the moment you are trying to
remember the first. The tricks are a count rather than thirteen pairs of cards: that is the expensive
half of the screen and the least often wanted.

**Discards are not in it**, and their absence is a rule rather than an omission — §1 omits them from
`PlayerView` because remembering what you threw is part of the game, and this would have been the back
door to a decision taken at the front.

**Replay and a mirror have the same page now, opened only once a board will not be dealt again.** The
opponent's hand on a board still to come round is thirteen cards picked from the stream this seat is
about to be offered, so looking it up before the replay would be exact recall of your own coming offers
— which the computer's board memory structurally cannot give it, and which both formats' ratings assume
nobody has. `boardRuns.ts` is the rule and both the pads' rows and the page ask it: in Replay a board
opens once both its runs are in; in a mirror nothing opens in the first half, a board opens once its
replay is played, and everything when the match ends. `TwoRunsPage` is two lines — each run's contract,
who bought it, the result, `vul` and honors chips, the net — and a tab per run for the auction and both
hands, which is where the like-for-like comparison the two-column pads gave up on can finally be drawn
honestly: the hands carry names. Filed by position (`replay:run:board`, `mirror:half:deal`) since no
seed reaches a client, so the first deal of a new match clears the last one's — otherwise a passed-out
board 3 would open onto the previous match's board 3. `test/replayBoardWalk.test.ts` and
`test/mirrorBoardWalk.test.ts` drive real matches and were checked by removing the gate and the filing
in turn. `vulnerableFor` takes only a board's starter now, which is all it ever read and all a client's
summary has.

**The two-run page reads by position, North and South, and it took a screenshot of a flat board to
see why.** 3NT by the first drawer, down one, both times — read from your chair that is −50 and then
+50, two results that happen to cancel, where read by position it is one result twice. North is the
hand that draws first, which holds the same cards on both runs, so it is the axis a like-for-like
comparison needs; duplicate bridge compares by direction for the same reason. Each run says "by North"
and gives North–South's score, with who sat where underneath; the hands are North-on-top and the
auction North-on-the-left in both tabs; and what the board came to *for you* is the one figure beside
the title. **The pads stay in your terms on purpose** — they answer "how did I do", and the pad was
grouped by side of the stock once and put back. `BoardRun.north` carries it, from `DealRecord.starter`
in a mirror and `drewFirstOn` in Replay. The same report showed the Score page legible through the
board page; drill-in pages are opaque now rather than the 97% other full-screen pages use.

**A test here was vacuous and reverting the fix is what found it, for the fifth time in this file.** The
hook guarded on `view.phase === "complete"` *and* on `finishedHandsFor`, and the second implies the
first — thirteen completed tricks is what completes a deal. So the test aimed at the phase guard passed
against a hook with it removed, and it was passing for a third reason besides: it stopped one action
short of the end, where nothing has been committed yet and there is no result to file a review against
at all. **The state that actually needed guarding is a board in progress with a finished one behind
it**, where a hook filing whatever the view held would put the board being played under the finished
board's key — and it has to be rendered *fresh* at that moment, as opening the Score overlay mid-board
does, or the "already kept" check hides the fault. The redundant condition is gone rather than kept as
belt and braces: a second condition that cannot fail independently makes a test look meaningful when it
is not.

**And it found a real fault at a table on the way in.** `#applyField` read `points` and `tricks` from
each seat and filed `played.contract` as it stood — so a seat-1 Doop result entered the corpus naming
seat 1 as declarer beside tricks that said seat 0, and a traveller reading the two together drew the row
as defending when it had declared. Invisible in solo play, where the person is seat 0 and turning round
is the identity. `contractForSeat` is the fix and the honors derivation would have inherited the error.

**Three screens drew the auction record and two held their own copy of the markup.** `AuctionRecord` is
that copy taken down to one, taking the calls rather than a `PlayerView` — which is what lets a board
already played draw its own auction from what was kept of it.

**The reveal is tap-to-continue and the pad inside it grew a button, so the two fought.** Reported from
real play: tapping "Hands and bidding" opened the board *and* went on to the next deal in one gesture,
so what had been asked for appeared over a screen already left behind. `PlayPhase` wraps the whole
region — pad included — in `onClick`, which was fine for as long as a pad was only ever figures.

**`handleTap` now ignores a tap that landed on a control**, checked with `closest("button, a")` rather
than by making each control stop its own propagation: that is a rule the next control added to a pad
would have to remember, where this one is true of every control there will ever be. Safe because the
hand and the toolbar are `GameBoard`'s and sit outside this element, so nothing else in it is a button.

**And the panel moved out of the pad, which is the fault underneath the fault.** A pad is drawn in
three places — inside the Score overlay, inside `DealComplete`, and inside that tap-to-continue region —
so a modal owned by the pad is nested in whichever of them it happened to be drawn in: inside another
overlay's scrolling content in one case, inside a tap handler in another. `useBoardReviews` holds which
board is open and `GameBoard` draws it, which makes it a sibling of every other overlay — what all of
them already were. The pad is handed a `BoardReviewing` and only asks.

`test/revealControls.test.ts` drives a real board to its thirteenth trick and taps the button, and its
anti-vacuity half taps the table as well: a test finding that a tap did not continue says nothing unless
a tap elsewhere does. Checked by reverting the guard.

**A board dealt from the second end gave its two seats each other's terms, and the tags are what
exposed it.** Reported as a scoring bug from a screenshot: the same 4♥ +2 read **−480** on the row a
person had played and **−680** on every recorded row beside it — which is not an arithmetic error but
the duplicate game bonus at one vulnerability against the other, 300 against 500.

**The fault is in the corpus, not in `scoreDeal`.** §1.8a reads the vulnerability cycle against the
stock's two *streams*, and a stock makes two boards dealt from either end. The generator computed one
pair per seed and wrote it against **both** boards — so on the board whose `starter` is 1, where the
person draws second and holds the second stream, seat 0 was handed the first stream's terms. The
generated results were right: each was scored against the stream that actually made it. The board row
was wrong, so everybody who played it afterwards was given terms nobody else on it had.

`fieldVulnerableFor(seed, starter)` is the rule, in the engine rather than in `bench/`, because it says
what a `FieldBoard` *is* and because a rule that lives only in a bench is a rule `npm test` never
checks. **Its test's anti-vacuity half is the whole of it**: half the cycle gives both streams the same
answer, so a rule that ignored the starter entirely would pass every assertion on half the seeds. The
swap is asserted where the two streams differ.

**Confirmed against the live corpus before anything was changed, and the numbers are why it stayed
hidden.** All 1,998 boards stored the stream-indexed pair; 999 of them are starter-1 and half of those
are on a cycle where it matters. `0018_field_board_terms.sql` swaps the two columns for `starter = 1`,
which is **not idempotent** — running it twice puts the fault back — and is a migration rather than a
read-time repair for exactly that reason. The simultaneous-swap semantics were checked against real
local D1 rather than assumed.

**Why now, when the corpus is months old: `starter` only recently started alternating.** A dead
tie-break had pinned every dealt board to the player's own stream, so a starter-1 board had barely been
played — 70 human results against 767. Fixing that tie-break is what put anybody on the affected
boards. **A latent data fault becomes a bug report the day a selector stops avoiding it.**

**33 human results were recorded on affected boards and they stay wrong**, which is the part this
cannot repair: they are real scores made at the wrong vulnerability, and re-deriving them would mean
rewriting results somebody played. They sit in those boards' fields as slightly-off comparisons.

**A board is a page, and it took two wrong answers to get there.** Tapping a board in the Score panel
first *stacked* a second panel on it — two dimmed grounds, two ✕s, and nothing saying which one a
swipe would dismiss. The fix for that was to make the second panel *replace* the first and grow a back
chevron, which is a real phone pattern and was still wrong: what the nesting was telling us is that
the thing being opened is not a panel at all.

`Overlay`'s own rule says which: **a panel is for looking something up with what you were doing still
behind it.** The score mid-auction is that; the last trick is that. A traveller, twenty-six cards and
an auction, reached by drilling into a list, is a destination — and a phone answers a destination with
a page you can swipe out of. It was a panel only because it was pushed from one, which is inheritance
rather than a reason. Reported as exactly that question: why is this a dialog and not a full page.

So `BoardReview` is `absolute inset-0` over an opaque ground with `BackButton` and `useSwipeBack`,
like every other destination in here, and `Overlay`'s third case is **gone rather than kept**. **A
surface that needs a second way out is usually the wrong kind of surface** — the chevron was the
symptom, and removing the nesting beat accommodating it.

**One way out, because there is one way in.** The reveal between deals draws `BoardDetail` inline, so
every board reached through this page was reached from a list, and Back always means the list.

**And the Score panel is left mounted underneath**, which the page covers. That makes Back instant and
keeps the list's scroll — and it disposes of the suppression that was one half of the dead screen
above. There are no longer two conditions that have to agree about whether a board is showing; there
are none.

**The pad had two ways in for one question, and the argument against the first was already written in
it.** A row expanded a traveller in place and a button inside that expansion pushed a panel for the
hands — an accordion and a push, stacked, to answer "tell me about board 7". Worse, the push threw the
accordion away: which row was open is `FieldPad`'s own state, and the Score panel is not rendered while
the review is, so coming back landed on a collapsed list scrolled to the top. Reported as the
navigation being odd.

The file already carried the case against itself, as the reason only one row could be open at a time:
*a panel breaks the alignment of the rows around it, and that alignment is what makes the list
scannable.* Read once more that is not an argument for one panel — it is an argument for none.

**So a row drills straight in, and the board's own surface carries the whole board.** One gesture in, a
chevron out, and the list stays a list. Nothing was lost by the traveller leaving it — an expanded row
shoved every board below it down the screen, so it was never being read beside its neighbours.

`Traveller` is its own component now for the ordinary reason: two surfaces draw it. Its rules moved with
it into `test/traveller.test.ts` rather than being dropped along with the accordion that used to reveal
it — and `fieldScreens.test.ts`'s "every row shut" test went from a real assertion to a vacuous one the
moment nothing could open, so it asserts what now matters instead: the list shows every board and
nobody else's name is in it.

**And the vulnerability line under the pad had become self-contradictory.** "Neither side vulnerable"
describes the deal on the table, and was unambiguous for as long as nothing else on the panel mentioned
vulnerability — but a Doop pad now tags every board with the terms *it* was played at, so a bare
sentence directly beneath a list of them reads as a statement about the list, and contradicts it. It
names its subject now: "on this board", or "on this deal" in a rubber. **Named rather than moved**,
because putting it above the pad would leave the same ambiguity somewhere else — what was missing is
not where the line sits but what it is about.

**`test/support/board.ts` drives a `MatchState` now, not a `TableState`, and that is what put a Doop
session on the real screen.** It had built a rubber since it existed, which was fine while every walk
was about a rubber — and left the one format whose whole screen was being rewritten reachable only by
rendering components in isolation. The engine already had the general shape: `actOn`, `nextIn` and
`dealOf` take any match, and `snapshotFor` always did, so the harness had been narrower than anything
it called.

`board.state` becomes `board.match`, plus a `board.deal` for what most of a walk actually wants — and
the walks stop rewrapping a table as `{ kind: "rubber", table }` to call `snapshotFor`, which was a
tell. A rubber's own options survive as a rubber's: `played` and `rubberBefore` are `TableState`'s and
have nowhere to live in `StartMatchOptions`, so that one format is still assembled by hand and every
other goes through `startMatch`, which is what the server calls.

**Two things the harness was hardcoding turned out to be answers it should not have been giving.**
`halfComplete` was false and `winner` null, which is right for a rubber mid-match and wrong for a
mirror at half time or a session at its end; both come off the snapshot now, for the reason the
standing already did — the server decides them, and a harness with its own opinion is testing itself.

**What it buys immediately is the rule no component test can see.** Both panels are `Overlay`s, so a
board's panel stacked on the Score panel looks identical to each of them examined alone; the fault is
visible only as two of them on screen at once. `fieldBoardWalk.test.ts` plays a board out, carries on
to the next — the bar offers no way into the score on the screen that ends a deal, which is itself
worth knowing — opens the score, taps a board, and counts the panels. Checked by restoring the stack:
two of its four fail.

**The remaining gap is stated rather than closed**: `test/revealControls.test.ts` still renders
`PlayPhase` directly, because reaching the reveal's second stage through the harness needs the pad on
screen and the tap sequence to land on a control rather than the table. That is now a smaller job than
it was, and the harness is no longer the thing in the way.

**A board's panel is two tabs, and which seam it is cut on was the whole of the decision.** At a
phone's width the panel is about 590px of content against a cap near 630, and it grows past that as a
board's field fills with people — so it will scroll. **The field** answers *why that percentage* and
**the deal** answers *could I have done better*, and those are asked one at a time.

**A third tab for the auction was proposed and turned down.** It splits the one comparison the panel
exists for: a bridge player reads an auction *against* a holding, and "they bid 4♥ on that?" needs both
on screen at once. Separating what everybody else did from what happened here costs nothing, because
nobody reads those together.

**The header sits above the tabs** rather than in either — the contract, the result, the `vul` and
`honors` tags, the net and the placing are the answer to "what happened", wanted whichever tab is up,
and what makes the two labels mean anything.

`Segmented` is the row of buttons, extracted rather than written a third time: `Choice` wraps it in a
settings row's label and description and the record's You / Everyone switch wraps it in nothing. Real
buttons with `aria-pressed`, which is the rule this app keeps arriving at.

**And the score strip carries a chevron now, which is not a contradiction of its own doc.**
`ContractBar` argues against "adding an icon to it" and that argument is about a separate *control*
taking room from the figures — a chevron takes no decision and is not a second thing to tap. It is the
mark saying the strip is one, which nothing said before: a real `button` with an `aria-label` that did
not look like a button, the same fault the board rows had until they grew one. It is drawn exactly
when `onShowScore` is non-null, so it also answers "is this tappable *here*", which it is not on the
screen that already shows the pad.

**The chevron worked sometimes and a board opened sometimes, and it was one fault wearing two faces.**
Reported from real play exactly that way, which is what made it look like flakiness rather than a
condition. It was a condition: **two places asked the same question and could answer differently.**
`GameBoard` suppressed the Score panel whenever a board was open, and the panel itself declined to
draw when this device had kept nothing of that board — so tapping such a row left the screen with
*neither*. And with nothing drawn there was nothing to close, so the open board stayed set and every
later tap on the score strip did nothing at all. **One dead tap made the score unreachable for the
rest of the sitting.**

Which boards? A **passed-out** one, a board finished by a **claim**, and every board of a session
carried across a **reload** — so it depends on how the sitting went, which is the shape of the report.

Two changes, and the second is the one that matters. The panel **always opens**: the field needs only
a `FieldResult`, which a played board always has, and only the deal is missing — so there is always
something to draw and always something to close. With no deal there are no tabs, and a line says why
rather than leaving an absence a reader has to interpret. And the two conditions became **one value**:
`GameBoard` resolves the board's own `FieldResult` once, and both the suppression and the render read
it, so they cannot disagree. **Suppressing one surface on a condition that another surface answers
separately is a dead screen waiting to happen** — this file now has it as the second bug of the same
evening, after the reveal's tap firing a control *and* continuing.

The end-to-end test drives a **passed-out** board rather than reaching into the hook for the kept map:
it is one of the three real causes, it needs no internals, and it exercises the state a reload leaves.
Checked by restoring the decline — the walk fails, and the component-level case has its anti-vacuity
half in the panel that *does* have a deal.

**The board you just played was the one board reached differently from every other, and now it is
not.** The reveal between deals laid out a traveller with a **"Hands and bidding"** button beneath it,
and that button opened a panel that *starts on the field* — so it promised the deal and landed you on
what was already on screen. Two shapes for one thing, and the wrong one on the screen you see most.

`BoardDetail` is the board — header, tabs, both tabs' content — and it is drawn in both places.
`BoardReview` is reduced to the panel around it, which is all a panel ever was here. The reveal draws
it inline with no chrome at all, so the board just played and a board opened from the score pad are
the same screen.

**Keyed on the board, so a new one opens on the field again.** Which tab you left the last board on is
not a preference; it is where that board's own reading finished.

**The line explaining a traveller moved in with it.** "Everybody here faced the same offers and kept
their own cards" was drawn only between deals, and what it says — that every line faced the same
twenty-six — is what makes a traveller comparable at all, which is as worth knowing on a board from
six deals ago as on the one just played.

**And it sharpened the tap guard's own test rather than costing it one.** `revealControls.test.ts`
used to tap "Hands and bidding" to prove a control inside the reveal does not also continue the deal;
the control there is the tab row now, which is a better case — switching to the deal is something you
do *while* reading the reveal, so a tap that also continued would take the screen away at the exact
moment it was asked for. Still checked by reverting the guard.

**The score is a page too, and a panel that opened a page was the inconsistency.** Reported exactly
that way: the board is a full page you can swipe out of and the score it was opened from is a dialog.
`ScoreOverlay`'s doc defends being reachable *mid-deal* — a part-score decides what you should be
bidding several deals before the auction where it matters — and every word of that survives, because
a page is reached from the same tap. None of it was ever an argument for the table staying visible
behind.

**Where the line now falls**: `BiddingOverlay` and `LastTrickOverlay` stay panels, because they are
what `Overlay` describes — a glance, a few lines, with what you were doing still behind. A scorepad,
or a list of a session's boards, is a page of the same kind as the record screen.

**Making it a page turned up a shipped bug in `useSwipeBack`, which is the part worth keeping.** It
listens on `document`, so *every mounted caller hears the same gesture* — and that was already wrong
before anything deliberately stacked: `HelpOverlay` calls it and **then returns** `ScoringOverlay`,
which calls it too, and hooks do not care what a component returned. Swiping back from Scoring went
back past Help as well, two screens for one gesture. Nobody had reported it because nobody swipes out
of the scoring page much.

**Only the topmost screen answers now, and topmost is decided by first render rather than by
mounting.** The difference is not academic: React runs effects **child-first**, so a page that opens
straight into a sub-page registers the *inner* one first and would hand the gesture to the outer —
which is exactly what the first attempt did, and what its test caught. Render order is the other way
round: a parent renders before its child, and a page opened later renders later, so a token taken on
the first render puts the innermost, newest screen highest in both cases.

The walk drives the **gesture** rather than tapping Back, and that is not incidental: with two pages
mounted there are two Back controls, so a swipe is the only unambiguous way for a test to say which
page it means — and it is the case that used to go back twice. Checked by reverting: four tests fail.

**Your own line in a traveller is marked rather than merely legible.** It was full-weight white
against everybody else's 70%, which makes a row *readable once found* — a different job from making it
**findable**, and finding it is the whole point: a traveller is sorted by score, so your row lands
anywhere among eight, and "where did I come" is the question it exists to answer.

A band behind the row is what a glance catches. `bg-white/8` rather than a colour, because amber means
"it is your move" everywhere on the board and the metals belong to achievements — this is the wash the
app already uses for the row that matters in a list. The weight goes on the two things a reader scans
for, who and how much, rather than on the whole row, which would drag the faint `vul` and `honors`
tags up with it.

**`aria-current` is the mark and the styling hangs off it**, which is worth more than the tidiness: it
is what the attribute means, and it is the only part of this a screen reader can use — it otherwise
has nothing but the word "you" in a column of names. It also gives the test something to assert that
is not a class. `suitInk.test.ts` argues for naming a class rather than an opacity so the number that
tunes it can move; an attribute that carries the *meaning* is one better again, and the whole visual
treatment can change without touching the test.

**The tags are short now — `vul` and `h100` — and getting there settled what a tag is for.** They have to sit three abreast on a row that gives the contract about 164px at a
phone's width and already holds a level, a strain and a result; "vulnerable", "defending" and
"honors +100" wrapped.

**Declaring is marked as well as defending, which is new rather than merely abbreviated.** A lone
`def` is legible only to somebody who knows that its *absence* means the other thing — an unstated
rule the reader has to be told. Two tags that always appear together teach each other on sight, and
that is worth three characters. `null` suppresses both, for a surface with room to name the declarer
outright: the board page says "by Computer" and would otherwise say one thing twice.

**`dec` shipped first and lasted an hour, which is the useful part.** Two three-letter words sharing
their first two letters are told apart by *reading* them — which is the one thing a tag exists not to
need. Flagged as a risk when it went in and reported as one immediately, so the lesson is not that it
was wrong but that the objection was already on the page and shipped anyway. `bid` differs in shape
from the first character, and "bid it" is what a player says about a contract that was theirs.

**`h` is the one abbreviation here that has to be learnt, and this file already argued the other
way** — the two-column `Scorepad` names honors in words precisely because "a dot or an 'h' is cheaper
in width and is a key the reader has to learn". The two are not in conflict: that pad has a column to
put a figure in and prose to label it, where this is a row of tags in which `vul` is already short.
The honest statement of the trade is in `contractTags`: **if `h+100` reads as a key rather than a
fact, it is the tag vocabulary that is wrong rather than that one member of it.** The sign is kept
either way, because a line paid for honors *by the other side* is the case the tag exists for.

**They are chips now, because faint grey words beside a contract are not tags** — `4♥ = vul bid h+100`
read as five things of equal weight rather than a contract with three notes attached. A ground, a
hairline and small caps are what say "this is a label on that": `VUL` is not a word in the sentence,
it is a mark. The provenance note takes the same chip and shortens to `vs person`, because one of
these drawn as prose beside three chips reads as something half-finished.

**Colour was withheld, then asked for again, and spent on exactly one thing.** The objection was
sound and is what shaped the answer: every hue here already means something — amber is "it is your
move", red is "this is a red suit", the metals are achievement tiers, green is a target reached — and
these chips sit inches from real cards on the reveal between deals. A fourth vocabulary would collide
with one of those or be a colour picked for being unused, which is how a palette stops meaning
anything.

**So it is borrowed rather than invented, and only `vul` gets it.** Every bridge scorecard ever
printed draws vulnerability red; that is the player's own language, not a new one. And vulnerability
is the largest multiplier on any figure on the row, which is what earns the loudest mark.

**The tint is on the chip's ground, not its letters**, which is what keeps it clear of the rule red
already has: `text-red-400` means *this is a red suit*, and a red word two characters from a red pip
is precisely the collision the original objection named. A red-grounded badge is not a glyph.

**And exactly one of them is coloured, which is the point of colouring any.** `h100` stays plain:
with both tinted they compete, and the red stops meaning "look at this" and starts meaning "this is a
tag". `test/traveller.test.ts` pins both halves — the ground is red, the letters are not, and honors
carries no red at all.

**The By field takes weight rather than a hue, and for a different reason.** There is nothing to
borrow: bridge has a red for vulnerability and no convention whatever for marking declarer, so any
colour there would be invented. What brightness *can* say without a key is `us` at white/55 against
`them` at white/30, so a glance down the column finds the lines that bought their own contract. It is also on **every** row, and a mark that never varies in whether it appears
must not compete with the ones that do.

**A tag is for what might not apply, and that ruled the role out of being one.** A chip that never
varies in whether it is there is not marking an exception, and three chips of which one is always
present is noise around the two that mean something. Reported exactly that way: it is not really a
tag, since there will always be a bidder or a defender.

So it is a **field**: fixed width, quiet, immediately before the contract, which aligns it down a
column and turns something always-present from repetition into something scannable.

**And it names who bought the contract rather than what this line's player did.** `bid`/`def` shipped
first and said the same thing the long way round — it told you the *role* and left you to work out
who that implied had bid it, so on a board where everybody defends it was a column of `def`
answering a question nobody asked. This is duplicate's own **By** column.

**`us` and `them`, relative to the line rather than to the reader**, and the two attempts it took to
get there are the useful part. Naming the parties outright cannot work: a traveller's rows are named
`you`, `Ada` and **`Computer`**, and the opposition on a Doop board *is* the computer — so a row read
`Computer` in its own column and `opp` beside the contract, both meaning the same machine, with
nothing to say they were the same. Repeating the row's own name instead removed the collision and
stuttered: `you | you 4♠`, which three tests noticed before a person did.

**The pair is what makes "them" safe**, and this file rejected a lone "them" once before for good
reason: `by them` named a different person on every line with nothing saying so, and on somebody
else's row it read as *your* opponent. Two symmetric tokens carry their own frame — whatever `us` is
on a line, `them` is the other one — which is the same argument that paired `bid` with `def` rather
than showing one of them.

**Honors lost their sign, and the trade is worth stating because it is a real loss.** `h100` says a
figure has honors in it, which is the question — honors being the one component a contract cannot
explain. A sign turned a mark into a ledger entry, which is the wrong amount of precision for a chip.
What goes with it: a line paid 100 and a line whose *opponent* was paid 100 now look the same, and
those differ by two hundred. The arithmetic is still recoverable from the contract, the result and
the terms beside it — but not at a glance, and that is the cost.

**And the bidding sits above the hands**, because the auction is what produced the contract and the
holding is what it was made on. The reveal already reads that way round; this was the one surface
where the two were the other way about.

**The red `VUL` badge was already in the app, and "borrowing" it re-invented it.** `SeatLabel` has
drawn one beside a vulnerable player's name since long before any of this — so the traveller's chip,
written an hour earlier and reasoned about at length as *borrowing bridge's convention*, was in fact
a second copy of the app's own, with different values: `bg-red-500/25` on one and `bg-red-400/12`
plus a border on the other. Drifting a few hours after the second was written, and only spotted
because a screenshot of the **draw** screen happened to show the first.

`Chip` is the one badge now. The thing worth keeping is *why* it can be one: **the mark means
"vulnerable" and its subject is whatever it sits beside** — a player on a seat label, a contract on a
traveller row. Those look like two meanings and are the same fact from two sides, which is what
makes sharing it correct rather than merely tidy. Raised as an ambiguity worth settling and settled
that way.

**The lesson is about the reasoning, not the chip.** An argument that carefully justifies a choice
from first principles will not notice that the choice already exists somewhere else in the file tree.
`grep` for the token before writing the paragraph.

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

**The chips are pushed to the right edge rather than trailing the contract, and the measurement is
what chose that over the better answer.** Asked whether they should line up vertically: they should,
and there is no room to do it properly. A board row at 390px leaves roughly **100px** for the
contract, the mark and the chips once `Board 3` (64), the By field (36), the net (~44), the placing
(48), the chevron (14) and five gaps are taken — and `4♥ =` plus `VUL` plus `H100` wants about 115.
**The busiest rows were already wrapping before anything was aligned.** Reserving a slot per chip,
which is the only thing that aligns them exactly, needs ~73px on every row including the ones with
nothing to say, and would leave 27px for the contract.

So the free version: contract and mark on the left, chips flush right. The group's edge lines up down
the column, rows carrying the same chips align exactly, and the chips land beside **the figure they
explain** rather than beside the contract, which needs no explaining. Wrapping moved onto the *group*
so a tight row drops both chips whole to a second line rather than splitting them.

**The traveller is a different shape and mostly did not need it**: its rows are usually the same
contract eight times over, so they aligned by accident, and it has ~40px more to play with having no
board label or chevron. It takes the same treatment for consistency rather than out of need.

**If the list still reads as crowded, the answer is not alignment.** It is dropping the chips from the
list and keeping them on the board page — where there is room — against the argument that put them
there in the first place: the list is exactly where `+110` and `+720` sit in one column with nothing
to explain either. That trade is now measured rather than guessed at.

**And then the row label gave 40px back.** `Board 3` reserved 64px to say five characters that are
identical on all eight rows plus one that is not; `Bd 3` is 24. Bridge's own abbreviation rather
than a bare numeral or a `#`, for the reason a cell says `+2` rather than "made two overtricks" —
this app writes the game's notation. The board's own page and the traveller's caption still say
"Board 3" in full, because they are *naming* the thing rather than labelling a column, and they have
the room.

**Which changed the answer above, and a screenshot of eight finished boards settled it.** Flushing
the group right lines up rows carrying the *same* chips and nothing else: a row with honors alone put
its honors chip somewhere different from a row with both, and a row with neither left a gap of a
third shape. Eight boards of that reads as ragged, which is exactly what it was.

**Three faults, and the chips were the least of them.**

**The net column was sized to its own content.** The chips are flushed against it, so `−50` sat
further right than `+210` and dragged the chips before it along with it. Right-aligned figures only
line up if the box holding them does; it is `w-14` now. This is most of what the screenshot showed,
and no amount of work on the chips themselves could have fixed it.

**A slot is held open for a chip the row has not got**, which is one of the two things it takes — `invisible` rather than removed, so the width comes from the chip itself and nothing has to
know how wide one is, and `aria-hidden`, because a chip that is not there must not be read out as
though it were. `contractTags` returns every possible tag with a `shown` flag for that reason: a
caller cannot reserve what it does not know could exist.

**And the chips needed a column of their own**, which is the other, and the one the first attempt
missed. They were flushed right *inside the contract's box* — so a wide contract pushed them out of
it: `7♣ X −2` is about sixty pixels where `4♥ =` is thirty, and the group wrapped to a second line,
where it aligned with nothing at all. Reserving slots could not help, because what was being
reserved still sat in a box that could run out of room. **A sibling cell cannot be pushed out of its
own row**, so that is what it is now, with the contract taking whatever is left.

**The lesson, since this took three goes: alignment is a property of the box, not of what is in
it.** Flushing right, then reserving slots, were both work on the contents. Both times the thing
that actually moved was the container — first the net column sized to its own figures, then the
contract's box running out of room. `Bd` paying for 40px helped and was not the fix either.

Worth noting for the next test that counts chips: a reserved slot is real DOM, and jsdom computes no
CSS, so `invisible` means nothing to a query. `aria-hidden` is both how a screen reader skips it and
how a test tells the two apart.

**A board's field is withheld until the board has been played, and it is enforced server-side.** It
names the contract and says how it went, which is the largest hint anybody could be handed about a
deal they are about to bid. 404 rather than 403, because a route that says "not yet" has already told
a player something. `test/field.test.ts` checks it as **not asking the second question at all** rather
than as a null return — a version that fetched the rows and then declined to send them would pass a
weaker test and would still have read the answer. Checked by reverting the gate.

**Verified against a real `wrangler dev`, and that is what found the bug reading the code had not.**
`fieldBoardsFor` excluded seeds played in *earlier* sessions and nothing stopped one fetch handing
over **both ends of the same stock** — three seeds came back as six boards, so a session would have
dealt a board and then its mirror image, the second played knowing every card. Fixed with a
`ROW_NUMBER() OVER (PARTITION BY seed)`.

**Within a seed the *shallower* stream wins, and the obvious choice starves the other permanently.**
Taking the deeper side means whoever meets the seed plays it, which excludes the seed from them
entirely, and the next player faces the same choice and makes the same one — so one stream of every
stock would never be played by anybody.

The rest of the probe: 404 before playing, 201 on the report, a generated run retired **through the
route** rather than through hand-written SQL, and each player's own result excluded from what they
are shown — checked from both sides at once, with Ada seeing Computer 240 and Noah 170 while Noah saw
Computer 240 and Ada 420.

**The corpus load exhausted D1's free daily row-read limit, and it was one statement rather than the
volume.** Loading 999 boards is about 18,000 inserted rows, which is nothing. What cost five million
reads was `NUMBER_BOARDS`, the statement that numbers each board by its seed: the first version was a
correlated `COUNT(DISTINCT seed) WHERE other.seed <= this one`, so the plan is a scan of the table with
a **range scan of the seed index per row** — about 2 million rows over 1,998 boards. And it was appended
to *every worker's* boards file, so it ran six times against a growing table.

| | rows read |
| --- | --- |
| modelled, six loads of a growing table | 5,045,450 |
| Cloudflare's `rows_read_24h` | **5,032,772** |
| the free-tier daily limit | 5,000,000 |

**Its own doc comment sold the repetition as a virtue** — "it can be run after any load, or twice, and
gives the same answer". Idempotent it is; quadratic nobody priced. The `UPDATE ... FROM` window-function
form does one pass over the distinct seeds and one index seek per seed — **about 5,000 rows**, checked
as producing identical numbers on all 1,998 rows — and it is now its own file, run once after every part
is loaded.

**The diagnosis is worth more than the fix, because the first guess was wrong.** The obvious suspect was
the app: `ratingsFor` scans the whole `results` table on every Record read and this file has an open
thread saying so. `npx wrangler d1 insights` settles it in one command — the app's top five queries total
**163,371 rows over seven days**, and `ratingsFor` is 7,254 of them. `wrangler d1 info` gives the other
half: **433 read queries** producing five million rows, which can only be a handful of enormous ones. A
quota is an arithmetic question, and both numbers are a command away rather than a guess.

**One number from that run to watch rather than act on**: `fieldBoardsFor` averages **7,075 rows a call**
and grows linearly with the corpus, since it aggregates every board to rank them before the `LIMIT`
applies. Seventeen calls is nothing; ten thousand boards would make it ~35,000 a call.

**Two local-D1 facts that cost an hour and do not announce themselves.** Foreign keys **are** enforced
in local D1. And `wrangler d1 execute --file` does **not** reliably apply statements in the order they
are written — a results insert referencing a board created higher in the same file fails on a foreign
key, while the identical statements run separately succeed. The generator therefore writes two files
and prints the two commands in order.

**Two bugs the engine's own tests found rather than review.** `fieldMarginOf` multiplied by
`Math.sign` on top of `impsFor`, which already carries the sign, so a board lost by 500 came back as
**+11 IMPs** — dead since the move to matchpoints, but the shape is worth keeping: a redundant guard
that is actually a double negation. And a board was committed when the *next* one was dealt, copying
the session's arrangement — which meant the **last** board of a session was never committed, so its
field could never attach and it was the one board that could never be ranked. The commit moved onto
the action that completes the deal.

**Still open, and the first one is a correctness gap rather than a preference.** The generator pins
the bid search to its sample count with no deadline, so an entry is reproducible; the bot you play
carries Championship's `searchBudgetMs: 250`. **Those are not the same opponent**, and §1.8a's central
rule is that they are. Four shapes were costed and none is free: both sides on the shipped deadline
makes the corpus unreproducible and set by whichever machine generated it (and at ~7ms a solve here
against 2.6ms on a phone, *this* machine is the slow one); both sides pinned costs what `bidTiming.ts`
already measured, median 956ms and p90 3,286ms a call, because the cost is hand shape rather than
hardware; a generous finite budget binds on more than one call in ten and so is reproducible only on
the easy hands; turning the search off is worth about 108 rating points the wrong way. The remaining
candidate is a **low** pinned count — eight samples over the two or three strains in contention —
which is bounded without a deadline and is plausibly close to what a phone completes today, since the
shipped bidder does not finish its 25 samples on anybody's device. It wants the testing panel's "Time
a bid search" row run on a real phone before it ships.

**The head-to-head is built, and the probe is what found the bug.** §1.8a makes a Doop board playable
at a table — each seat ranked against its own stream's field, the two percentages compared, which is
ordinary pairs scoring and is what makes two seats holding opposite streams comparable at all. The
Durable Object deals from the corpus now: `pairedStocks` folds the two rows of a seed into one board so
both seats hold opposite streams of the same shuffle, and `#applyField` files both results and folds
both fields in, wrapped so it cannot cost the move.

**Verified against a real `wrangler dev`, two sockets, a whole four-board session.** Format negotiated
as `field`, both seats ranked 4 of 4, and the two placings came back **complementary** — 21% against
79%, then 100% against 0% on an earlier run — which is the property the format rests on and the one
thing no unit test can assert, since it is about two clients rather than one. `winner` came back as the
seat with the higher placing.

**And §1.4 was checked rather than assumed: four seeds crossed for four boards played.** A seed
reconstructs a stock, so the only boards whose seeds may reach a client are the ones already played out
— where both hands are face up anyway. Nothing upcoming leaked.

**What the probe found that reading had not**: `formatFor` computed its board count as "duplicate, or
else zero", so a Doop table asked for **zero** boards, found none, and fell back to a rubber with
nothing erroring anywhere. `boardsAsked` is that ternary as a named function — a field board is one
deal and a replay board is two. **Third time in one day that a conditional reading "this format, or
else nothing" swallowed the new one**, after the two validating readers; the shape is worth recognising
on sight.

Three of the four bugs in that session were in the probe rather than the server, and they are the ones
worth writing down because the next probe will hit them: the message type is `state` and not
`snapshot`, `join` needs `protocol: 1`, and **each socket needs its own `token`** — a seat is held by
token, so two sockets sending none both reclaim seat 0 and the table never fills.

**`game/match.ts` is the abstraction both formats satisfy**, as a tagged union with free functions
rather than a common base — there is no common base. `MatchSummary` is shaped so almost nothing needs
a branch at the call site; only three displays read the union. `SessionPad` is one row a **board**, not
one a deal, since half a board is a score with nothing to compare it to.

**The session pad is a column per side of the stock, and it took the two-game pad's shape to get
there.** It grouped a board's two runs as stacked lines under a board header: everything needed for the
comparison was on screen and the comparison was still *vertical*, which is the arrangement
`Scorepad`'s paired version had already argued its way out of. A column each, a row a board, and each
cell carries the contract, who declared, the result in bridge's notation and your net — so the board's
worth is two adjacent figures added up rather than a third number claiming it.

**The columns are which pass through the boards this was — first play and replay — and that survived
being changed and changed back.** "Replay" names when a deal happened, and for a *cell* that is the one
thing about a pair of runs that does not matter; what a *column* is for is the chronology, because the
gap between the two feet is **how you did meeting a board against how you did when it came back**. That
is the memory advantage §1.8 builds the format around, and it is the one comparison on the pad a player
can act on.

**It was grouped by side of the stock for one release, on an argument that was wrong twice over.** The
case: `board.starter` alternates, so a run-order column holds the first-draw stream on some boards and
the second-draw stream on others; and a control session — two identical players, every board exactly
flat — reads **±2270** split by run against **±70** split by stream. Both facts are true and neither is
a reason. **±70 is not "less wrong", it is a smaller number measuring a different thing** — in a control
that split is *entirely* about which side of these boards was the better one to hold, which is luck
rather than play. And the justification quoted for the change, that the stream split is the comparison
"with the luck already cancelled out", was a claim **this file had already retracted** in the same
breath as making it: what has the luck cancelled is the sum, not the split.

**Reported from real play as the scoring looking off**, which is the sharper symptom: with a stream
column, a board's *replay* sits in column one whenever the opponent started it, so reading down the pad
is no longer chronological and two adjacent rows show runs from opposite passes.

**The lesson is about which document to believe.** `SessionPad`'s own comment said run order; this file
said side of the stock; they had contradicted each other for a release and the code agreed with the
component. Changing the code to match the prose was backwards — **the component is the account with
something at stake**, and a note here that disagrees with it is the thing to fix. Both now say the same
thing, and the engine's stream helpers are deleted rather than left exported and unused.

**And the engine test could not have caught either direction**, which is worth keeping: splitting the
margin by run and splitting it by stream *both* sum to the whole, since both partition the same runs. It
pins an invariant that survives the change, so the grouping is pinned in `test/sessionPad.test.ts`
instead — over a fixture whose two boards are started by different seats, which is what makes the two
groupings disagree at all.

Two things went. The per-board margin, because side by side the sum is a glance and the width buys more
elsewhere. And **"still to come round"**, because an empty cell beside a played one says it without
words — which is the meaning a blank already carries on both pads. That also finally disposes of an
older rule this file used to state, that **open boards are not listed at all** in case a lone first-run
score read as a result: listing them withheld the thing a player most wants after finishing a deal, and
the empty cell is the honest version of the same caution.

**Its fixtures are scored through the engine's own `scoreDeal` rather than hand-built**, which is what
makes the result marks testable at all — and it immediately caught one claiming 3♥ made while its own
`tricksWon` said down six. A hand-built score is a second opinion about scoring, and this pad now
prints one in every cell.

**The columns are gone now, and everything above about them is history.** A Replay row is a board:
its two runs stacked, first play above replay, each in a Doop row's vocabulary (`us`/`them`, contract,
mark, chips, net), and **the board's margin bold at the right edge** — where Doop puts its placing.
The columns argued that two adjacent figures state a sum more plainly than a number claiming it; they
do not, because a pad whose rows end on a verdict is scanned and one whose rows end on raw material is
read. Half-width cells also had no room for vulnerability, which Replay prescribes per board and which
explains more of a figure than anything. The verdict is in IMPs under IMPs, which retired the separate
IMPs column; the per-pass comparison survived as a small line under the session total.

**Both lines are drawn from the first deal and both are labelled, `first` and `replay`** — an unplayed
run says "to come" on the line it will take, so the pad is the session's whole shape from the start.
The board's name went onto a line of its own above its runs, which is what paid for holding both chips'
room on every line: with the number in a column beside them the contract had about thirty pixels and
`+3` clipped to `+`. The labels went through `1st`/`2nd` on the way, which the freed room made
unnecessary — but only with the gaps inside a line tightened, since `3NT XX −5` clipped otherwise.
Checked by rendering the pad to static HTML against the built CSS and screenshotting it in headless
Chrome at 390px, which is quicker than a phone for a question about widths.

**A mirror's pad is the same row now — `PairedBoardRow`, shared by both — and two things are its own.**
Its shape cannot be drawn from the start, because a half runs until somebody wins its game, so the
first half grows a board a deal. And the boards' verdicts sum short of the match by exactly the game
bonuses, which land on a half rather than on any deal: each is ruled under the board that won its
half, and the halves' real totals sit under the match total. A return match keeps the two-column pad
— its earlier game was a different match kept nowhere on this device, so it has nothing to open.

**The hands now come before the bidding on a board's page**, which reverses the order recorded above.
That was reading one deal top to bottom; on a page you flip between runs, an auction one call longer
pushed both hands down and the cards being compared moved under your eye. The variable-length box goes
last, where growing moves nothing.

**And the reveal after a deal draws the board's row in Replay and a mirror, not the deal's breakdown.**
The hands stay — they are the only feedback on 26 draw decisions, and on a first play the only look at
the opponent's — but the table between them had become a restatement of the pad row except for how a
figure divides into contract, overtricks and bonus. The row says the rest and adds the board's other
run beside it, at the moment that comparison is freshest. A rubber keeps the breakdown, since there it
teaches above and below the line; Doop's next stage is already the board itself.

**And in those two formats the reveal is now the whole pause between deals.** A second tap used to
stage the full pad; with the board's row already under the hands that tap bought only the boards
nobody had just played, which the strip's Score button opens whenever wanted. So one tap goes on, and
"Show the match score after each hand" governs Standard and Doop only. **The strip's hold moved with
it**: it held the old score until the pad's stage, which no longer comes, and would have sat on the old
total under a row already showing the new one. `revealShowsBoard` is the one answer both `PlayPhase`
and `GameBoard` read, so the stage and the strip cannot disagree about which formats this is.

**And that one stage draws both hands together above the whole pad, not one board's row.** Asked for
in as many words: every board, plus the hands, with the hands side by side. Yours moves up from the
footer to sit directly under theirs — `GameBoard` withholds the footer for it, so it is drawn once —
and the pad scrolls in its own box below them, opened at the board just played, so the hands stay put.
Both drop the 36px of headroom a playable hand keeps for a raised card (`Hand`'s `headroom`): nobody
can touch these, and that height is four-fifths of a board on the pad. The ordinary reveal keeps it,
since there the face-up rows replace rows that had it and dropping it would shift the screen.

**Doop has the same one screen now**: both hands together, and under them the board just played with
its traveller — the page a second tap used to open. `revealShowsBoard` became `revealTogether`, since
the rule is no longer "shows a board's row" but "the reveal is one screen", and only a rubber keeps two.
The strip's hold releases at that screen in Doop as well, which means a placing can move when the
board's field arrives — on the screen whose traveller explains the move, which is the condition the
hold was written to meet.

**And Doop's one screen is the board page without the hands above it.** Its "deal" tab already lays
out both hands with the bidding, so the hands on top were drawn twice and took the room the traveller
needed. Replay and a mirror keep them, since their pad has no hands of its own.

**And then the hands came off all three, which supersedes the two paragraphs above.** Reported as
looking odd: the deal is over, and its hands are on the board's own page for anyone who wants them. So
the one screen is the pad alone, and `Hand`'s `headroom` option went with the only caller it had. The
trade is real in Replay and a mirror, where a board's page opens only once its second run is played —
a first play's hands are not on screen again until that board comes round, which is the rule doing its
job rather than a gap.

**And a rubber now does the same, which finishes it: every format's reveal is one screen, the pad.**
The rubber's scorepad already splits each deal above and below the line, which was the reason given for
keeping the breakdown there. So the breakdown (`DealResultHeadline`) is deleted, the reveal's second
stage is gone, and with nothing left for it to switch, **"Show the match score after each hand" is gone
too** — a setting that changes nothing is worse than none. A claimed finish, which reaches
`DealComplete` without a reveal, shows its pad the same way rather than staging a breakdown first. The
stored `hb.matchDetail` key is simply never read again.

**The end of a match is an ending, so its main button is "Done".** It was "New session", big and
white, with "Done for now" a link under it — so the natural tap at the end of an hour's play started
another hour, and the title bar still said "Deal complete" over a screen announcing who won. Home's Play
button starts another match in one tap, so offering it here again only made the screen a choice. Two
ways on survive as quiet links because each can only be started from here: **Play again at a table**,
the one way back to the same person without a fresh invite (`GameBoard`'s `rematch`, true only there),
and **Same boards back after a rubber**. With no way home at all, playing again takes the main button.
Half time is not an ending and keeps "Play 2nd half". `test/matchEnd.test.ts` pins each case.

**A Replay session's progress on the strip is a ring a board, after the word "Boards".** It replaced
`Settled (IMPs) 1/4`, a fraction in the same faint grey as the labels around it, reported as not
jumping out. A faint rim before either run, half the rim drawn bold after one, the whole rim once the
board is settled — never filled — in the draw's sky blue, the one colour with no other meaning on that
strip. It took several rounds of mockups: filled circles came first and were liked for the open ring
and the visible half; bars, numbered squares, a deal track and two-part rings were drawn and turned down
for them; the edge-only blue version was then picked from variations on the circles. The label is
there because four rings do not say what they count. **Nothing marks the board on the table** — in
Replay working out which board you are on is the player's job. The figure beside them is labelled
"IMPs" or "Settled".

**What is being played moved from Settings to Home, and the test is not when a setting is read.** All
of them are read once, when a match starts — the useful question is **how often the answer changes**.
The format changes session to session; how hard it plays, which computer and the two dials beside them
are set once and left for months, so they stay put and keep their "takes effect on the next match"
caveat, which is fair for something touched twice a year. Moved rather than copied: a preference in
two places can disagree with itself. `test/homeFormat.test.ts` holds it there, because
`settingsRows.test.ts` structurally cannot — its list is of rows everyone must be able to *reach*, and
a format row in either place satisfies it.

**Mirror — two games on one set of boards — is a format of its own, and it is the hybrid the return
match was pointing at.** A game, then the same boards back with the draw swapped, and the **total wins**. Rubber
scoring, so a line and a part-score and a race to a hundred still mean something; duplicated deals, so
most of the luck of the shuffle cancels. `MatchState` gains a `mirror` kind holding a `TableState`
whose `RubberState.format` is `"game"` — each half really is a single game and is scored as exactly
one, so `matchBonusFor` needs no third answer and no rubber machinery learns anything.

**What makes it a pair lives above the rubber, and everything that reads the standing had to be told.**
A half's `RubberState` is indistinguishable from a single game's, so left alone every screen declares a
winner at half time on a format whose whole point is that the first half decides nothing. `format`
therefore travels to `ContractBar` and `DealComplete` beside the standing: the strip says
**Game 1 of 2**, carries the first game's total into the second, and labels the running figure
*This game* then *Both games*; the deal-complete screen reads `matchComplete` from the session rather
than deriving it, and half time gets a screen that states the first game's total and explicitly does
not call it a result.

**Two silent holes the compiler could not see.** `actOn` and `nextIn` both returned a hard-coded
`{ kind: "rubber", table }` — and a mirror carries a `table` too, so that type-checks perfectly and
demotes a two-game match to an ordinary rubber on its first action. Only a test notices. And the
server's report parser flattened any unrecognised format to `"rubber"` directly under a comment saying
it kept what the client said, which would have recorded every one of these as a rubber and rated it.

**A mirror is playable at a table, and settling the format became a total ordering to get it there.**
`halfFormat` rides on `join` as an optional field, since a client too old to ask reads as the default
the format is for.

**Verified against a real `wrangler dev`, which is the only thing that could say it works.** Two
sockets both asking for a mirror played a full eight-deal match: format `mirror`, half time reached
rather than the match ending at the first game, `previousPoints` carried into the second half, no seed
anywhere in the payload — and **4020 to 4020, recorded with `winner: -1`**, which is the control run
over the wire, since one policy driving both seats means the seat swap is exact and every deal cancels.
The disagreement was checked too: one seat asking for a rubber got an eighteen-deal rubber.

Two things the probe needed that are not obvious. Taking the **first** legal action passes every deal
out, so nobody reaches a hundred and the match never ends — it has to open a real contract, which is
the same dead end `returnMatch.test.ts` hit. And a seat has to send `next-deal` itself; a deal
finishing is not the client carrying on.

**Half time says which half comes next.** The button read "Same deals back", which is true and
describes the cards, where what a player needs there is where they are in the pair — and the panel
above it already says the deals come back with the draw swapped. "Play 2nd half" is the strip's and the
pad's own words, so three surfaces agree. Its test needed a **scored** deal to be reachable at all: a
passed-out deal scores nothing, so it cannot end a half, and the passed-out screen returns before the
half-time panel — a fixture without a score was testing a combination that cannot happen.

**Rated, and what let it in was measuring the objection rather than arguing about it.** It was
excluded for duplicate's reason: the second half is the first half's boards replayed, so the computer
meets every one with perfect recall where a person's is good but not exact, and the size of that gap
was a number nobody had.

`bench/rubber.ts 120 8 format=mirror control nodouble memory` is that number — one bidder against an
exact copy of itself with a board's pairs carried into the replay as the only difference:

| | |
| --- | --- |
| matches won | 53 to 48, **52.5% ± 4.9** |
| from even | **0.5 standard errors** |
| margin | +1 point a match |
| worth | **+17 ± 34 rating points** |
| boards recognised | 43% of deals (425 of 979) |

**Nothing, and the census is what says it is a null rather than a dead control** — 43% is every
replayed deal, so the capability was firing. So no offset and nothing invented: a mirror is rated at
the same anchor as a rubber. The null also disposes of the objection's other half, since if perfect
recall is worth nothing then the gap between perfect and imperfect recall is worth at most that.

**Why it is +157 a session in duplicate and nothing here is not established**, and the difference is
large enough to want an explanation. The plausible mechanism is that duplicate scores a board on the
difference between its two runs, so playing the replay better is exactly what the unit of scoring
measures — where a mirror's halves are games won at a hundred below the line, and thirty points played
better usually changes nobody's race. That is a hypothesis; the measurement is the finding.

Teaching the bench the format needed one thing worth naming: the board key is the app's own
expression. A mirror replays through the *table* rather than through a `DuplicateSession`, so a bench
keying memory off the session alone would have measured a capability the app ships in two formats in
only one of them — and would not have said so.

**It was a copy, with a comment saying the two had to agree, and they did not.** The bench kept its
own `boardKeyOf`; `localSession` had one too, written for both formats, documented as such — and
never called. What the app actually used was `match.kind === "duplicate" ? currentDeal(...).board :
null`, so in a **mirror and in a return match the bot was handed an empty memory on every deal**,
while every number the bench has ever printed about mirror memory came from a bot that had it. The
+17 ± 34 null that justified rating a mirror at the rubber anchor was measured on an opponent nobody
was playing.

`game/boardKey.ts` is now one function that the app, the bench and `test/boardKey.test.ts` all import.
**A comment asserting that two copies agree is not a mechanism**, and this file has recorded the same
shape twice before — the ratings test walking the app's own `DIFFICULTIES` list against the server's
offsets exists because those two live in different workspaces and nothing else makes them meet.

The test pins the property the memory rests on — a board's second run keys the same as its first —
**per format rather than once**, because the three places a board comes round reach it by three
different routes: a session's schedule, a mirror's second half, and a rubber replayed by hand. Only
the first was ever wired up. Two of its four assertions passed against the bug on the first draft,
because two runs of nulls compare equal; they check for null before comparing now. `playSameBoards`'s
own doc comment had been describing the return match's memory as the thing that makes it interesting
for the computer, which was simply untrue for as long as it stood. The census says it is true now: 43%
of deals recognised in a mirror, which is every replayed deal.

**A match played back on an earlier one's boards is still out, and the client had been drawing a
rating line for one.** `repeated` excludes it server-side and always has; `DealComplete` suppressed the
line by *format*, so "Same boards back" showed `1361 → 1384` for a match the walk skips. It reads
`repeated` now, which is the fact rather than a proxy for it.

**It shipped broken for one line, and the shape of that line is the lesson.** `preferredFormat` is a
*validating* reader — it names the formats it accepts and falls back to a rubber for anything else —
and widening `MatchFormat` did not widen it. So choosing Mirror stored `"mirror"`, the reader handed
back `"rubber"`, and the match played was a rubber: it would not end when somebody reached a hundred
below the line, because a rubber takes two games. The row said one thing and the game was another,
with nothing erroring anywhere. **A validating reader is a second definition of a union, and the
compiler does not know they are meant to agree.** `test/preferredFormat.test.ts` closes it in the only
way that lasts: an `as const` list of every format with a type-level assertion that the list covers
the union, so it fails to *compile* the next time one is added, and a round trip through storage for
each.

**Named Mirror, and the alternative is worth recording because it was nearly taken.** "Two games"
described the length rather than the format, and sat oddly beside two real bridge words. The row's
whole recent history is about labels saying what they are — it is captioned *What you're playing*, and
a name has to be an answer to that. It also goes into stored results and onto the record screen, where
a name that is fun once gets read a hundred times. Mirror says the mechanic: the same deals reflected.

**The overrun is accepted rather than engineered away.** The second game runs longer than the first
41% of the time, so about a quarter of it is on fresh boards. Pinning the second half to the first's
length would cancel that and make the two halves strategically different games on the same cards —
one where winning ends things, one where it pays a bonus — which costs more than the luck it removes.

**A rubber can be played back on its own boards, and that is a third thing rather than a
setting.** `returnMatch` in the engine replays the deals of the match just finished, each with the
right to draw first handed to the other player, so you are offered the cards your opponent was
offered. Duplicate's mechanic without duplicate's scoring, offered as **Same boards back** beside
"New rubber" on the match-end screen and nowhere else.

**It got there by rejecting four layouts, and the diagnosis is worth more than any of them.** The
question started as "should the row be scoring by deals rather than three named formats", and every
arrangement of that reads as a form, because splitting the axes turns three things with names into a
pair of coordinates. **The row was being asked to name what you are about to play and to configure
it, and those stopped being the same act the moment the axes came apart.** A return match sidesteps
it: Home does not change at all, and the choice is made at the one moment somebody actually wants
it, which is when they have just played the boards.

**Both objections to rubber-on-duplicate-hands were wrong, and in the same way.** The argument was
that vulnerability has to be prescribed for boards to cancel, and that a rubber's variable length
would leave a board played once. Both are properties of duplicate *scoring*: under rubber scoring a
board is not a scoring unit, so nothing has to cancel and nothing is orphaned. What is genuinely
given up is **cancellation**, which is not the reason meeting a board again is worth doing.

**Each starter is recorded and flipped individually, and deriving it would have been a real bug.**
The tempting version keeps only the seeds and starts the return match with the other player, since
`nextDeal` alternates from there. But it does not alternate unconditionally -- a deal passed out is
redealt by the *same* player -- so the two alternations diverge the first time either rubber passes
one out, and every board after that faces the wrong side. `DealtBoard` costs a number a deal.

**`TableState.dealt` is not on `DealRecord`, and that is the whole reason it is its own field.** The
records cross the wire inside `MatchStanding`, and a seed reconstructs an entire stock order.
`TableState` is never projected.

**Running out is a main path, measured at 43% of pairs.** The return match ends when somebody wins
it, which need not be inside the number of deals the first took, so past the recorded boards it
deals fresh. Even so **82% of a return rubber is on the same boards** (75% at one game), which is
what says the feature works at either length. Both figures are from 400 matches a side.

**The comparison is in the scorepad, and it is read with the seats swapped.** A faint line under each
deal shows what those cards made the first time, taken from the earlier record with the pair
*reversed*, because the return match hands each seat the stream the other faced -- so the figure
belonging under "You" is what the opponent scored on that board before. Reading it unreversed puts a
player beside themselves holding different cards, which compares nothing. Said once at the top of the
pad rather than per row, because a reader who has not been told will read the faint figures as their
own score and conclude the exact opposite of the truth.

**It is a comparison and not a margin**, deliberately. The two runs happened at different standings,
so subtracting them would claim a precision this format does not have. Duplicate is where a board has
a number.

**Duplicate's best test does not transfer, and the replacement is mechanical.** There, two identical
players score a dead heat on every board -- the property that caught vulnerability being assigned to
a seat rather than a position. Here they will not, by design. So `returnMatch.test.ts` pins the
mechanism instead: same seeds, in order, each starter flipped, checked by reverting the flip and
watching two tests fail. Its driver opens the cheapest contract, after two dead ends that would each
have passed vacuously -- taking the first legal action passes every deal out, and taking the last
climbs to seven no-trump, whose penalties score above the line so no game is ever won and the rubber
never completes.

**A match on repeated boards stays out of the rating walk**, on the deals argument rather than the
scoring one: the computer's recall of a board it has played is perfect and a person's is not.
`0011_result_repeated.sql` adds a nullable column where **null means "not repeated" rather than
"unknown"**, since every row written before it could only have been an ordinary match. All three
branches -- 0, 1 and null -- were checked against real local D1 rather than read, because the ratings
test stubs the database and so never sees the `WHERE` clause at all.

**Duplicate results are recorded and deliberately excluded from the rating walk.** Not because they
could not be rated — the computer plays them — but because **the anchor cannot come from a bench**. A
bench plays bot against bot, where *neither* side has cross-deal memory, and a person does; so a bench
measurement describes a game nobody is playing and errs by over-crediting the player, which is the
mistake nobody notices. The bench can give the spread between releases and rungs, since both sides
there are equally memoryless; the single invented number waits for played sessions. Rating a session
against the *rubber* anchor meanwhile would be worse than not rating it.

**Vulnerability was assigned to a player rather than to a position, and the doc comment said it was
not.** `vulnerableFor` read `board.starter` — a fixed seat — so the *same person* was vulnerable on
both runs of a board; and since the replay hands them the second draw, the vulnerable seat sat in a
different position each time and boards on the vulnerable rungs never cancelled. It takes the run now
and resolves against whoever draws first on it.

**What let it survive is worth more than the bug: the control run was passing vacuously.** The plain
driver takes the first legal action, which passes most deals out — and a passed-out deal scores
nothing whether anybody is vulnerable or not, so the control never exercised the thing that was
broken. A second control driven by a policy that *bids* found it immediately, at 800 points on a
three-board session that had to be flat. The old unit test missed it for a related reason: it faked
the mirror by swapping the board's own `starter` instead of asking for the replay, so it tested a
hypothetical rather than the call the game makes. **A control only tests what its driver exercises**,
and this file has now recorded four vacuous tests found by reverting the fix rather than by reading
them.

**A duplicate session shows its own figure and a running points one, and getting there took four
attempts and two reverts.** The report was that there is no clear way of knowing how you are doing
early — no score until both halves are played. **That is literally true under IMPs and only loosely
true under points**, which is the distinction the first three attempts missed: `impsFor` converts a
board's *margin*, an open board has none, so an IMPs session's figure counts closed boards only and
cannot move until a stock repeats. Under `shuffled`, which puts no floor on the gap, that is most of
the first half. Nobody established which scoring was being played before building.

What ships is one row of each: **Settled**, the boards both runs of which are in and the luck
cancelled, and **Points**, the running total in points — real rather than invented, since every deal is
scored in points and only *converted* at the board. The points row is drawn when it says something the
other does not: **always under IMPs**, where the two are different units, and under points only while a
board is open, since there the two are the same quantity and converge exactly when the last one comes
back. Printing one number twice is what kept IMPs to a single row originally, and this is that rule
read from the other side.

**Three attempts that failed, kept because each failed for its own reason.** A *still out* figure
beside Settled, which argued against itself: a board's margin is your net in both runs added, so a
board played once carries the luck of the stream you held, and a large figure there usually means you
are about to hand the good cards back — drawn as a credit it read as money in the bank and was a
warning. Its count was redundant too, since `Settled 1/5` already says four are out. Then replacing
Settled with Points entirely until a board came back, which threw away the fraction — the one thing
saying how far you are from anything being decided. Then a revert to Settled alone, which under IMPs
was **a rename and nothing more**: the net effect of the whole sequence, at that point, was one figure
removed and one relabelled.

**The lesson is the cheap one and it was skipped twice.** The report named a symptom that two formats
produce for different reasons, and the first question — *which scoring were you playing* — was not
asked until after three deploys. `bench/` exists because almost every claim about the bot in this file
was wrong the first time it was measured; the same discipline applies to a report about a screen.

**The score runs now rather than waiting for a board to close.** It totalled closed boards only,
which on a short session left it at nil for most of the way. Summing every deal played agrees with
summing the boards once they are all shut — a board's margin *is* the sum of its two runs read from
one seat — so nothing about the final answer changed, only whether the figure moves while you play
it. It is also the honest reading of what a session is: one signed score a deal, and the total is
their sum.

**Two bugs worth recording, both found by reasoning rather than by playing.** "New session" is wired to
the same call that advances the schedule, and a finished session has none left — so it appended its
last result again, growing a third run onto the last board while `complete` stayed true. Chasing that
found a second in `summarizeDuplicate`, which folded the deal on the table in whenever it was complete:
right everywhere except at the end, where the last deal is committed and then *left* on the table. A
rubber has no equivalent state, because dealing always hands it a fresh deal. The invariant is exact —
`results[i]` describes `schedule[i]`, so "already committed" is `results.length > at`.

**A mirror ends on the three figures the strip carried all match** — Total, then each half, in the
order a player has been reading them the whole time. Above and below the line are dropped there
rather than kept: at the end of a pair they describe the **second half only**, which is a true
statement about a thing nobody is asking about, sitting directly above the total that decides the
match. An ordinary rubber is untouched, because it has no pair for the line figures to be half of.

**A recent match names its format, and a mirror is what exposed the gap.** The row already carried
`matchNoun`, which answers a different question — what to call the thing *while you play it* — and
for a mirror the honest answer there is "match", which is precisely the general word this app uses
for all four. On a list headed "Recent matches" that row said only that it was one. `formatName` is
the format's own name for a label, capitalised because Home's cells are, with `formatPlural` beside
it for a row tallying several; `Record.tsx`'s private copy of the plurals is gone, since two
vocabularies for one thing is how they drift.

**The opponent's name is hoisted out of the head-to-head rows the moment there is more than one.**
It belongs to the opponent rather than to the row, and repeating it per row is what squeezed it: the
first column is about 120px of a 336px screen, and a split opponent's row was carrying a name, a
`cpu` badge *and* a tag reading "mirror matches" — so the name, the one thing there that identifies
anybody, was the part that truncated. It costs a line for an opponent who plays two formats and
gives the whole column to whatever the row is actually distinguishing. An opponent with one format
is unchanged, which fixes the other half of it: a long name was truncating with nothing competing
with it at all.

**A surface that fills the screen says "Back"; a panel floating over what you were doing gets a
cross.** The question is not where you came from, which varies -- Help opens from Home, from Settings
and from the middle of an auction -- but whether the thing you were doing is still on screen behind
it. If it is, you are dismissing something; if it is not, you are going back. By that rule Help and
Settings were the only two wrong: both are `absolute inset-0` over an opaque ground, so they are
screens wearing the word "overlay" in their filenames, and they said "Close" while the record, the
achievements, the account page and the scoring page all said "Back" from the identical position. The
rule is written on `Overlay` itself, which is the component the other half of it belongs to.

**`REQUIREMENTS.md` §1.8 is the rules and §3.6a is where the choice lives**, so the format is
documented where every other rule is rather than only in a working note. The help screen has a
Duplicate section of its own — a format that changes what a deal is *for* is not a rule under
Scoring, and a rubber player can skip a whole heading. And the scoring page's duplicate figures come
from `duplicateBonuses` and `scoreDuplicateDeal` through `scoringFacts.ts`, on the same terms as
every other figure there: `test/scoringPage.test.ts` compares them against the engine directly,
never against the module feeding the page. One figure is stated in words instead — a failed contract
pays "no bonus at all" rather than "0", which reads as English and is guarded by the test asserting
the engine really does return zero.

**A drawn match is a third outcome now, and reading it as a loss was the wrong answer twice.**
`results.winner` is `NOT NULL` and held a seat, so `winner === seat` came out false for *both*
players on a level match — and before that, a drawn match was not recorded at all. Duplicate is what
forced it: a board is flat whenever both of its runs come to the same score, so a short session is
genuinely level a fair fraction of the time, and a match somebody played going missing is the failure
`outbox.ts` exists to prevent. A rubber can tie on exactly equal totals too, and that was silently
unrecorded.

`DRAWN` is a **negative sentinel in the existing column** rather than a migration — the column can
already hold it, and negative keeps it out of the range a seat can take. `outcomeOf` is its own
function because the comparison was wrong inline at four call sites, and a rule about hidden state
should have one testable answer. `drawn` rides on the report as an optional additive field, since
every build the service worker keeps in circulation sends `won` alone.

**And the rating line had to be suppressed for a session, which would otherwise have been a lie on
screen.** Duplicate results are recorded and left out of the rating walk, so the server will never
move the rating for one — a client showing `1361 → 1384` would be inventing a number that never
arrives. Null rather than a guess, for the same reason `botAnchor` returns null: nobody checks a
figure that looks right.

**A table settles the format by a total ordering — mirror, then a rubber or a game, then duplicate —
and the version before it could not serve a queue.** `formatFor` started with one rule: the shorter of
a rubber and a single game wins, because being held in a rubber you did not agree to costs an hour and
being given a game you did not ask for costs nothing. Duplicate is neither shorter nor longer but a
**different game**, so that ordering had nothing to say about it, and it grew a second rule — duplicate
takes both seats, and later mirror too, with anything unagreed falling back to a rubber.

**That rule is right at an invite and wrong in a queue, which is what made it change.** Two people who
know each other can simply agree what to play; two strangers cannot, so "needs both seats" means
somebody asking for a session either waits for a stranger who wants the same thing or is handed a
rubber with nothing saying why. **A rule that leaves somebody waiting is worse here than one that hands
them a neighbouring game**, so the ordering always produces an answer and the queue can pair on arrival
with no format in it at all.

The ordering is not arbitrary. **Duplicate is last** because it is furthest from the game everyone else
came for — a board is a scoring unit, the deals repeat, and being dropped into one unasked is being
dropped into a different evening; so it still takes both seats in practice, since nothing outranks a
seat that did not ask for it. **Mirror is first** because it is the least imposing thing that is not a
rubber: rubber scoring, a line, a part-score, a race to a hundred, over deals that come back once.
**The cost is stated rather than hidden** — somebody who asked for a single game and meets a mirror
gets about twice what they asked for, which is a rubber's own length, so it is one player in one
pairing rather than a category of them.

**How long stayed a separate question and kept the old asymmetry**: the shorter of the two always wins,
and it is read off *both* seats whichever format won, because a client sends every preference it holds
rather than only the one matching its own choice. The session *order* is the one place the both-seats
reasoning still holds, and it says why: back to back, halves and shuffled are three different games
rather than a longer and a shorter one.

**The stored match is read through a migration rather than migrated.** A Durable Object held a bare
`TableState` under the key `table`, and `matchFrom` wraps that as a rubber on read — so a sitting
already under way survives the deploy that introduced this. The old shape stays in storage until the
next save. Same reasoning as `withImpliedTiers` repairing a stored achievement on read: a rubber
somebody is in the middle of is not worth a migration to lose.

**Verified against a real `wrangler dev`, which is the only thing that could say it works.** Two
sockets, both seats asking for duplicate, a whole two-board session played out: format `duplicate`,
four deals, complete, standing `duplicate`, boards 2 closed 2 — and **no seed anywhere in the
payload**. The margin came out 0/0, which is the control run over the wire: one policy driving both
seats means every board is flat. The drawn session was recorded with `winner: -1` in real D1, which is
the `DRAWN` path end to end. And the negotiation was checked both ways — two seats asking duplicate
got duplicate, one asking rubber got a rubber.

Two things that setup will cost the next person an hour if they are not written down: `wrangler dev`
needs **`SESSION_SECRET`** passed as well as `DEV_SIGNIN` or every sign-in throws an HMAC error at
`/api/auth/dev`, and the table socket is **`/api/tables/{code}/ws`** rather than `/socket`.

**Duplicate deals are hand-logged now, and what made it possible is the log admitting it has no
rubber.** `HandLogStanding.rubber` is optional and a session simply omits it — which is not a partial
standing but the whole of the one it was bid at, since what a duplicate call is priced against is
vulnerability and nothing else. Sending a fresh rubber instead would have put a standing that never
existed into stored data, and a bench reading it would price a session's call against it.

`HandLog.format` rides along and is **load-bearing rather than a label**: `bench/hands.ts` reads it
through `objectiveFor` to decide what the bidder was pricing in, because a session's call replayed as
a rubber's is a different decision with the same auction in front of it. It joins the configuration
census for the reason the withdrawn house rule did — a session and a rubber are two games, and a
figure pooling them describes neither. `movedFor` scores a duplicate deal with `scoreDuplicateDeal`
rather than folding it into a rubber, since a session settles where it is played.

Absent means a rubber, so **no migration**: a rubber log stores `format` as null and reads back
correctly, and every deal already in the table is untouched.

**Verified by posting both shapes to a real `wrangler dev` and reading them back**, which is worth
doing here specifically: `outbox.ts` treats a 4xx as *permanent*, so a body the server refuses is a
log lost forever rather than retried. Both came back 201, and the stored rows have
`format: "duplicate"` with no rubber and `format: null` with one.

That probe also turned up a local-setup trap worth naming, because the symptom does not point at the
cause: an unapplied migration makes `/api/hands/log` return **500 with an empty-looking error**, not a
clear failure. `npx wrangler d1 migrations apply honeymoon-bridge --local` is the fix, and it needs
re-running whenever a migration lands rather than only once.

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

**A Doop session's verdict read the *rounded* placing, and now reads the real one.** `points` is
rounded because every screen and every stored row wants a whole number — and `winner` was read off that
same figure, so a session placed at 50.4% was recorded as **drawn**: a decided result thrown away by a
rounding that exists for display.

**It is currently unreachable, and saying so is the point.** A board scores `k/2N`, so against the
seven-result fields the corpus ships today the nearest value above 50% is **57.1%** — the half-point
rounding window is never entered. A session's mean is finer, `sum k/2NB`, but eight boards still only
land on multiples of 0.89%. The window opens once `N × B` passes about a hundred: a fifteen-board
session, or a board whose field has filled up with people. So this is a rule made correct **before the
corpus grows into it**, not a bug anyone has hit — and the test says so by constructing a
hundred-result field on purpose rather than pretending the shipped one would do.

**What this was not is the thing it was raised about.** Ties on a Doop board are ties in the *raw
score* — four runs reaching exactly −810 — and no display precision separates identical numbers. A
board played eight times by one bot on a hand with no decision in it is a **flat board**, which this
file already records as a real thing in duplicate and deliberately keeps. Measured on a real session:
of eight boards, six were unanimous 0% or 100%, and the two with ties tied on exact equality. Tenths of
a percent would have changed nothing on any of them.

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

**There is a rating now, and the computer is what makes it mean anything.** `apps/server/src/ratings.ts`
walks every match ever recorded, in order, as Elo. In a family-sized pool that is normally circular —
Elo conserves points, so two people who only play each other trade the same points back and forth and
the number says nothing the head-to-head record did not. **The bots' ratings are pinned rather than
learned**, so the pool has an anchor that never moves and a person's number becomes "how you do against
a fixed standard", which is comparable between two people who have never played each other.

**Recomputed on every read, never stored.** A rating is only comparable if it comes out of the same
pass as everybody else's, and it is sequential, so it cannot be derived from one account's slice.
Recomputing self-heals: a record reset, a retuned anchor or a corrected timestamp all just come out
right next time, where a column would need a migration and a backfill.

**That made `finished_at` load-bearing.** The robot route used to stamp rows on arrival, which was
harmless until the outbox started retrying — a report delivered days late would sort after games played
since and rewrite the history. The client now sends `finishedAt` and the server takes it inside
`REPORT_WINDOW`, falling back to arrival time outside it, since that number is the client's to choose.

**The anchors are asserted, and the recorded games cannot settle them — this is worth reading before
retuning them.** This account is 6–2 against v1 and 21–2 against v2, which taken at face value makes
v2 the *weaker* opponent; the same period is when the person improved, and with one human there is
nothing to separate the two. `bench/rubber.ts` cannot re-measure it either, because a version is a
snapshot of code and v1's is gone. So the 200-point spacing comes from what was measured when the
change landed (775–225 over a thousand rubbers, a 77.5% score, a 215-point gap), and only the absolute
anchor is invented: v2 at 1200 puts this account's real 31-match history at **1514**, which is where a
competent player should sit. Anchoring the bot at 1500 instead would put the whole family above
average, which reads as flattery.

The number shows in two places. The record screen, above the head-to-head table rather than in it,
because it is the only figure there that is not relative to somebody. And in the game, **under each
name in the standing strip and nowhere else**.

**And it has now gone back to the seat labels, which is the third placement and settles the argument
below rather than contradicting it.** The objection that moved it to the strip was that the labels
were drawn on the play screen only, so the rating was missing through the draw and the auction — most
of a deal. `SeatLabel` is drawn in all three phases now, so that objection no longer applies, and the
strip turned out wrong for a *different* reason: it is the **score**, and a rating is not part of one.
It cannot move during a match, and half of it is a pinned anchor that will never move for anybody — so
among four figures that do change it was two that never would. A rating belongs to a player, and a
seat label is the one thing on the board that is one. Quieter than the name and far quieter than the
turn dot, because it is the most static thing there.

**The original reasoning, kept because the conclusion moved and the argument did not.**

**It sat beside the seat labels first, and that was wrong twice over.** The seat labels only carry it on
the play screen, so it was absent through the draw and the auction — most of a deal — and a figure that
comes and goes invites reading its absence as a change. It was also on the wrong thing: a rating belongs
to a *person*, not to the deal being played, so it goes with the name rather than as a row of the
standing, where it would read as another figure the rubber is made of. Stacked under the name rather than run together with it. Inline was
tried — `Computer (1400)` — and clipped to "Comput… (1400)" even after widening the column, because the
combined string is the problem: on its own line neither half comes near the width. **The emphasis is
inverted from what it first was**, and that is the part worth keeping: the name is a column *label*, read
once and then ignored, where the rating is the figure worth looking at, so the name goes quiet and the
rating carries the weight — while staying below the score figures underneath, which are still what the
strip is for.

**And the match-end screen shows what the match was worth** — `Rating 1361 → 1384 (+23)`. That is the
one moment the number means anything: a rating does not move during a rubber, so on the standing strip
it is inert reference data, and half of it is a *pinned* anchor that will never move for anybody. Elo is
a result of matches, and the result is the event.

Computed on the client rather than waited for, and the two agree by construction. Only one piece is a
*choice* — the step, which the provisional period doubles — so the server sends `rating.step` with the
record and the client supplies nothing but Elo's own expectation. The server stays authoritative and the
next fetch confirms it, so the worst case is a number right a few seconds early rather than one that can
drift. Null whenever any part is unknown, since a rating change is a claim about a specific number.

The compact layout carries it too, as `Rated 1361–1400`, since it has no names to hang it on. Leaving it
out was tried and is wrong for one specific reason: **compact is the always-visible score on a short
phone**, so omitting it hides the number from exactly the devices that cannot reach it anywhere else. `knownRatings()` reads the last fetched value out of `localStorage` rather than requesting
one, because the robot game must work with no network at all; a person's rating does not travel with a
seat, so across a table you see only your own.

**The rating line is the one chart in the app, and it earned that.** Everything else here is text,
dots and one bar, and the reason to cross that threshold is that a rating is the only series in this
project that is not noise: it moves by `K × (result − expected)`, so it is bounded, ordered and evenly
spaced *by match*. A per-match points margin is a random walk — one doubled contract swings it
hundreds — and a line through that would be fiction. Plotted against matches, not time: a rating
changes only when you play, so a time axis is long flat stretches meaning "did not play this week".

**The reference is 1500, and drawing the bot's own anchor there was tried and fails on real numbers.**
The idea was good — a rule at v2's 1200 would read "here is where I passed the computer" — and
this account is 300 clear of it, so including it squashes the whole line into the top fifth and loses
the shape. **A reference has to sit inside the data's range to be worth its space**, so the average is
the rule and the bot's rating is a caption.

The opening stretch is shaded and labelled `SETTLING` rather than trimmed. Everybody starts at 1500 and
the first results move by nearly a whole K, so that stretch ramps whatever the player did; hiding it
would make the line start at an unexplained height, where saying so explains both. And the tick marks
where the bot *version* changed, which is the only vertical event on the chart with a cause — results
either side are not measuring the same opponent.

The history was free: `ratingsFor` already computed every point during its walk and threw them away.
No new query and no schema — only `HISTORY_LENGTH` to bound the payload.

**The chart marked the first release change only, and v3 is what exposed it.** `versionChangeAt`
returned a single index and the render drew a single rule, which was indistinguishable from correct for
as long as anybody's history held one change. The moment v3 shipped, a line spanning v1, v2 and v3 drew
the v1-to-v2 rule and silently dropped the one the player had just created — reported as "I see a v2
indicator but no v3". It returns every change now. **A "the" in a function name is worth suspecting
whenever the thing it names can happen twice.** `test/ratingTrend.test.ts` covers three releases, one
release, none, and a person played between two bots — that last because a null either side of a version
is not a change of opponent worth a rule.

**A rating settles twice as fast for its first ten matches, and the reason is arithmetic rather than
taste.** Everybody starts at 1500 and the strongest bot is anchored at 1400, so a new player's number
begins a hundred points too high. At `K_FACTOR` a break-even run sheds about four points a match, so
that prior survives tens of games — and in a pool playing a handful of rubbers a week, tens of games is
most of a season. **That is structural flattery**: being told you are better than you are by the
arithmetic rather than by a wrong constant, which is the error `ratings.ts` argues against everywhere
else.

Measured against one real nine-match history: a flat K gave 1423 where that player's own results imply
somewhere near 1280, and doubling K for the first ten gave **1361** on identical data. A provisional
period is what chess federations do for exactly this. `PROVISIONAL_MATCHES` is counted **per identity**
rather than per pool, so somebody joining an established family still gets their own settling stretch,
and the chart's shaded band is the same ten — it now marks a fact about the arithmetic rather than a
caution somebody chose.

**What it does not do is make a small sample informative.** Six matches against one opponent is
consistent with a range hundreds of points wide; a bigger K arrives at a point inside that range sooner
without knowing any better which point is right. The stated cost: an early loss moves the number by
about 36 rather than 18, so a new rating is visibly jumpy. That buys a number meaning something after
ten games instead of thirty.

**The trap to state before anyone reads a flat line as a plateau:** because the bot is pinned, the
line converges toward *bot + the player's true gap* and then flattens. That is having found your
level, not having stopped improving, and the only way past it is a stronger opponent — which is what
v3 was for, and what the top of the difficulty ladder is for now.

**There is a leaderboard, and it is the first thing here with no point of view.** Everything on
"Your record" is from the reader's side — a points-for, a win-loss from their seat, their recent
matches, and a button that deletes their history. A board is a list of other people, which is the
distinction `results.ts` already draws in prose for `AnyMatch`. So it is not another section of that
screen: it is a second **view** behind the same door, switched by `You` / `Everyone`, with the `h1`
following the view so the first-person voice stays on the first-person half. Sharing one scroll would
have put a destructive control at the foot of a list that is partly somebody else's.

**The switch beat a fifth button on Home, and the argument was measurable.** Home's secondary row is
four `flex-1` buttons across 336px, so 84px each; a fifth drops them to 64px and wraps "Achievements"
and "How to play" onto a second line. Relabelling one entry from "Your record" to **"Record"** is
shorter than what was there, so every caption stays on one line — and the label had to change anyway,
since half the destination is not yours. The control is `SettingsOverlay`'s own `Choice` vocabulary
rather than new chrome, and it is a real pair of buttons with `aria-pressed`: **a tappable rating
block was the first design and was wrong**, for the reason the opponent rows are real buttons with
`aria-expanded` — a decorated `div` leaves the keyboard and a screen reader with no way to know there
is anywhere to go.

**The rank rides with the record and the rows do not.** `/api/results` has already made the global
walk to produce a rating, so ranking that rating inside it is arithmetic on data in hand — `1514 ·
your rating · 3rd of 9`, which is the one fact about the pool that is about *you*. The board itself
is `GET /api/standings`, fetched only when somebody switches to it, so nobody checking their own
win-loss pays for everybody else's rows. `test/standingsView.test.ts` pins that laziness, because if
it goes the whole argument for a separate route goes with it and nothing else would say so.

**Session-gated, and it is the first surface that shows one player another player's number
unprompted.** The precedent it is measured against is `/api/results/all`, which is playtester-gated
and answers 404 because it is not scoped to the asker; a board is that kind of thing, and shipping it
to everybody is a deliberate widening of what the app discloses rather than an oversight. What it may
not carry is asserted rather than reviewed: no account id and no device token — a token reclaims a
dropped seat, so it is a credential rather than a label — which leaves a display name, a rating and a
count, with *which row is yours* as a boolean.

**Three kinds of row are absent, and each would have been wrong in its own way.** An account with no
name, because a row reading "—" beside a rating is worse than a shorter list. An account that has
never finished a rated match, because an untouched 1500 is a starting value rather than a rating. And
a device token no account has claimed, because that is a browser rather than a player. **The fold is
the part most likely to break**: a person's matches split across their account and every device they
played on before signing in, so a board built off the rating map alone lists them twice — `ratingOf`
already resolves that for the asker and `buildStandings` uses the same function, which is what keeps
a board row agreeing with the number that person reads on their own record.

**Settling ratings are listed apart rather than hidden or ranked.** Everybody starts at 1500, the
strongest bot is anchored at 1400 and K is doubled for ten matches, so one win puts a brand-new
account near 1523 — above a settled player at 1500. Ranking that would be ordering the prior rather
than the players. It is the same choice the rating chart made in shading its opening stretch instead
of trimming it: `PROVISIONAL_MATCHES` is already the server's own line for "settled", and it is sent
with the board rather than copied into the client.

**The computers are on the board, drawn as marks on the scale rather than competitors.** A leaderboard
in a family-sized pool would otherwise say nothing Elo does not conserve away, and the pinned anchors
are the whole reason the ordering means anything — so `pinnedOpponents` puts the newest release on
each of the three rungs in the list, unranked, at 1400/1200/1050. This is where it differs from
`RatingTrend`, which tried the bot's anchor as its reference rule and had to give it up because 1400
sat outside the data's range; in a ranked list it sits inside. A person sorts above a computer on the
same rating, because matching it is not passing it. Superseded releases are left off even though they
are still playable: a board is a scale, not a catalogue, and every release on every rung is nine rows
of reference data in a list holding a handful of people.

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

**Five reports from real play, and the one that mattered was a race nobody could see.** "New session"
did nothing at the end of a Doop sitting, because `nextIn` for a finished field session is a documented
**no-op** — a new one needs boards from the corpus, which is a *fetch* rather than a seed. The session
asks its host now (`onNewSession`), which remounts: starting a session is exactly what a mount of
`RobotGame` is, so a second path setting that state by hand would be a second definition of it.

**And a Doop session was recorded before its fields came back.** §1.8a fetches a board's field *after*
the deal, so at the instant a session completes the last board is still unranked — and the placing is a
**mean over ranked boards**, so the report stored a figure computed from fewer boards than the screen
went on to show. Reported as the screen saying a session was level and no tie appearing on the record.
**Every session in the database predates the fix**, and what they say cannot be recovered: nothing
recorded which boards were ranked at report time.

The gate is a **ref rather than state**, which is the whole of the fix: both effects belong to the same
commit and run in declaration order, so a `useState` flag would be read by the report from *this*
render's closure — still true, and the very race being closed. "Settled" means **done asking**, not "all
ranked": a field may never come back, and a session waiting forever on one that never arrives is worse
than one recorded over the boards that did.

**Two wrong answers were given before that one**, and the shape of both is worth keeping. First, that
ties were simply rare — reasoning from the recorded data without asking whether the recording was
trustworthy, when the report that the *screen* disagreed was the better evidence. Then a float fix that
made things worse: the verdict had been read off `Math.round(placing) === 50`, which discards a real
50.4% result as a draw, so it was changed to an exact `=== 50` — and **about 12% of genuinely level
sessions land on `49.99999999999999`**, so real ties began reading as wins. The verdict no longer
touches the percentage: a board's placing is `scored / (2 × field)`, a rational with a known
denominator, so "level" is those shares summing to exactly one apiece.

**A Doop session is rated now, and the anchor did not have to be invented.** It was excluded while
§1.8a's open question stood — what is beating a *field* worth? The answer is in the format's own
construction: the field is the corpus bidder's own runs, so **placing above 50% is beating that
bidder**, which is the fixed opposition the format specifies and whose anchor already exists. It is
arguably a *better* measure than a rubber, since the deal cancels where a rubber carries the luck of the
shuffle — and is deliberately not credited as one, taking duplicate's per-board weight rather than a
second invented constant.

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

- **Turn clock.** None in v1. Revisit if the 26-turn draw phase drags.

- **The Record screen is slow, and `ratingsFor` is why.** `GET /api/results` calls it on every
  read, and it scans the *entire* `results` table system-wide with no account filter — `ratingsFor`
  cannot be scoped, since a rating is only comparable if it comes out of the same sequential pass as
  everybody else's. There is no index on `finished_at`, the sort column, or on `repeated`, the filter
  column added in migration 0011, so D1 likely does a full scan plus an unindexed sort on a query
  whose cost grows with every match anyone in the pool ever plays. Achievements does not share this
  path — `GET /api/achievements` is two small account-indexed lookups — so it is specifically Record
  that will keep getting slower. Two candidate fixes, neither built: index `finished_at`/`repeated` to
  speed the scan itself, or cache the walk for a short TTL and accept slightly-stale ratings. Measure
  the real row count and query time with `wrangler d1 execute --remote` before picking one.

### Deploying: the app and the server ship together

**`npm run deploy --workspace @hb/web` and `npm run deploy --workspace @hb/server` are one release,
and nothing enforces it.** The engine is shared source bundled into both, so a change to
`packages/engine` changes what each end expects — and the wire carries no version, so a mismatch is
not refused anywhere. It just misbehaves.

This has already happened once and cost an afternoon of looking in the wrong place. `apps/web` was
deployed from a commit that added the open discard; `apps/server` was not. Nothing errored on either
side that anybody could see. What actually happened:

- `draw-decide` had changed from `{ keep: boolean }` to `{ take: "first" | "second" | "discard" }`,
  so the client's choice arrived as a field the deployed server did not read. `undefined` is falsy,
  so **every draw turn of every networked deal was silently treated as a reject** — the player's
  taps did nothing, and the hands were still thirteen cards, so nothing looked wrong.
- `PlayerView` had gained `rules`, and `legalActionsForView` reads `view.rules.openDiscard` — so a
  current client throws a `TypeError` on its first draw turn against an older server.
- `DrawReveal.discarded` had gone from `Card | null` to `readonly Card[]`, and `drawPlayout` reads
  `.length` — so the same client throws again on the opponent's first turn.

**Withdrawing that rule is the same hazard in reverse, and it has not been deployed yet.** `PlayerView`
has *lost* `rules` and `discardTop`, and `DrawTake` no longer has `"discard"` — so an older client
against a current server reads `view.rules.openDiscard` off `undefined` and throws on its first draw
turn, exactly as before with the two ends swapped. `DrawReveal.discarded` was deliberately left a
`readonly Card[]` rather than shrunk back to a single card, which removes one of the three failure
modes above from this deploy but not the other two. Ship both ends together.

**Never request a new hashed asset through the custom domain until a cache-buster has proved the
origin has it.** Pages answers an unpropagated `/assets/*` with the SPA fallback — `index.html`, under
`Cache-Control: immutable, max-age=31536000` — so one curl poisons that path for a year. I have done
this twice, and the second time was worse than the first because I had convinced myself of a wrong
safety check: **`index.html` on the domain already naming the asset does not mean the asset has
propagated.** It named it, the asset path still returned HTML, and the request I made to "verify"
cached that HTML under the exact URL every visitor was about to load. The app was broken until the
next deploy.

**That order was followed on the next deploy and it happened anyway, so it is not the rule.** Alias
returned JS, `?v=` returned JS, the plain path returned `text/html` — and `cf-cache-status: HIT` with a
`last-modified` matching that very request says the request itself created the cache entry. **`?v=` and
the plain path are different cache keys**, so the buster proving the origin has the file proves nothing
about what the plain path will get; the window is between the upload finishing and the *custom domain*
switching to the new deployment, and a request landing inside it caches the fallback for a year.

The rule that actually held, on the recovery deploy: **wait until the domain's own `index.html` names
the new hash before requesting any plain asset path.** Polled with a buster, six times ten seconds
apart; the plain path then came back `application/javascript` with `cf-cache-status: MISS`. Note this
contradicts the older lesson above — that index naming the asset is not proof — so neither check is
sufficient alone and the honest summary is that **every plain-path request from the CLI is a gamble,
and the only reason to take it is to confirm a recovery.**

**And it was lost a third time by ignoring that sentence.** A routine deploy probed the plain path the
moment the domain's index named the new hash — first try — and cached the shell for a year, breaking
the site until a rebuild orphaned it. The recovery deploy waited **90 seconds** after the index named
the hash before its one plain request, and came back clean. So the routine check stops at the alias
and a `?v=` buster on the domain; the plain path is requested only to confirm a recovery, and only
after that wait.

**The real fault is in `_headers` and it is structural.** `/assets/*` carries
`max-age=31536000, immutable`, and Pages matches header rules **by path**, so the SPA fallback served
for a *missing* `/assets/*` file inherits a one-year immutable cache. A transient miss is therefore
permanent. The fix worth testing is a `_redirects` rule making an unknown `/assets/*` **404 instead of
falling back to the shell** — a hashed asset that does not exist is not a route and should never render
the app. It is untested because getting Pages' precedence wrong would break every asset request, and it
should be proved on a *preview* branch deploy before it goes near `main`.

Recovery is unchanged and it works: rebuild — the build stamp changes, so the content hash changes —
and redeploy, which orphans the poisoned path.

The order that is actually safe: deploy, verify on the `*.pages.dev` alias, then probe the domain
with `?v=<timestamp>` and check `content-type`, and only then touch the plain path. Recovery is a
rebuild — the build stamp changes, so the content hash changes — and a redeploy, which orphans the
poisoned path.

Diagnosing this by reading the code was slow and diagnosing it by comparing timestamps was instant:
`npx wrangler deployments list` in `apps/server` against `npx wrangler pages deployment list
--project-name=honeymoon-bridge` in `apps/web`, then `git log --since=<the older one> -- packages/`.
**If anything in `packages/` landed between the two deploys, stop looking for a bug and deploy.**

The general shape, worth keeping: a networked bug report that the same code cannot reproduce locally
is a question about *what is deployed* before it is a question about the code. The rules engine and
the board were both exonerated here by tests that were written to accuse them.

### Testing on a phone

Development is Windows + desktop Chrome with the DevTools device toolbar; two-player testing uses a
normal window plus an incognito window, since separate `localStorage` means separate seats. Chrome
cannot verify WebKit behavior (safe-area insets, `dvh` viewport, PWA install, background socket
drops) — `REQUIREMENTS.md` §3.6 covers what needs a real iPhone and when.

A local `wrangler dev` needs two things that are not in the repo: `SESSION_SECRET`, without which
sign-in throws, and `DEV_SIGNIN`, which the `dev` script already passes. There is no `.dev.vars`, so
`npm run dev --workspace @hb/server` alone cannot seat anybody — and neither can it before
`npx wrangler d1 migrations apply honeymoon-bridge --local` has been run, since a table needs an
account and an account needs the schema. Both are one-time setup that looks like a bug the first time.

**The Durable Object is exercised against a real `wrangler dev`, and driving it takes twenty lines.**
Two `WebSocket`s, `/api/auth/dev` for a session apiece, `/api/auth/name` (a seat is refused without
one), `POST /api/tables` for a code, then `legalActionsForView` off each seat's own snapshot to pick
the next action. Worth writing again whenever a networked report needs the server ruled in or out:
it plays a full 26-turn draw, an auction and 13 tricks in about a second.

### Considering an iOS app

A working plan exists for wrapping the PWA in Capacitor rather than rewriting the client in Swift.
The case for staying in a webview rested on one claim taken from memory rather than measured: that
`WKWebView` gets JavaScriptCore's JIT because it runs in a separate entitled process, while a bare
`JSContext` inside an ordinary Swift host is interpreter-only. That mattered because the solver is
the workload the bot's whole strength sits on, at 25–60 solves a card.

**Measured directly on this Mac, with nothing but `swiftc` — no Xcode.app required.** Two throwaway
harnesses ran the identical bundled `solver.ts` against five real deals (drawn out through the actual
heuristic bot, full thirteen cards each, nothing played — the documented worst case) on a bare
`JSContext` and on a headless `WKWebView`, both timed with `Date.now()` inside the JS so the clock and
the warm-up are identical on both sides. Bare `JSContext` averaged **28.4ms a solve**; `WKWebView`
averaged **3.5ms** — an **eightfold** difference, consistent across three runs each and across every
hand shape tried (the slowest deal was 62ms bare against 7.5ms in the webview; the fastest was 11ms
against 1.2ms).

**The claim holds, and it strengthens the recommendation rather than merely confirming a detail.**
Moving the engine out of a webview and into a bare Swift host would cost roughly 8× on the one thing
this project's strength is built on, before even counting the cost of losing every bench in `bench/`.
Porting the solver *alone* to Swift — the escape hatch the plan leaves open if compute ever becomes
binding — would have to claw back that eightfold loss before it broke even, which is a steeper bar
than the plan assumed when it proposed that as a cheap fallback.
