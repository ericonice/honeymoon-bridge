# Tables, accounts and ratings

The networked game and everything server-side: the Durable Object table and its protocol, accounts and sign-in, the outbox that keeps a finished match from being lost, the rating walk and the leaderboard. Read before changing `apps/server`, `packages/protocol`, or anything that reports to them.

It was moved here from `CLAUDE.md`, which had grown to some 5,000 lines, and is kept verbatim in the order it was written — so "this file" in the text means `CLAUDE.md`, and a later paragraph can supersede an earlier one. When a finding changes, add it here (or to the code's own doc comment, if it is about one piece of code) rather than to `CLAUDE.md`.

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

**Found on a real device, and fixed.** A sign-in link cannot reach an installed PWA on iOS. The
home-screen app has its own storage, Mail opens links in Safari, and a link works once — so tapping
it signs Safari in, leaves the app untouched, and burns the credential. Sign-in is therefore a
**typed code** now, with the link demoted to a convenience and omitted entirely when the request
comes from a standalone app. The code is six characters of the invite alphabet, looked up by
address *and* code, with five attempts before the outstanding codes for that address are burned.

The general lesson is worth more than the bug: anything that leaves the app and comes back cannot
be assumed to come back to the same app, and desktop Chrome will insist that it does.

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
