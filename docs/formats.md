# Replay, Doop, mirror and the return match

The formats beyond a plain rubber: how each is built on the engine, how its boards are dealt, scored, remembered and shown — the session and mirror pads, a board's page, the traveller, the field corpus. Read before changing any of those formats or the screens that draw them.

It was moved here from `CLAUDE.md`, which had grown to some 5,000 lines, and is kept verbatim in the order it was written — so "this file" in the text means `CLAUDE.md`, and a later paragraph can supersede an earlier one. When a finding changes, add it here (or to the code's own doc comment, if it is about one piece of code) rather than to `CLAUDE.md`.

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
button starts another match in one tap, so for a while playing again was offered only at a table. **It is
offered everywhere now, as "Rematch"**, an outlined button under Done: the trip through Home to ask for
the match just played was one nobody wanted. **Same boards back after a rubber** stays a quiet link. With
no way home at all, playing again takes the main button. Half time is not an ending and keeps "Play 2nd
half". `test/matchEnd.test.ts` pins each case.

**A rematch keeps the finished match's settings because `nextIn` reads them off the match**, and the
computer's release and rung are pinned for the life of the hook — so neither re-reads Settings. Doop is
the exception both hosts have to handle, since its boards are fetched: the browser remounts, and **files
the session's result first**, or a tap quicker than the last board's field would resume the finished
session from storage; the server picks new stocks the way it picked the first (`#matchAfter`), where it
used to call `nextIn` and leave both players on the finished session. `test/rematch.test.ts` has the
browser's half.

**A Replay session's progress on the strip is a ring a board, after the word "Boards".** It replaced
`Settled (IMPs) 1/4`, a fraction in the same faint grey as the labels around it, reported as not
jumping out. A faint rim before either run, half the rim drawn bold after one, the whole rim once the
board is settled — never filled — in the draw's sky blue, the one colour with no other meaning on that
strip. It went to white for one release and came back once the glow on the run just played was
removed: that glow, not the blue, was what read badly. **Then the rings grew and took their board numbers**: each fills
the row's spare width up to 30px and they spread across what is left, with the board's number inside,
so a ring on the strip matches a row on the pad. The compact strip keeps them small on its one line.
**Spread across the row they read as scattered**, so they were packed close instead and given the
strip's height: close to the IMPs and Points lines stacked beside them (36px at first, then brought down
to 30px), shrinking only when a session has too many boards to fit. **Then filled, and smaller**:
picked from mockups of five fills, a settled board is a solid blue disc with its number in the strip's
navy and a board played once has its left half washed blue, at 22px — the size the 8-board mockup drew.
Turned down beside it: a softer fill, a fill for settled boards only, and one filling from the bottom.
**The figures beside them became a small table with IMPs as the headline.** Drawn as two right-aligned
strings, each label sat where its number's width put it, so "IMPs" and "Points" never lined up, and the
two were the same size in nearly the same grey although IMPs is the session's result and Points settles
nothing. Labels now share a column and numbers right-align in another; the settled figure is 18px bold
white, Points 12px and dim. The same goes for "Settled" in a points-scored session. **A mirror's strip had the
same fault and got the same answer**: it was already a two-column table, but Total — what the pair is
settled on — sat at the size of the two halves that only say where it came from. Total is 18px bold
now, the halves quieter; Part score is unchanged under its rule. A plain rubber's rows are untouched. It took several rounds of mockups: filled circles came first and were liked for the open ring
and the visible half; bars, numbered squares, a deal track and two-part rings were drawn and turned down
for them; the edge-only blue version was then picked from variations on the circles. The label is
there because four rings do not say what they count. **Nothing marks the board on the table** — in
Replay working out which board you are on is the player's job. The figure beside them is labelled
"IMPs" or "Settled".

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
