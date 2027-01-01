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

Everything `bench/` has found — and the flags each bench takes — is in `docs/bot.md`. **Piping a
bench through `grep` or `tail` re-buffers stdout and hides its progress until the end**, which makes a
working run and a wedged one look identical.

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

## Where the history lives

This file is the guide. The record — every decision, reversal, measurement and the reasoning behind
each — is in `docs/`, split by subject and kept verbatim. Read the one that matches the work **before**
starting it: most changes here have been tried, measured or rejected before, and the reason is written
down.

| Read | Before touching |
| --- | --- |
| `docs/bot.md` | the computer opponent, `apps/web/src/bot/`, `apps/web/bench/`, a release, a difficulty rung, a rating anchor |
| `docs/formats.md` | Replay, Doop, mirror or the return match; the session and mirror pads; a board's page; the field corpus |
| `docs/screens.md` | any shared screen: the frame, the draw screen, the trick rings, help, achievements, the record, Home, Settings |
| `docs/server.md` | `apps/server`, `packages/protocol`, accounts and sign-in, the outbox, ratings, the leaderboard |
| `docs/deploy.md` | **every deploy** — the asset-cache hazard has broken the live site more than once |

When a finding changes, add it to the matching doc — or to the code's own doc comment, if it is about
one piece of code — not here. This file changes only when the guide itself does.

## Lessons that keep recurring

Each of these was learnt more than once; the docs have the cases.

- **Measure in the currency the game is settled in.** Card play in tricks against par, bidding over
  whole rubbers, a mirror on matches won, Doop on placings. An instrument that is right about its own
  question has repeatedly been wrong about the game's.
- **When a change that should work measures as nothing, suspect the instrument first** — and before
  measuring what a setting is worth, measure that it does anything.
- **Every bench and every format needs a control that must come out exactly even**, and a control only
  tests what its driver exercises: one that passes every deal out tests nothing about scoring.
- **Check a test by reverting the fix.** Many tests here passed against the bug the first time.
  Anti-vacuity halves — asserting the case under test was actually reached — are the cheap guard.
- **A list or union widened in one place is not widened everywhere.** Validating readers, format
  orderings and "this format, or else nothing" conditionals have each swallowed a new format silently;
  type-level coverage checks are how the survivors are held.
- **Two places answering one question will drift.** Resolve it once and hand both the answer.
- **A field added to something a Durable Object persists is a migration**, whether or not anybody writes
  one — repair on read.
- **A missing asset must never be cacheable.** It broke the live site three times, until
  `apps/web/functions/assets/[[path]].ts` made a miss a `no-store` 404; see `docs/deploy.md` before
  touching it or `public/_headers`.
- **The component is the account with something at stake.** When a note in `docs/` disagrees with the
  code's own doc comment, fix the note.

## Status

The rules engine is complete and headless. The web app plays every format against the computer —
rubber, single game, mirror, Replay and Doop — with a solver-backed bot at three difficulty rungs and
two playable releases (v2, v3 current). Networked play runs through a Cloudflare Durable Object per
table, gated on an account. Matches report through an outbox to the server, which keeps the record, an
Elo-style rating anchored on the bot, a leaderboard and achievements. The live app is
`honeymoon-bridge.ericonice.com`, with an iOS wrapper synced from the same build.

Open questions and known gaps are listed at the end of `docs/bot.md` ("Open threads").
