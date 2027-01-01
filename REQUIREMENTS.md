# Honeymoon Bridge — Requirements

A two-player contract bridge variant, playable in a phone browser. Two versions: a
single-player game against a computer opponent, and a live two-device game over a network.

Status: both versions are built and deployed. This document stays the source of truth for the
rules and the product decisions, and records why as well as what — several of the decisions are
deliberate and counter-intuitive, and a few have been reversed with the reasoning kept rather than
tidied away. Open questions are collected at the end.

---

## 1. The Game

This is a house variant. It is not the classic "draw" honeymoon bridge, and it is not
semi-exposed honeymoon bridge. The distinguishing feature is the draw phase: each player
sees 26 cards but keeps only 13, and half the deck never enters play at all.

### 1.1 Setup

- One standard 52-card deck, shuffled, placed face down as a single stock.
- No dummy, no partners. Each player is a side unto themselves.
- One player has the right to draw first. This alternates from deal to deal, functioning
  as the deal rotation.

### 1.2 Draw Phase

Players strictly alternate turns. A turn always consumes exactly two cards from the stock
and adds exactly one card to the player's hand:

1. The player draws card 1 and looks at it.
2. The player commits to one of two choices, **before seeing card 2**:
   - **Keep card 1.** Card 2 is then drawn, looked at, and discarded.
   - **Reject card 1.** Card 1 is discarded and card 2 is taken sight-unseen into the hand.
3. Turn ends.

The decision is sequential and committing — rejecting card 1 is a genuine gamble on an
unknown card. This is the central tension of the phase.

The phase runs 26 turns (13 per player) and consumes the deck exactly. Both players finish
with 13 cards. The 26 discarded cards are out of play for the rest of the deal.

There are no variants of this phase. There was one — the open discard, withdrawn; §3.6b says why.

### 1.3 The Draw Screen

The draw phase is 26 turns of the same decision, so the screen it happens on carries most of the
game's feel. What follows is a layout requirement, not a styling one — each element earns its place
by making a rule visible.

Top to bottom: **the opponent's hand** as a face-down row that grows a card a turn, with their name,
turn state and what they last did on one line beneath it; **the stock and the discard pile** across
the middle, each at full card size with its count printed across it; **the cards this turn offers
you**, of which you take one; **your own hand** along the bottom, visible at all times, because every
draw is judged against what you already hold.

**The opponent's name used to be on screen twice in adjacent bands** — once as a seat label, once as
the subject of the sentence under it. The label now keeps what a sentence cannot say, whose turn it is
and whether they are vulnerable, and the sentence finishes it as a clause.

**Both players get a row of thirteen dots, and a spent one says which card that turn took.** The
row began as a progress bar for your own turns and that is the smaller half of what it can be. The
choice a turn makes is public — the opponent sees what you took, never the cards — so thirteen dots
are a record of how somebody has been playing the draw rather than only how far through it they are.
Colour carries it, because shape is already spoken for: filled is a turn spent and hollow a turn
still ahead, and "how many are left" has to stay readable at a glance. Blue for the face-up card and
purple for the unseen gamble — the distinction that matters being *how much was known at the moment
of the decision*, which is the whole of what this phase asks. Amber is not available for any of them: this screen spends amber on one idea
only, "it is your move", and the dot for the turn being decided is one of the three places it says
so. The opponent's track therefore has no amber dot; their own seat label is what says the turn is
theirs. The rows sit mirrored — hand, dots, name on their side; name, dots, hand on yours — and the
help screen carries the one sentence that names the colours.

**Shrinking the piles to buy that height back does not work, and was tried.** A compact strip — a
small stack with the number beside it — reclaims about 120px for the choices below, on the reasoning
that the deck's count is derivable from the turn track and the opponent's hand row anyway. It reads
worse: the count printed across the card is the thing you actually look at, and at a third the size
there is nowhere to print it. The piles stay full size.

**The choice is those two cards, not a pair of buttons.** It was keep and reject as two full-width
buttons, which stated the rule correctly and left the player to translate it: *reject* is a word
that has to be turned back into "and take an unknown card instead" every single time it is read. A
turn spends two cards and yields one, so what is actually being decided is **which of the two goes
into the hand** — one that can be seen and one that cannot. Two cards side by side, one face up and
one face down, is that sentence as a picture. Tapping the face-up card keeps it; tapping the
face-down card takes it sight-unseen. Nothing needs translating, and the gamble looks like a gamble
instead of being described as one.

The cost is a smaller target than a full-width button, on a decision that is final and has no
confirmation step, and it is paid rather than dodged: the pair is drawn at the largest card size in
the app, each card's tappable area is padded past its edges, and each is labeled underneath with
what taking it does. The face-down card is kept clear of the stock, which is the other face-down
thing on the screen and must never be what a thumb finds first.

**The pair is yours, and only ever yours.** A single shared pair whose ownership followed the turn
was tried first, on the reasoning that the opponent is visibly taking the same decision you take.
With the computer's cards showing it read instead as a card of theirs turning up in your slot, told
apart from your own by nothing but a colored outline — and in a card game *position* is what says
whose a card is, so position was saying nothing. **The computer gets a pair of its own**, under its
own hand, and yours stops being lent out.

Theirs appears only while its cards are being shown, and is drawn smaller than yours. Both follow
from the same fact: it is an aid to watching the computer rather than a part of the game, so
reserving a strip of a phone screen for two unreadable face-down cards would charge every deal
anybody plays for it. The difference in size is not decoration either — it says whose pair is whose
a second time, in the way that survives being glanced at.

The stock shows its remaining count and visibly thins as it empties. The discard pile does the
reverse. Both are the same information as the number printed on them; the phase is *about* the deck
running down two cards a turn, and a number alone does not convey it.

**A hand is laid out spades, hearts, clubs, diamonds** — here and in every other phase. That is not
the bidding order, which runs clubs up to spades; it is chosen so the suits alternate black and red.
Cards overlap in a fan, so all that shows of most of them is a narrow strip down the left, and in
bidding order the join between diamonds and hearts is two red strips against each other and
vanishes. Within a suit, high cards first.

**Your own resolved turn is animated as the movement of two cards**, because where those two cards
go is the rule: one arrives in your hand and one in the discard, and which went where is exactly
what you just chose. Both leave from the pair rather than from the stock — they are already on the
table, so the animation is that pair resolving rather than two cards arriving from somewhere else.

- **The opponent's turn is not animated, unless their cards are showing.** It was, once, with a
  beat first so their card 1 could be told from card 2 — the reasoning being that destinations
  carry the choice. In the hand it read as ceremony. Their hand grows by one either way, the deck
  drops by two, and a line of text says what they did in words; two face-down cards traveling added
  none of that and cost about a second on each of their thirteen turns, on the phase whose pacing was
  the longest-running open question here. It is now a pause long enough to register, with something visibly
  moving so the game does not look stopped.

  **With the setting that shows the robot's cards turned on, their turn plays out exactly as yours
  does.** This is the same test rather than a hole in it: the animation was cut because it carried
  no information, not because motion is bad. With their cards visible it carries plenty — card 1 is
  face up in the pair, card 2 stays hidden until they commit just as yours does, and watching which
  one they took is watching the decision instead of being told the result afterwards. Motion that
  carries information earns its second back, and somebody who turned that setting on turned it on
  to watch. The commentary line goes back to naming the choice rather than the two cards, which are
  now on the screen anyway.
- **The player's own turn keeps its animation**, because it is doing work nothing else does: it is
  what shows you card 2 on a keep, which the rules require.
- **Both of your own cards are shown face up**, and on a keep, card 2 turns over in place and is
  held long enough to read before it goes to the discard. This is required, not decorative: §1.4
  has you look at both cards on every turn, and the 13 cards you keep plus the 13 you throw away
  are the 26 you are entitled to have seen. A UI that skips card 2 silently deletes half of what
  you are supposed to be remembering.
- **Neither seat's card 1 is turned over until the board is still.** The rules engine hands a player
  card 1 the instant the other's turn resolves, but that turn is still playing out on screen.
  Showing it early steps on the animation and invites a decision taken while you are still being
  told what just happened. Yours stays face down, and neither of your cards can be tapped, until
  the table settles.

  **The computer's card 1 obeys the same rule**, and the first build of its pair broke it: its card
  turned face up the moment you tapped, so the card you were about to read appeared over the top of
  your own two still travelling to your hand and the discard. It follows that the computer also
  waits a beat longer than the animation before it moves — a card that turns over and leaves in the
  same instant was never shown at all, and showing it is the entire reason its pair is on the table.
- **The card that just entered your hand is marked** until the next one replaces it. The hand is
  displayed sorted, so a card taken sight-unseen slots in among twelve others with nothing to say
  it just arrived. The mark does not move the card out of the row — a card that jumps forward
  reads as selected, which is a different idea. This shows nothing that is not already on screen.
- **The reveal is never re-viewable.** It plays once, at the moment of the turn, and cannot be
  replayed, scrubbed or scrolled back to. Recalling it is the player's problem — that is the point.

### 1.3a Learning the Draw

The auction and the play are ordinary bridge, and the one surprise in either — a single pass closing
the auction — is stated on the screen where it happens. **The draw is the part of this game that
exists nowhere else, so it is the only part with a walkthrough.**

**A tour, then two notes — because naming the screen and teaching the rules are different jobs.**

The **tour** runs on the first turn: four spotlight steps, everything dimmed but one region at a time,
naming the opponent's hand, the two piles, the cards on offer, and the hand you are building. It
exists because roughly half the draw screen carries no label at all. The two cards do say "Face up"
and "Unseen" — but the row of face-down cards along the top does not say whose it is, the piles do
not say why they matter, and the row of dots above your own name, which is your
thirteen turns, says nothing whatever on its own. A tour is exactly the right instrument for that and
the wrong one for anything else.

The **notes** then land on the second and third turns, each about something that has just happened:
what became of the card you threw, and that half the deck never appears. They are notes rather than
tour steps precisely because there is nothing to point at — "the card you threw is gone" is a fact
about a place on the screen that deliberately does not exist.

**Not a carousel before the board.** A slideshow shown before anybody has seen a table is forgotten by
the time it matters: the draw is twenty-six repetitions of one decision, and somebody who has not
understood it by turn one has twenty-five more turns of not understanding it. It is also why it stops
after three turns — the mechanic does not change, so there is nothing left to say.

**Every step is skippable, and skipping abandons the notes too.** Somebody who has said they do not
want to be shown the screen does not want two more notes about it.

**Inside a real deal, not a scripted one.** Every deal teaches the mechanic identically, so a
hand-picked seed would buy nothing — it would only be needed to teach *strategy*, which is a
different and far larger job. Nothing is forced and no choice is wrong; the board simply holds the
decision until the note is dismissed, with the cards left unmarked and unlabelled so they read as
"not yet" rather than as a tap being ignored.

A caption never covers what it is describing: the tour's sits below its cutout when the cutout is in
the top half of the screen and above it when it is in the bottom, and the two notes sit at the top,
over the opponent's furniture, since neither is about anything up there. A walkthrough obscuring the
thing it explains is the one way it can be worse than none.

**Against the computer only.** At a table the other player would be sitting watching somebody read,
with nothing to tell them why the game had stopped. And it is **replayable from the rules screen**
rather than a one-shot: a walkthrough somebody can lose by tapping through it too fast is worse than
none, and the person most likely to want it back is somebody returning after a long time away.

### 1.4 Information Model

Precise definition of who knows what, because the server enforces this and the robot
reasons over it.

**Private to a player:**
- Their own 13-card hand.
- Every card they personally drew — note that a player looks at *both* cards on every one
  of their turns, so by the end of the draw phase each player has seen 26 distinct cards:
  their 13-card hand plus the 13 cards they discarded.
- Consequence: the 26 cards a player has *not* seen are split between the opponent's hand
  and the opponent's discards, in unknown proportion. Deducing which is the core inference
  problem of the game.
- **A player's own discards are seen once and never again.** Each is seen at the moment of the
  turn that throws it away — §1.3 requires that, or the player has not in fact looked at both
  cards — and that is the whole of it. There is no discard list, no history, and no way back to
  any of the thirteen; the app shows the current hand and nothing else. Recalling them is the
  player's own problem. Memory is deliberately part of the game.

  The turn just played *could* be called back up for a while, on the reasoning that the reveal is
  a card in motion and can be missed. It went unused in practice, and the reason it did is worth
  keeping: card 2 no longer flies past on its way somewhere: since the pair sits on the table, it
  turns face up where it already lies and is held there to be read. The recall was covering for a
  reveal that was easy to miss, and that reveal was fixed rather than compensated for.

**Public to both players:**
- Whose turn it is and how many cards remain in the stock.
- For every completed draw turn, **whether that player kept card 1 or took card 2**. The
  choice is visible; the cards are not.

**Never visible to the opponent:**
- Any discarded card, ever. Discards are face down and permanently gone.
- Any card in the other player's hand.

### 1.5 Auction

Full contract bridge auction once both hands are complete.

- All 35 contracts (levels 1–7 × ♣ ♦ ♥ ♠ NT), plus Pass, Double, Redouble.
- Standard legality: bids must ascend; Double only over an opponent's undoubled bid;
  Redouble only over a Double of one's own bid; the auction closes when a bid is followed
  by a pass.
- The first-drawer for the deal makes the first call.
- **No conventions and no alerting.** With no partner there is no one to signal to — the
  auction is a purely competitive negotiation over the contract. Stayman, transfers and the
  rest of the convention apparatus are meaningless here and are explicitly out of scope.
- A deal passed out by both players is redealt, with the same player drawing first.

**A card's size follows how badly a mis-tap would hurt.** Not symmetry, not importance, and not how
interesting a row is to look at — the app has three card sizes and this is what allocates them:

- **Largest** for something you tap where a wrong tap cannot be taken back. The draw's two cards on
  offer, at 64×96: the decision is final and §1.3 gives it no confirmation step, so the target is
  made forgiving instead.
- **Middle** for your own hand, at 56×80. Thirteen overlapping cards with no undo is the hardest
  target in the app, which is why it is nowhere near the smallest.
- **Smallest** for anything you cannot tap that is sharing a screen with something you can, at
  28×40. The opponent's hand on either screen, the hand a claim reveals, their pair while their
  cards are showing.

The size is about competition, not about being untappable in itself — which is why the last trick,
looked back at in an overlay of its own, is drawn at the largest size instead. Two cards with nothing
else on screen compete with nothing, and drawing them at the trick slots' own size is what makes them
read as *that* trick rather than as a picture of it.

The rule earned its place by catching two mistakes that both came from reasoning some other way.
Drawing the opponent's hand at your hand's size — first on the play screen, then on the draw screen —
was justified as symmetry and then as "their hand growing is the subject of that screen", and was
wrong both times for the same reason: **nothing you cannot touch should compete with something you
can.** On the play screen the something is the trick; on the draw screen it is the two cards on
offer. A row that is merely interesting to watch does not earn size.

One tension is left in it deliberately. Your hand is the hardest *target* yet the draw's choices are
larger, which is the cost of a decision with no confirmation outranking a decision with thirteen
overlapping options. Resolving it means either growing your hand — which costs height on both screens,
and the footer's height is load-bearing in `GameBoard` — or shrinking the draw choices, against §1.3's
own reasoning. Left as it is until something makes the choice for us.

**A suit's colour carries exactly one bit: red or black.** That is its whole job in bridge — the
shape says spade, and the colour only has to say "not a red suit". White carries that bit perfectly
well, so a white spade in running text is the correct ink for the table and costs a reader nothing.
The app therefore keeps two inks per ground: the cards' black and printed red on paper, and the
table's own body colour with a lighter red on felt.

**Matching the cards' ink matters only where the glyph stands amongst cards.** That is the auction's
five strain tiles, and only those: five tap targets standing for suits, inches below thirteen real
cards where the identical glyph is black. That mismatch is visible, and it was the original
complaint. They are drawn on real card stock and take the cards' inks, so the black suits are black
there. A selected strain stays amber, which is also a light ground, so the ink no longer changes
value between the two states as it had to while one of them was dark.

**Four attempts to make every suit in the app black went past that one-bit argument, and all four are
worth recording so they are not tried again.** A chip of paper behind each name reads as specks of
white on a large field of blue. A paper-coloured rim around each name reads as a sticker cut out and
laid on the felt, worst where the name is smallest because the rim is a fixed width. Printed ink
straight onto the table is a silhouette. And washed surfaces behind the contract bar, the scorepad,
the settled contract and a deal's result *worked* — and turned the app's dark table into a lighter
one, permanently, on every screen, to fix a mismatch nobody could see. The last of those was built
and deployed before being reverted, which is the honest reason this paragraph is long.

The general lesson, which cost more than the feature: **a local complaint deserves a local fix.**
"Spades look wrong on the bidding screen" was true and specific. Generalising it to "spades are
always black" turned one visible mismatch into a rule that then demanded a mechanism for every place
the app names a card, and every mechanism was worse than a white glyph nobody was misreading.

One surface survives besides the strain tiles, and not as an exception to any of this: the auction
record is written on a washed scorecard, in `AuctionPhase` while it is being made and in the bidding
overlay when it is recalled during play. A two-column record of an auction *is* a scorecard and looks
like one; the black suits that fall out of it are a side effect and were never the reason to keep it.
The wash is paper at 55% so it composites with whatever is behind it, which is what lets one value
work over both themes and over the darker ground inside an overlay.

A test walks a whole deal asserting each red suit takes the red of the ground it is on and never the
other one. Both are red, so nothing but a walk like that would catch a swap.

Pass, Double and Redouble stay plain words throughout. They are calls *about* a card rather than
cards, nothing about them was ever hard to read, and it keeps two different kinds of thing looking
different.

**The app is a fixed frame, so it has a height budget and the budget is real.** Nothing scrolls: the
frame is the viewport and each region inside it is sized to fit, which is what keeps the board from
moving under a thumb mid-turn. The cost is that a screen which does not fit is simply cut off, and
`body { overflow: hidden }` means there is nothing to scroll to reach it. A phone reported exactly
that.

Two separate causes, and only one of them was about size. The frame's height was `100dvh` alone —
right for tracking Safari's collapsing toolbar, but it needs Safari 15.4 or Chrome 108, and an older
browser **drops the declaration** rather than approximating it. The frame then took `height: auto`,
grew past the viewport, and was clipped with no way to reach the rest. There is a static `100vh`
fallback now, in an `@supports` pair rather than two declarations in one rule, because a minifier
drops a superseded declaration and the fallback then exists only in source.

The other cause is that the layout genuinely is too tall for a 667px screen — about 674px for the
draw and 704px for the play — and there is a **Layout setting** for it: normal or compact. Compact
currently puts the contract bar's standing on one wrapping line instead of five stacked rows, worth
about 66px; the trick slots and the draw's cards on offer dropping from the largest size to the
middle one, and tighter gaps, are the obvious next members of it and worth about another 100px.

**Its default is the viewport rather than a stored value, and that is the point of it being a
setting at all.** Somebody whose phone cannot afford the room should never have to discover this, and
somebody whose phone can should not lose the roomier scoring to a phone they do not own — so an
untouched install re-decides on every launch from the height it actually has, and only a deliberate
choice is stored. The row exists for the two cases automatic cannot serve: a large phone whose owner
wants more board, and a small one whose owner would rather keep the fuller scoring and live with the
squeeze. The boundary is 700px rather than 667, since a `dvh` frame is shorter than its phone's
nominal height whenever the browser toolbars are showing.

The five-row standing is the better read, which is why it is what normal gets and why collapsing it
for everybody was tried and reverted.

### 1.6 Play

- No dummy. Both hands stay concealed throughout.
- The non-declarer makes the opening lead.
- 13 tricks. Follow suit if able; otherwise play anything. Highest trump wins, else highest
  card of the suit led. Winner of a trick leads to the next.
- Declarer needs level + 6 tricks (book is 6).
- **Every deal is played out to all 13 tricks, unless it is claimed.** No conceding, still, and no
  undo.
- **A claim declares every remaining trick, on the claimant's own turn, and is symmetric — either
  side, not just declarer.** This reverses §4's original "no claiming," once what changed since
  that call underneath it became clear: a claim in the traditional sense needs dummy on the table,
  since that is what lets the defense check it before agreeing, and this game has no dummy — both
  hands stay concealed until a deal ends on its own. So a claim reveals the claimant's *own* hand
  instead, the moment it is offered, and that hand stays visible for the rest of the deal whichever
  way the answer goes. That is the whole cost of a claim that does not land, paid regardless of
  whether the claim was actually right.

  Full claims only — "I take everything left from here" — never partial, and confirmed by a second
  tap before it is sent: nothing else in the game commits to exposing a concealed hand, so nothing
  else needs that guard as much as this does.

  Against a person, accepting or denying it is their own judgment call, deliberately not refereed
  by software — reasoning about what is left from what has already been seen is the skill this
  game is built around, and a solver deciding it would take that away at exactly the moment it
  matters most. Against the computer, the double-dummy solver (§2.1, `bot/solver.ts`) decides it
  instead, and is never wrong: once a claim has revealed the hand there is no hidden information
  left in the position, which makes this the same kind of question honors or auction legality
  already are — a rule to get right, not a skill to play at a level. No difficulty setting touches
  it.
- **Each player's hand is ruled off from the rest of the table by the same hairline, in the same
  place.** Read from the middle of the table outward, both sides are the same sequence: the seat
  label, then the turn dots where a screen has them, then the rule, then the hand. So the rule sits
  immediately against the hand on each side, which is where the footer has always put yours.

  That took three tries and the reason is worth keeping: **the line separates a hand from everything
  else, and every version that put it somewhere else made the two ends of the table disagree about
  what it was for.** It was below the opponent's whole side, which lumped their label and dots in with
  their hand; then between their dots and their label, which read as tidy in isolation and put the
  rule on a different side of the dots from yours. Both looked defensible until the two sides were
  read outward from the middle and compared as sequences.

  Getting there also moved their seat label below their hand, which had been the last asymmetry: their
  hand is now the outermost thing on their side exactly as yours is on yours.

  It is its own 1px row in the flow rather than a border on the box holding the cards. A border there
  sits inside that box's padding, and the box is only as tall as the cards — so the rule landed on
  them. A row of its own cannot touch anything, and each column's existing gap keeps it clear on both
  sides.

  **Their cards are `mini` on both screens**, per §1.5's rule: they cannot be tapped, so they take the
  smallest size, and at your hand's size the row becomes a thirteen-card block of card-back pattern
  as loud as the hand you are choosing from while saying nothing you need.

  The jump in size at the reveal was the argument *for* matching them and turned out to be the
  argument against. Before the reveal their cards are a number; after it they are information; the
  size changing is what marks the moment that stops being true. A meaningful transition read as an
  accident.

    **Both rows space themselves the way your own hand does**, which was the last thing about them that
  read as two different kinds of object. Your hand overlaps its cards only as much as it has to, so
  it loosens as it empties; the opponent's used a fixed overlap and simply got shorter. One rule now
  serves all three rows — yours, and theirs on each screen — so theirs loosens as it empties on the
  play screen and tightens as it fills on the draw. The floor is a strip narrow enough to still read
  as a separate card, below which the row is allowed to clip: illegible is worse than cut off.

  On §1.3 their row sits in a full-width box that never changes, so it still visibly grows a card a
  turn without nudging anything above or below it.

- **A finished trick is swept toward whoever won it**, then it is gone. The engine resolves a
  trick the instant the second card lands and hands the lead to the winner, so without this the
  trick you just lost would be replaced by the next card before you had read it. The direction of
  the sweep is what says who took it.

  **At a table this is the watching seat's own business, and for a while it was nobody's.** Against
  the computer the rule is kept by holding the *opponent* — the bot is not allowed to lead until the
  trick has been seen. The other player is on another device and cannot be held that way: their own
  screen is showing them the same trick, but their hand is not locked while it does, so a tap
  through their hold sends a lead that arrives here on top of a trick still being read. It was
  reported exactly as the rule describes — their card lands and the next trick starts with no beat
  between. So the card waits on *this* screen instead, and only for as long as this screen still
  owes the trick: an opponent who lets their own hold run has already spent it, and nothing waits at
  all.
- **The thirteenth trick gets the same ending as the other twelve.** The deal is complete the
  instant the last card lands, so the scorepad used to arrive on top of a trick that had not been
  collected yet — and the trick that decides whether a contract was made is the one most worth
  watching. The board therefore holds the play screen for exactly as long as a trick takes to
  collect before the score replaces it.

  This is the same mistake as the one §1.3 fixes at the end of the draw, in the same place: a phase
  ends on a beat the engine has no reason to wait for, so its last turn is the one turn nobody sees.
  These are now one rule — the phase being *shown* lags the phase the engine is in by the length of
  whatever it was still animating — and anything that ends a phase on an animation belongs there
  too rather than in a third special case.
- **The closed auction is held until it is dismissed, rather than for a set time.** An auction
  settles on the call before the final pass, and the play screen used to replace it in that same
  instant — taking the record of how it got there with it. The contract itself survives in the top
  bar for the whole of the play; the *sequence of calls* does not, and that is the only thing that
  says why the contract is what it is.

  This is the rule above with the budget taken out of it. A trick being swept and a card 2 being
  read have a natural length and can therefore be waited out; a closed auction has none, so any
  delay would be a number picked out of the air — and a delay long enough to study an auction is
  one nobody would sit through on every deal of a rubber. It is dismissed by hand instead, with a
  control that reads as starting the play rather than as closing a dialog, because what comes next
  is the opening lead and the lead is made by the **non-declarer** — the rule here people most
  reliably have backwards.

  **The opponent is not held along with it.** Over a network there is no way to stop the other seat
  leading while this sits on somebody's screen, so the computer is not stopped either. The hold is
  one seat's screen lagging its own game, exactly as at the end of the draw, and not a pause in the
  deal: a lead already on the table when the screen is dismissed is the correct outcome, and it is
  the same outcome in both versions.

  A deal passed out needs none of this. It completes rather than going to play, and the screen that
  says so is already dismissed by hand.
- **The last completed trick can be called back up on demand.** Both cards were played face up and
  both players saw them, so this is public — it is the paper game's right to look back at the trick
  just played. Only the most recent one: the whole history is available in the state, and offering
  it would turn a game where memory is the point into a reference table.
- **No undo or takeback** of any action. Bids require a confirmation tap to guard against
  misclicks; card plays are final on release.
- With 26 cards missing from the deal, voids and unusual distributions are common and
  expected. This is not an error condition.
- **A trick countdown sits beside each played card — two of them, one per side.**
  Asked for because a child playing this asks "how many tricks do I need?" every deal, and nothing
  on the screen answered it — the trick score says what has happened, not what is required.

  Each is a ring divided into as many segments as that side's target has tricks: **level + 6 for
  the declarer, 8 − level for the defender**, one segment lighting per trick taken. So the same
  object serves both seats with nothing switched but the number of segments, and it fills when you
  make a contract exactly as it fills when you set one. The two targets always sum to 14 against 13
  tricks, which is why only one side can ever arrive and the deal cannot be drawn.

  **Two rather than one, and each eight pixels off its own player's played card.** A single ring was built first and was worse in two ways.
  Drawing both means the opponent's ring filling up simply *is* the loss, so impossibility stops
  being arithmetic about what is left and becomes a thing on screen. And the pair carries the margin
  between them: their count is exactly your slack plus one, so the squeeze is visible at "they need
  two" rather than only when your own ring changes at all. Position is what makes them need no label
  and no colour to say whose they are, and it costs no height, since both slots already exist.

  **Two placements were rejected on the way to the card.** Side by side in the middle of the board:
  two identical rings in one row demand to be compared and have nothing left to distinguish them but
  colour, which the state already spends. And out at the right edge of each hand row, which shipped
  first and was wrong twice over — flush right, a ring reads as attached to nothing, and a ring only
  changes when a trick resolves, which is precisely the moment nobody is looking at the edges of the
  screen. **A countdown you never watch count is barely a countdown.** Beside the card, every step of
  it happens where the eye already is, and it moves when the table moves rather than asking for a
  glance of its own.

  **Wordless, and no numeral either.** Four written versions and a nine-widget gallery were drawn
  and rejected on the way here; the finding that ended it is that a *discrete* ring already carries
  the count, so a number beside it says the same thing twice. What earlier versions all got wrong is
  more interesting: every one of them drew all thirteen tricks. The tricks already played are behind
  you and the score bar states them, so drawing only what is **still needed** is both smaller and
  the thing actually being asked about.

  **One colour, and no escalation.** Amber — the gold of the card backs — for every trick a side has
  taken, at every point in every deal. The only thing that changes the drawing is a side reaching its
  target: a **green disc with a check**, on whichever ring got there. It marks that side achieving its
  own goal, so it is the same mark for a contract made and a contract set.

  **Two ramps were built and removed, and the reason they were wrong is the same reason two rings are
  right.** First white resting with amber at the edge; then amber resting, orange one trick from the
  edge, white at the edge. Every step was a colour on *your* ring restating something the opponent's
  ring was already saying in tricks — their count closing in *is* your margin running out, said in the
  clearer of the two channels and the one that cannot be misread at 24px. The engine lost a `jeopardy`
  and a `tight` state with them.

  A ring is live where a disc is decided, which is what lets the check borrow a hue without ambiguity:
  a green disc cannot be misread as progress where a nearly-complete green ring could be.

  **The check has to survive the last trick.** A deal settled by its thirteenth card is the case it
  is least likely to be seen in and most wanted in, and it was drawn for nobody at first: the engine
  completes the deal the instant that card lands, so gating the rings on the deal being in play
  unmounted them in the same render that would have drawn the check. The screen goes on showing the
  play for that trick's hold and its sweep — a real beat, the same one every other trick gets — and
  that is the window it belongs in. What ends the rings is the reveal, where both hands are face up
  and the result is stated in full.

  **Only one of the pair ever wears the check**, because a side being out of reach and its opponent
  arriving are the same event. The side that fell short is left exactly where it stopped, in the same
  amber, which says how far short it fell rather than only that it fell short.

  From your seat a check on *their* ring is bad news, and it is still the true statement about them.
  How the deal went for *you* is carried by the sound below — the rings are per-seat, the sound is
  per-device.

  **The state that justifies the whole thing is being out of reach.** A contract that cannot be made
  cannot be made, and that is frequently settled several tricks before the last card. It is why the
  engine exposes `trickOutlook` rather than the screen doing the arithmetic.

  **On by default, with a switch in the ordinary Settings.** It shipped one release inside the
  "Testing only" panel by mistake, which is gated on an account flag — so the only people who could
  turn the countdown off were the ones who had already volunteered for unfinished behavior, meaning
  nobody the setting is for. Not an open question but an ordinary preference:
  somebody who keeps the count in their head does not want it kept for them, and what you can hold
  in your head is part of this game. Off draws nothing at all rather than dimming it, and does not
  touch the sound below.
- **"Follow suit" is gone from the play screen.** The hand already refuses a card that would not
  follow, so the words restated a rule the cards were enforcing, on most turns of every deal, for
  nobody who did not already know it. "Your lead" stays — that one is the rule people most reliably
  have backwards, and it is information the cards cannot give.
- **The deal's outcome sounds the moment it is decided, and it is about you rather than about the
  contract.** A rising chime if the deal went your way, two falling notes if it did not — fired on
  the deciding trick, which is often several tricks before the deal is scored. It replaces the cue
  that used to sound at scoring, where the screen had already said the result; announcing on both
  would be the same double-announcement bug as the fog horn and the unlock chime.

  Two details that are the point rather than incidental. It used to be handed "did the contract
  make", which is a fact about the contract — so a defender who had just broken one heard the
  triumphant chime for it. And a deal that never has a deciding trick (a pass-out, or a claim that
  ends it with neither target reached) still falls back to being scored, because that is the first
  moment there is any news at all.

### 1.7 Scoring — Rubber Bridge

Standard rubber bridge scoring, with each player scoring as a side.

**Trick points (below the line)** — per trick taken over book:

| Contract | Value |
|---|---|
| ♣ / ♦ | 20 per trick |
| ♥ / ♠ | 30 per trick |
| NT | 40 for the first trick, 30 for each subsequent |

Doubled contracts double the trick score; redoubled quadruple it.

**Games, part-scores and vulnerability**
- 100 or more trick points below the line wins a game; the line is then redrawn and both
  sides' part-scores are wiped.
- Part-scores below 100 accumulate across deals until a game is won.
- A side that has won a game is **vulnerable** for the remainder of the rubber.
- The rubber ends when a side wins two games.

**Bonuses (above the line)**
- Rubber: **700** for two games to none, **500** for two games to one.
- Slam: small slam **500** non-vulnerable / **750** vulnerable; grand slam **1000** / **1500**.
- Making a doubled contract: **50** insult bonus; redoubled: **100**.
- Overtricks: undoubled, the normal trick value each. Doubled: **100** each non-vulnerable,
  **200** each vulnerable. Redoubled: **200** / **400**.

**Winning the rubber and being ahead in it are two different questions, and this app answers
with the second.** Two games ends the rubber and hands out its bonus to whichever side got
there — there is no other sensible stopping rule, and nothing above changes it. But which side
the app calls the *winner* is decided afterward, by comparing the two final totals with that
bonus already folded in, not by which side reached two games. The two agree almost every time,
since the bonus is large enough to cover an ordinary deficit — but a side that spent the rubber
defending well enough to bank a stack of undertrick penalties, or was dealt the honors, can
outscore a side that quietly closed out two games, and when that happens the higher total is the
winner even though the other side ended the rubber. This can happen on a clean two-games-to-none
sweep, not only a narrow two-to-one. A tie in final points — which needs the two totals to land
on the exact same number — falls back to whichever side reached two games, since a winner still
has to be named. This is the rule a finished rubber's win/loss is recorded by, in §3.7's record and
in the game's own "you won" screen alike; both read the same field.

**Undertricks (scored by the defender, above the line)**

| | Non-vulnerable | Vulnerable |
|---|---|---|
| Undoubled | 50 each | 100 each |
| Doubled | 100 first, 200 each for the 2nd and 3rd, 300 each thereafter | 200 first, 300 each thereafter |
| Redoubled | double the doubled values | double the doubled values |

**The scorepad**

A rubber runs several deals, so the score has to be a record and not just a running total. Every
deal gets a line: the contract, who declared, whether it made, and the points to each side. A line
is ruled across under the deal that wins a game, the way it is on paper.

Below-the-line points are shown distinctly from above-the-line ones. Both are real, but only points
below the line count toward a game, and a scorepad that adds them into a single figure hides the
distinction the whole rubber turns on.

**Honors** — in scope.
- **100** for four of the five trump honors (A K Q J 10) in one hand.
- **150** for all five trump honors in one hand.
- **150** for all four aces in one hand at no-trump.
- Scored by whichever player holds them, declarer or defender alike.
- The engine detects and awards honors automatically at the end of the deal; nobody has to
  announce holding them, the way honors are traditionally claimed. (A trick claim, §1.6, is an
  unrelated thing despite the shared word — this is about points for a holding, that is about
  who wins tricks not yet played.) Honors will be rarer than in normal bridge, since half the deck
  is out of play.

---

### 1.7a Playing a Rubber Back

A finished rubber may be played again **on its own deals, with the draw the other way round** — so the
cards you were offered the first time are the ones your opponent is offered the second. Offered on the
screen that ends a rubber, beside starting a fresh one, and nowhere else.

**Two results rather than one.** Each rubber is recorded on its own and the pair's comparison is
something the player reads, not something the game settles. That is the difference between this and
the mirror of §1.9, which is one match with one verdict; this is the lighter version, taken because a
rubber is long enough that committing to two of them up front is a different decision from being
offered a second when the first has just ended.

**Every deal of the rubber must have been recorded for it to be offered.** A sitting already under way
when the deals started being kept has fewer recorded deals than played ones, and pairing the replay
against the earlier scorepad by position would line every deal up against the wrong one.

**A replay is never itself replayed**: a third run of the same cards is not a game.

Not offered for a duplicate session, which already plays every board twice, nor for a mirror, which
already is one.

---

### 1.8 Scoring — Duplicate

**Duplicate is two formats and this is the first of them.** On screen it is **Replay**; §1.8a is
**Doop**. They are separate choices drawn as a pair rather than one choice with a setting — see
§3.6a. What a board is, prescribed vulnerability and a deal settled where it is played are common to
both.

**What is not common is how a board is scored, and the difference runs deeper than a setting.** A
replay compares two runs, so a board can only say a *margin*, and the points-or-IMPs choice below is
about how to scale one. A field ranks you among eight or more real results, so a board says *where you
came* — §1.8a is matchpointed, a percentage, and the setting below does not reach it. Compressing a
field into a datum and taking a difference from it would throw the distribution away and then need a
concave scale to undo the damage.

A third format, alongside the rubber of §1.7 and the single game of §3.6a. It exists to take the
luck of the cards out of the result, which is what duplicate bridge is for — and it reaches
something no other format here can, because the half of this game that nobody can measure is the
draw.

**A board is a seed, not a hand.** Ordinary duplicate fixes the four hands and has different people
play them. This game has no hands to fix: they are built over 26 decisions out of a shuffled stock.
So what gets duplicated is the **stock**, and a board is played twice — once from each side — with
the result being the difference between the two.

**Two properties of §1.2 make that exact rather than approximate**, and both are consequences of
the draw rather than conventions laid over it:

- A turn spends exactly two stock cards whichever card is taken, and turns strictly alternate. So
  **each seat's thirteen offered pairs are fixed by the seed** and cannot be perturbed by anything
  either player does.
- Whoever draws first takes the first pair. So **reversing who draws first swaps the two streams
  exactly**, which is the whole mechanic: the replay is the same stock offered the other way round.

The consequence worth stating: if two players make identical choices, every board is flat and the
session is a dead heat, however large the individual scores were. Nothing else in this project has a
control that sharp.

**A session is a fixed number of deals, even, chosen before sitting down.** Ten by default, which is
a rubber's length; two at the shortest, which is one board played twice. The count must be even —
seven deals is not a short session but a session with one board played once, and a board played once
is a score with nothing to compare against.

**How the deals are ordered is chosen, and the three orders are different games.** What changes is
how much of a board you can still remember when it comes round, and that is most of what a session
*is*:

- **Back to back** plays a board's two runs consecutively. The comparison is immediate and recall is
  complete, so the board turns purely on what each side did with the same stock. The clearest
  statement of what duplicate is, and no test of memory at all.
- **Halves** plays every board once and then replays them in a random order — what a duplicate
  evening actually is. Memory matters most here, and working out which board you are on is part of
  it: under a *fixed* order you would know which board is coming and could spend the gap rehearsing
  it, where a random one forces you to recognise it from the cards, which is slow because it is
  circular. To know the pool you are about to be offered you have to recall your own 26 from that
  board's first run, and to know which board that is you need evidence you only get by drawing.
- **Shuffled** shuffles the lot. A board's replay may land anywhere after its first run, immediately
  included — no floor, because being completely random is the point of asking for it.

**Under halves alone, no board is replayed sooner than a floor allows**, and the floor scales with
the length rather than being a fixed number of deals: a flat floor cannot serve both a two-board
session and a fifteen-board one. So the length sets the average gap and the floor sets the worst. The
other two orders have nothing for it to constrain — back to back brings a board straight back by
definition, and a floor is what would stop shuffled being shuffled.

**Whichever order is played, every board is dealt exactly twice and a replay never precedes the run
it replays.** That is what keeps the format the format, and it holds in all three.

**The score is one signed number per deal, and the session is their sum.** Not two columns. A rubber
keeps two running totals because both sides genuinely have one; a board is worth a single figure —
what one side did with the stock minus what the other did with it — and a session is the sum of every
deal's own signed score. That the two are the same arithmetic is not a coincidence but a consequence:
a board is signed toward whoever drew first the first time, and the replay hands that seat to the
other player, so subtracting their run is adding your own.

**Each deal is settled where it is played.** Nothing carries.

- A made contract's trick points are as §1.7: 20, 30, and 40-then-30 for no-trump, doubled and
  redoubled as usual.
- **A game pays 300, or 500 vulnerable**, immediately. Read off the trick points, not the level, so a
  doubled part-score that reaches 100 is the game it is.
- **A part-score pays 50.** A flat bonus, not progress toward anything: there is nothing to
  accumulate toward and no line to redraw.
- **A failed contract pays no bonus at all.** The defenders' penalty is the whole of what the deal
  paid, which is what makes overreaching expensive without any rule saying so.
- Overtricks, undertrick penalties, slam bonuses and the doubled insult are all as §1.7.
- **There is no rubber bonus**, because there is no rubber.

**Honors are in, against duplicate bridge's own practice.** Real duplicate drops them because holding
four aces is pure luck of the deal. Here it is not: a hand is built over 26 decisions, so holding
four aces is something a player *did*. It is the same reason honors are in at all — see §1.7.

**Vulnerability is prescribed by the board rather than earned**, on a four-board cycle: neither, the
first drawer, the second drawer, both. Two properties are load-bearing and neither is decoration. It
is **identical on both runs of a board**, and it attaches to the **position** — whoever draws first —
rather than to a person. Together those are what make it cancel out of the comparison: whoever sits
in the vulnerable seat is vulnerable both times.

**A passed-out deal is a result and the board is not redealt.** In a rubber it must be, since nothing
was scored and the standing has not moved. Here it says nobody found a contract worth bidding, and
whatever the other run comes to is then the whole of what the board is worth — which is the sharpest
thing a board can say. Redealing would substitute a different stock and leave nothing to compare.

**The memory advantage on a replayed board cannot be removed, only made harder to use.** Every deal
is played out to all thirteen tricks (§1.6), so both hands are public by the end of every deal —
which means the second half of a session is inherently memory-advantaged and no rule here makes it
ignorant. What the length, the floor and the random order all attack is *retrieval*: how usable that
memory is, not whether you have it. If it turns out to dominate, the length is the thing to move.

**The hands reveal stays immediate**, and holding it back until a board closed was designed and
rejected. It withholds nothing, since both hands were played face up over thirteen tricks; it is the
only feedback a player ever gets on 26 draw decisions; and having seen them is what makes meeting the
board again "I know this one" rather than a blind repeat. What it costs is a sorted, readable thirteen
cards arriving at the moment they are most useful to memorise — a convenience, not a secret.

**The screen says that a deal is a replay, and never which board it is.** Without the first, a session
reads as ten unrelated deals and the premise is invisible until the final score. With the second,
recognising the board would stop being the player's job, which is the whole of what the random order
buys.

**Against the computer only, for now.** A session runs on one device; the two ways of playing another
person are refused while duplicate is chosen, and say so.

**The computer remembers a board it has played, and that reversed what this section used to say.** It
was written when the bot had no cross-deal memory at all, and read the resulting one-sidedness as the
format working — the memory advantage in a session was entirely the person's. That was a description
of a missing feature, not a design.

What it remembers is **the thirteen pairs it was offered**, and how it uses them is the interesting
part: a replay swaps the streams, so those pairs are precisely what its *opponent* now faces. It
therefore knows the other hand is one card from each of thirteen pairs rather than any thirteen of
twenty-six — about ten million possibilities down to 8,192 — which is a far sharper guess than
anything it can infer from a fresh deal. The mirror of that is a property worth stating: its memory
tells it **nothing about its own draw**, because the stream it is being offered is the one it has
never seen. So knowing the board cannot let it see card 2 before deciding, which is the thing §1.3
exists to prevent.

**It is not told which board it is on.** The host knows, and handing that over would make the
computer strong in a way no person could be — working out where you are from the cards is most of
what a person does on a replay. So the memory arrives as an unlabelled set and the bot has to match
it: every card it has been offered this deal must belong to the *other* twenty-six of exactly one
board it remembers. Ambiguity reads as not knowing rather than as a guess between two boards.

**Measured at +157 ± 52 points a session**, three standard errors, over 120 sessions of one bidder
against an exact copy of itself with memory the only difference — it recognised the board in every
one of the 600 replays. On the coarser count of sessions won it is 57.7% ± 4.6, which is the same
result read through a less sensitive statistic. So memory is a real component and not a dominant one,
which is what this format was asked for.

**Perfect recall only, so it sits on the top difficulty rung and nowhere else.** A forgetful bot
recognises no board at all — all or nothing, because recognising a board is a strictly harder feat
than remembering the thirteen cards you have just thrown, and half a board's pairs cannot build a
hand anyway. So the championship computer knows a board when it meets it again and the club one does
not.

**Sessions are recorded and not rated, and the reason survives the bot learning to remember — with
its reasoning replaced.** The old argument was that a bench plays the computer against itself where
*neither* side has memory across deals. That is no longer true and the conclusion still holds, for a
better reason: the bot's recall is **perfect and a person's is not**. It recognises every replay and
holds thirteen exact pairs; a person recognises some boards vaguely. So self-play still describes a
game nobody is playing — it just errs in the other direction now, crediting the player too little
rather than too much. §3.7's ratings therefore skip duplicate results until enough real sessions
exist to place it.

### 1.8a Doop — Duplicate Against the Field

The second flavour of §1.8, and it is the one that is duplicate in the ordinary sense of the word: a
board is played **once**, and what decides it is **where your result places among the results already
recorded on that board**. §1.8 manufactures a comparison by having you play the stock twice yourself.
This one uses the comparison a club gets for free — everybody else who has held these cards.

**It is what §1.8 is for, at half the deals.** A board is one deal here rather than two, so an
eight-deal sitting buys eight comparisons instead of four, and the yardstick is other people rather
than your own second attempt at a board you saw ten minutes ago.

**A board is a seed *and* one side of it.** §1.8's board is a seed played twice; here the two streams
are separate boards carrying their own recorded results, because one run of a deal scores both seats.
Playing one retires the other for you — every deal is played to thirteen tricks and both hands are
face up at the end, so meeting the same stock from the other side would be meeting it knowing
everything.

**Vulnerability is stored with the board** rather than derived, so a board is always played at the
vulnerability its recorded results were played at, and a rule computed at two ends cannot drift at one
of them.

#### The field, and how it fills

**A board carries about eight results, and you are ranked among them.** A board that nobody has played
is not empty: it is generated first, by the computer playing it against itself eight times, and those
eight runs are the field a board opens with. They are real deals rather than an average of deals —
each is a contract, a result and a score somebody could read.

**Human results displace the computer's, oldest first, until there are none left.** The scaffolding is
there to make a board playable before anybody has met it, not to stay. Retiring the oldest machine run
is unbiased and that is worth stating, because choosing which to drop looks like it needs care: drop
the median and the field widens, drop an extreme and it narrows. The eight runs are **exchangeable by
construction** — they differ only in a derived seed and nothing else distinguishes them — so "oldest"
is exactly as unbiased as a coin flip, and it is deterministic where a coin flip is not.

**Once the computer's rows are gone the field simply deepens.** People are not retired to preserve an
eight-row shape. Discarding somebody's real board to keep an invariant that existed for the machine's
benefit is a different act from replacing scaffolding, and it would mean a result you recorded quietly
ceasing to count for everybody else. Matchpointing handles any field size, which is exactly why a
percentage is the right output and a raw count of results beaten would not have been.

**So field sizes vary once boards fill unevenly** — a board three people have played holds more than
an untouched one — and that is fine for the same reason.

#### Scoring is matchpoints

**Your score on a board is your placement in its field, as a percentage**: two for each result you
beat, one for each you tie, over twice the number you were compared against. The session is the mean
of your boards. Nothing here settles in points or IMPs, and the points-or-IMPs setting of §3.6a
governs §1.8 alone.

**That is a different answer from §1.8's and the reason is the shape of the comparison.** A replay
session compares two runs, so the only thing a board can say is a margin, and the argument there is
about how to scale one. A field of eight says something a margin cannot: *where you came*. Compressing
eight real results into a datum and taking a difference from it throws away the distribution and then
needs a concave scale to undo the damage.

**It also makes the computer's own variation harmless, which reverses how this was first designed.**
Generating a board's benchmark as a single figure meant the spread across runs was *error*: a board
where 4♥ makes on some runs and fails on others put a swing of 420 points into the yardstick
permanently. Ranked instead, those eight outcomes **are** the field, and the spread is the board
telling you the contract is on a knife edge. A board whose eight runs all come out alike is now the
awkward case rather than the ideal one — it gives a traveller with no resolution, where any result
either beats everything or loses to everything. Measured at a third of boards, and kept rather than
engineered around: a hand where solid play always reaches the same contract for the same tricks is a
**flat board**, which is a real thing in duplicate and reads correctly as "there was nothing in this
one". Discarding them would bias the corpus toward hands with something in them and quietly stop the
format ever showing you a hand whose answer is obvious.

#### Two ways to play it

**Solo, against the computer.** Boards you have not met, played one at a time, each ranked against its
field. Here the opposition is fixed — the strongest release at the top rung — and the difficulty
setting of §2.1 **does not apply**, which the screen has to say. A percentage earned against a weaker
opponent than everybody else faced would be a number about the setting rather than about the player.

**Head to head, at a table, on boards that have already been played.** You take one stream and your
opponent takes the other, and each of you is matchpointed against **your own stream's** field. Then
the two percentages are compared, and the higher wins the board.

**That is ordinary pairs scoring, and the objection it answers is worth keeping.** Two people at one
table hold opposite streams, so their scores are not comparable with each other — which reads as fatal
and is exactly what matchpointing exists to fix. North–South and East–West at a club are never
compared directly either; each is ranked against the field in its own direction and the percentages
are compared. A field on both streams is what makes two seats at one table comparable, and without one
they are not.

So a board reads: you make 4♥ for +450 holding the first stream and score 70% against the results on
it; your opponent goes down one defending the second stream and scores 40% against the results on
that. You win the board 70 to 40. Eight boards, two percentages, and the higher wins the match.

**What it costs is worth stating rather than discovering.** At a table you play the same person on
every board, so if they are having a bad night your percentages are flattered on all of them and
theirs depressed on all of them. Between the two of you that is symmetric and the match verdict is
sound — it is a head-to-head. Against the *absent* field it is not, which is what the labels below are
for.

#### Who played whom, and why a traveller says so

**Three kinds of result can sit on a board and they are not equivalent evidence:**

- **computer against computer** — a generated run, the scaffolding a board opens with;
- **human against computer** — somebody playing solo, against the fixed opposition above;
- **human against human** — two people at a table, each shaped by who was sitting opposite.

All three join the field, including the last. The alternative is refusing the most interesting results
the corpus will ever hold, and the honest treatment is to record what produced a result rather than to
admit only the results that need no explanation.

**So the traveller names it**, and a board's own line says what is invariant rather than repeating it
per row:

```
you        4♥  made +1     +450     70%
Noah       3NT down 2      −100            played you
Kate       4♥  made        +420            played the computer
Computer   3♥  made +2     +200
Computer   3♥  down 1      −100
```

**And a session reports what its percentage was made of.** A high figure earned against seven machine
runs and one person means "better than the computer usually manages on this stock"; the same figure
against six people means something else entirely, and nothing on a bare percentage distinguishes them.
Both are matchpoints over subsets of rows that already exist, and the human-only figure is simply
absent until somebody else has played the board — which reads correctly as "nobody to compare with
yet" rather than as a zero.

#### The history is not available until the board is played

A board's field names the contract and says how it went, which is the largest hint anybody could be
given about a hand they are about to bid. So a board is dealt with its seed and its vulnerability and
nothing else, and what has been recorded on it arrives when the deal is over. **The comparison failing
to arrive must leave the deal scored and the comparison blank, never the other way round.**

**The seed does travel to the client, and that is not the leak §1.4 forbids.** A solo field board is
played against the local computer, which is handed a `PlayerView` like any other bot, so the client
already holds the stock exactly as it does in any robot game. What §1.4 forbids is a seed crossing to
an *opponent's* device — and at a table the server is the authority and deals as it always does.

#### Which boards you are offered

**Boards you have not played, and among those the ones other people have.** The two halves pull
opposite ways and both are needed. Always meeting a fresh board is what keeps this a test of play
rather than of memory; but if everybody always met a board nobody had touched, every board would keep
its eight machine runs forever and the field would never become people. So: **new to you, not new to
everybody.**

**A head-to-head wants boards neither player has met**, for the obvious reason, which is easier to
guarantee in a corpus with room in it than in one that has been played thin.

**A new board is generated only when somebody has played everything in the pool**, so boards can be
made in batches well ahead of demand and nothing is ever computed while somebody waits.

#### Open

**Whether it is rated, and how.** Solo play has a stronger claim than anything in §3.7's Elo:
identical opposition for every player, and a score already expressed as a placement. A head-to-head
is a different question again, since the two percentages are contaminated by each other. That is a
claim to face rather than to assume.

**A board for every player, which is the shape this is pointing at and is a long way off.** A real
duplicate session is N boards played by N pairs, everyone meeting every board, and the field on each
is the room. What is described above is the same thing spread across evenings, with the computer
standing in for the tables that are not there. The version with a board per player needs enough people
playing at once to fill a movement, and this project has a family.

### 1.9 Scoring — Mirror

A game, then the very same deals dealt again with the draw the other way round, and the **total of
the two decides it**. A hybrid, and deliberately so: rubber scoring inside each half, so a line and a
part-score and a race to a hundred still mean something, over duplicated deals, so most of the luck of
the shuffle cancels.

**It is what the return match of §1.7a was pointing at.** That offers a finished rubber the chance to
be played back and reports two results; this makes the pair one match with one verdict, which is what
turns the comparison from something a reader does into something the game settles.

**Each half is a real match in its own right** — one game by default, or a rubber if the length is set
that way — and is scored as exactly that, bonus included. Winning the first half decides nothing.

**They are called halves and not games**, everywhere a screen names them. "Game" already means three
things here — a format on the home screen, the thing won at 100 below the line, and a game of bridge
loosely — and once a half can *be* a rubber, calling it a game is sometimes simply wrong. A half is
what a mirror has two of, whatever each one contains. A screen that announced it as a result would be teaching the opposite of how the format is
scored, so half time says what the first half came to and pointedly does not call it a win.

**What is given up is exact cancellation, and that is a property of duplicate scoring rather than of
repeated deals.** Under §1.8 a board is the scoring unit and its two runs are compared directly; here
the unit is the match and the halves are simply played, so vulnerability is *earned* as it always is
and the two halves happen at different standings. Cancellation is not why meeting the same deals again
is worth doing.

**The second half runs to its own finish, not to the first half's length.** It is over when somebody
wins it, which need not be inside the number of deals the first took — measured at 41% of pairs — and
past the recorded deals it simply deals fresh. About three quarters of a second game is on the same
deals. Pinning its length would buy exact coverage at the price of making the two halves
strategically different games on the same cards, one where winning ends things and one where it only
pays a bonus, which costs more than the luck it removes.

**Rated, at the same anchor as a rubber, and it took measuring the objection to get there.** It was
excluded for §1.8's reason: the second half is the first's deals replayed, so the computer meets every
one with perfect recall where a person has a good memory of deals played minutes ago but not an exact
one, and the size of that advantage was a number nobody had. It is worth **+17 ± 34 rating points** —
half a standard error from even over 120 matches, with the computer knowing which board it was on in
43% of deals, so a null rather than a dead control. Nothing has to be invented, and the argument that
a person's recall is worse than perfect cannot matter more than perfect recall does.

**A match played back on an earlier one's boards is still not rated** — §1.7a — and that is a
different exclusion rather than the same one surviving: there the repeated deals are the whole point
of asking for it.

**Playable at a table, and it is first in the precedence** — so a mirror happens if *either* seat asks
for one. See §3.6a: a disagreement about which game resolves by a total ordering rather than by
formats that need both seats, because a rule that leaves somebody waiting for a stranger with the same
preference is worse than one that hands them a neighbouring game.

The *half length* is a separate question and takes the other rule: one game and a rubber a side differ
only in how long they run, so the **shorter wins** and nobody is held for an hour they did not agree
to. It is read off both seats whichever format won, since a client sends every preference it holds.

## 2. The Two Versions

### 2.1 Human vs. Robot

- Runs entirely in the browser. **No server, no network, no account.** Fully playable offline.
- One computer opponent, implemented behind a `Bot` interface with three decision points:
  keep-or-reject during the draw, make a call during the auction, play a card during the trick.
- v1 ships a single straightforward heuristic bot. Difficulty is **not** exposed to the
  player as a setting in v1, but the interface is designed so stronger implementations can
  be dropped in later without touching the rest of the app.
- The bot must not read hidden state. It sees exactly what a human in its seat would see,
  as defined in §1.4. This is a correctness requirement, not just a fairness one — it keeps
  the interface honest for future bot implementations.
#### What the bot actually does

Three decisions, in `apps/web/src/bot/`. The through-line is that **there is no partner**, which
removes most of what ordinary bridge technique is for: no fit to find, no signals to send, no third
hand. What is left is arithmetic about one hand.

**Hand evaluation** (`evaluate.ts`) — the shared basis for the other two. It counts *playing
tricks*, not points: trump length past the first two, plus winners in the side suits (AK=2, AQ=1½,
A=1, KQ=1, guarded K=½). Point counting answers "how much do we hold between us", which is a
question with no meaning here. The raw count under-predicts badly, so it is **calibrated against
measured outcomes** rather than reasoned about — see §5.2.

**Bidding** (`heuristicBot.ts` and `bidValue.ts`) — price every legal call in *points* and take the
best one, if it beats the price of passing. A candidate contract is played out at each plausible
number of tricks, scored by the engine's own `scoreDeal`, folded into the rubber with
`applyDealScore`, and what comes back is how far the standing moved. So the bidder never restates
a scoring rule and cannot drift from the one the deal is settled by.

It asked "can this hand take this many tricks" until it was measured, and that is the wrong
question in two directions: it cannot see that the contract finishing a game is worth far more than
the trick reaching it, nor that going down 100 to deny 500 is a good result. Both are invisible in
tricks and obvious in points. Stretching for game, sacrificing, doubling, and declining to jump to
the top of what the hand can make all stopped being rules and became consequences of the one
comparison. It still never redoubles.

Two numbers carry it, both fitted against par: what this hand takes *declaring* a strain, and what
it takes *defending* against one. The second is what prices passing, and without it the bidder has
no way to judge letting them play — assuming they simply make what they bid drives both sides into
a bidding war neither can win. Worth **+464 points a rubber** over the bidder it replaced, measured
over 1000 rubbers with the seats exchanged.

**The draw** (`drawDecision.ts`) — the interesting one, because rejecting is not discarding, it is
swapping for a draw from what is left. So both sides are measured the same way: what card 1 adds to
this hand, against what an unknown card adds on average over every card not yet accounted for.
Nothing about aces or long suits is special-cased — they fall out, because value is measured as the
*gain to this hand*. A fifth card in a suit you are already long in is worth more than a fifth
elsewhere; two long suits beat one, since the hand is valued at its best strain and no-trump counts
every suit's length at once. The pool of unknown cards is where memory will live: a bot that
recalled its own discards would rule them out and choose more sharply, which is the difficulty
lever below.

**Card play** (`cardPlay.ts`) — a trick is two cards, so the whole trick is decided by the second
one. Following: win with the *cheapest* card that wins, or throw the lowest card of the shortest
non-trump suit, since length is what runs later. Leading: draw trumps while holding four or more
and the opponent has not shown void; otherwise cash a card nothing outstanding can beat, longest
suit first; otherwise lead low from length. "Nothing outstanding can beat it" counts the 26 cards
that were never dealt as though they were still out there, so it is too cautious rather than wrong.

**Card play, the second implementation** (`samplingBot.ts`) — every one of those rules is an
approximation of a question that is directly computable once both hands are known, so rather than
sharpen the approximations this guesses the hand it cannot see, many times over, and solves each
guess exactly with `solver.ts`. A card that wins tricks across most plausible hands is the card to
play. This is why the game is two-handed rather than four: one opponent and no partner make a
double-dummy solve small enough to run twenty-five times per card in a phone browser, and remove
most of the usual objection to the technique, which is that each guess assumes the opponents can
also see everything.

Measured, it roughly halves what the bot gives away on defense and wins head-to-head by about 37
points a deal, and it is **what the game against the computer now plays**. The sample count is both the cost and
the difficulty lever, which is a better lever than
heuristic weakness: fewer samples make an opponent that is unsure rather than one that is wrong on
purpose, which is the shape the difficulty question below actually wants.

- **Bot memory is built, and it pays in card play rather than in the draw.** The bot is given the
  cards it threw away — explicit state handed to `chooseDraw` and `choosePlay`, never read from
  engine state, so a forgetful opponent is a matter of passing less. In the draw it is worth
  nothing measurable: 0.6% of decisions change and hand quality moves not at all. In card play it
  is worth 13% of everything the bot throws away, because there the discards are not a bias in an
  average but cards the opponent provably cannot hold.

- **Memory across deals is built too, and it exists only in duplicate.** A rubber never replays a
  stock, so there is nothing to recognise; a session does, and the bot is handed the pairs it was
  offered on the boards it has finished. Two things about the shape rather than the effect. It is
  handed over by the host and never read from engine state, which is the same rule the discards
  follow and is what lets a rung hand over less. And it arrives **unlabelled** — the bot is not told
  which board it is on, because working that out from the cards is most of what a person does on a
  replay. Worth +157 ± 52 points a session, and §1.8 has the rest.

- **Bot memory is a tunable, not a given.** Since discards are not displayed back (§1.4), a human
  will forget some of the 13 cards they discarded and the bot would otherwise never forget
  any of them. Perfect recall is therefore a genuine advantage the bot gets for free, and
  imperfect recall becomes a legitimate difficulty lever alongside play strength. The bot
  interface should treat "what this bot remembers seeing" as explicit state it is given,
  not as something it reads from the engine directly.

#### Bidding by search — the design for v4, not yet built

The bidder is the last of the three decisions still made by counting. `evaluate.ts` produces one
number for what a hand takes in a strain, `bidValue.ts` spreads a fixed-width bell curve over that
number, and every contract is priced against the result. Card play stopped working that way when
`samplingBot.ts` replaced it, and that was the largest single improvement the bot has had. The same
substitution is available here: rather than sharpen the count, guess the hand you cannot see and
solve each guess.

The estimate being replaced explains about **40%** of what actually happens, and the bell curve's
width is one constant applied to every hand — so a flat hand with solid honours and a wild
two-suiter are given the same uncertainty, when the difference between them is exactly what decides
whether to stretch for game.

**One solve answers a whole strain.** Double dummy depends on the strain, not the level: 4♥ and 5♥
are the same position and the same answer. So the cost is (strains considered) × (samples), not
(candidate contracts) × (samples), and because a solution reports both seats, one pass prices this
hand declaring *and* defending — which is what makes pricing a pass, and a double, free.

**Nothing downstream changes.** `bidValue.ts` already takes a distribution over trick counts, prices
each outcome through the engine's own scoring, folds it into the rubber and averages. Today that
distribution comes from `outcomeOdds`. It would come from the samples instead, and `outcomeOdds`,
`TRICK_SPREAD` and much of `evaluate.ts` stop having a job.

##### It has to be an anytime search, and that is a measurement rather than a preference

A fixed sample count cannot work, on any device. Timed at the first call — thirteen cards each,
nothing played, the worst case — twenty-five samples over five strains costs **102ms on the easiest
deal and 5,269ms on the hardest**, a fiftyfold spread on one machine. On the newest iPhone, half of
a dozen runs came in under 500ms and the longest took four seconds.

The cost is set by **hand shape**, not by hardware or by the sample count. A double-dummy search
collapses quickly where there are long suits and clear structure, because many moves are equivalent
and the transposition table keeps hitting; it explodes on flat hands with scattered honours, where
there is little to collapse and the branching stays wide. No per-device tuning of a constant fixes
a fiftyfold shape-driven spread.

So: **sample and solve one at a time, accumulate, and stop at N samples or a deadline, whichever
comes first.** Easy hands get the full count; hard hands get four or five. That bounds the latency
regardless of shape or device, which is the one thing a constant cannot do. Four samples is still a
real distribution and still better than a point estimate with a fixed spread around it.

**The uncomfortable part, stated rather than buried: the expensive hands are the ones that need the
search most.** Flat hands with scattered honours are exactly where a trick count is least reliable,
and a deadline gives them the least accuracy. This design accepts that. If it turns out to matter,
the answer is a longer deadline off the main thread rather than a cleverer constant.

##### What it costs elsewhere

- **Reproducibility.** A deadline makes the same seed play differently on different phones, which
  the seeded engine and the replayable hand log both depend on not happening. The fix is to record
  the sample count each call actually used, beside `strength` in the log; a deal then replays as
  what it was.
- **A worker.** Even a 500ms budget on the main thread is a visible hitch, and off-thread the hard
  hands could afford a second or two. `localSession.ts` computes the bot's action synchronously
  inside the pause before it moves, so this is the first decision that would need moving off it.
- **The disguise.** `DISGUISE_MIN_LENGTH` and its credit are expressed against a counted valuation.
  A searching bidder needs the credit re-expressed or re-fitted; it is not automatically carried
  over.

##### Reading the opponent, as one mechanism instead of three weights

Today the auction is read three separate ways, each fitted on its own: `THEIRS_BID` adjusts what a
suit they named is worth, `THEIR_BID_WEIGHT` blends their claimed level into the defensive estimate,
and the card-play sampler makes a named suit twice as likely to be theirs. Measured, only the level
mattered — the suit inference was worth nothing distinguishable.

Under a searching bidder all three become one thing: **weight each sampled hand by how well it
explains the calls they actually made.** If they opened 4♠ and the sample gives them two spades and
six points, that world is implausible and should count for little. Suit length and claimed strength
both fall out of "would this hand have said that", with nothing separately fitted.

The trap: you need a bidder to ask that question with, and if it is the searching bidder you have
infinite regress. Use the **cheap heuristic bidder as the plausibility model** — a poor
decision-maker but a serviceable model of what somebody would have bid, and it costs microseconds.
And weight rather than reject: most random hands do not match a given auction, so rejection throws
away most of the work.

This is also what makes the bot foolable in the way its own disguise setting assumes, since an
unusual bid would then genuinely mislead it rather than being averaged away.

##### How it would be measured

`bench/rubber.ts` against v3, both seats, `nodouble`, with solver card play on both sides, headlined
on **rubbers won** — and a null control first, because two identical bidders must tie at 50% and
that check has already caught one bench handicapping a seat by twelve points of win rate. Plus
`bench/bidcost.ts` for the latency distribution, read at the maximum rather than the mean.

### 2.2 Human vs. Human, Networked

- Two players on two devices, **both live and connected**. Not asynchronous or
  correspondence play.
- **Table creation, two ways.**
  - **An invite**, which is the way to reach *one particular person*: a player creates a table,
    gets a short link, and sends it however they like. The second player opens it and is seated.
  - **A queue**, which is the way to reach *anybody at all*: both players ask for a game and are
    put together. This was originally deferred — the section read "no public lobby, no
    matchmaking, no discovery", with a quick match queue named as a possible later addition — and
    it is now built. Invites did not go away; they answer a different question.

  The queue is a single Durable Object that holds **no state of its own**: who is waiting is
  whoever currently has a socket open to it. Leaving therefore needs no message and no timeout,
  and a place in the queue cannot outlive the person standing in it. It will not pair somebody
  with themselves — the token catches two tabs on one device, and the account catches the same
  person on two devices.

  There is still **no discovery**: nothing lists tables, nothing lists players, and a code is only
  useful to somebody who was sent it. The queue is the one place two strangers can meet, and
  reaching it costs an account. That is less a doorman than a receipt — there is still no chat and
  nothing to steal — but it does mean everybody standing in the queue is a person rather than a
  browser, which is what makes the result of the game worth recording.
- **Identity: an account to sit down, a device token to hold the seat.** Playing against another
  person requires being signed in — §3.7. The opaque token in `localStorage` still *holds* a seat
  and reclaims it on reconnect, because possession belongs to the browser actually sitting there,
  but who the seat belongs to is the account, and the name across the table comes from the account
  rather than from whatever the device was calling itself.

  This bullet has now said three different things. It first read "no accounts, no passwords, no
  email"; then accounts existed and were strictly additive; now they are required to play a person.
  Each reversal had the same cause, reached more slowly than it should have been: a record of how
  you do against the people you play cannot be assembled out of browsers, and a record most games
  are missing from is not a record. The game against the computer still needs no account, no server
  and no network at all.

  Accepted trade-off, unchanged by any of that: a rubber is bound to the device that started it.
  Clearing browser data or switching phones mid-rubber forfeits the seat, and an account does not
  yet move a game in progress between devices.
- **Server authority is a hard requirement.** The server holds the authoritative game state.
  A client is sent only its own hand, the public state, and the opponent's visible choices.
  The opponent's hand, the undrawn stock and all discards must never cross the wire to a
  client. Because the rules engine is shared code that could run wholly client-side, this
  needs to be an explicit, tested boundary rather than an assumption.
- **Disconnection handling.** A rubber runs long, and iOS Safari suspends backgrounded tabs
  and drops WebSockets when the phone locks or a call arrives. Both players will disconnect
  during a normal session; this is the expected case, not an edge case.
  - Client: heartbeat, plus reconnect-and-resynchronize on `visibilitychange`.
  - Server: state survives the socket. A reconnecting client presents its token and resumes
    its seat with full state.
  - Opponent's view: an explicit "waiting for X to reconnect" state with a visible countdown,
    not a frozen or apparently-dead table.
  - Grace period: **3 minutes**, after which the waiting player chooses to keep waiting or
    end the table.
- **Abandoned rubbers end unscored** and the table is discarded. There are no ratings,
  standings or history to protect.
- **Leaving is the way back, not a preference.** The exit sat at the bottom of Settings for a
  while, which was wrong twice over: Settings is a list of things to *change* and every other row
  in it is a toggle, and nobody hunting for the way out of a game opens a gear icon to find it. It
  is a back control in the top left of the board now, where a phone puts the way back from
  anywhere. This holds in both versions — the game against the computer is left the same way.

  Because that makes it easy to hit, it **asks first**, and the confirmation names what is actually
  lost. That differs by version, so the words come from whoever set the game up rather than from
  the board, which deliberately does not know where it is running: against the computer only this
  browser's deals go, while at a table somebody else is sitting there and their match ends too.
  The one thing the old warning never said is the one thing worth saying.

  It stops asking once the match has been won. There is nothing left to lose by then, and a
  confirmation that guards nothing only teaches people to tap through confirmations.
- **A won match offers to stop, not only to go again.** It used to offer a new rubber and nothing
  else, so the only ways to say *that was the last one* were the buried exit or closing the tab.
  **Done** is the main button, unconfirmed, since the result is already recorded, with
  **Rematch** under it.

  **A rematch is the same match with new cards**: the same opponent, format, length, order and
  scoring as the one just finished, rather than whatever the settings have since been changed to.
  It is offered in both versions. Against the computer it starts at once, at the same difficulty;
  at a table it takes both players, and each is told when the other has asked.

  **Leaving a finished match is declining a rematch, not abandoning one**, and the other player is
  told so. The seat empties identically either way, so the difference is read from whether the
  rubber was complete; without that, somebody who had just won would be told their rubber ended
  with nowhere to keep it, which is both alarming and untrue.
- **Waiting to continue is stated from both sides.** Moving on from a finished deal takes both
  players, so one of them is always waiting on the other, and only the waiting half was ever shown
  — the player being waited *on* saw an ordinary scorepad with no sign that anybody was sitting
  there. Both seats' readiness is already on the wire; it just had to be said.
- **No turn clock in v1.** The risk is a 26-turn draw phase held up by a slow opponent;
  revisit if it proves annoying in practice.

---

## 3. Technical Approach

### 3.1 Stack

TypeScript end to end.

| Piece | Choice |
|---|---|
| Front end | Vite + React + TypeScript |
| Delivery | PWA, installable to the iPhone home screen, full-screen without Safari chrome |
| Styling | Tailwind |
| Animation | Framer Motion — card deal/play feel is most of the perceived quality on a phone |
| Rules engine | Standalone TypeScript package, no UI or I/O dependencies |
| Server (networked version only) | Cloudflare Workers + Durable Objects |
| Accounts, and later results | Cloudflare D1 (SQLite) |
| Transactional email | Resend |
| Static hosting | Cloudflare Pages |

**Phone-first.** The primary target is iPhone Safari. Layout, tap targets and card
legibility are designed for a phone held in one hand; desktop is a scaled-up bonus, not
the design target.

### 3.2 Shared Rules Engine

The single most important structural decision. One engine module implements deal, draw-turn
legality and resolution, auction legality and closure, trick-taking, and rubber scoring —
with no knowledge of UI, network or storage.

It runs in two places:
- **In the browser** for the robot game, where it is the whole game.
- **On the server** for the networked game, where it is the authority.

This is the main reason to choose TypeScript over any other stack: the rules exist once,
not twice, and the two versions cannot drift apart.

The engine must expose a strict notion of a **player's view** of the game state — the
filtered projection described in §1.4. Both the bot and the network serialization consume
that view rather than the full state, which makes hidden-information leaks structurally
difficult rather than merely discouraged.

### 3.3 Server Design

- One Durable Object per table, addressed by the invite code. This maps exactly onto the
  problem: a table is a small, long-lived, singly-addressed piece of state.
- Durable Object storage persists table state, so **an in-flight rubber survives a deploy or
  a restart**. This matters given a rubber can run 45 minutes.
- **Use the WebSocket Hibernation API.** An idle table — one waiting on a player who is
  thinking, or briefly disconnected — is billed no duration at all under hibernation. Holding
  sockets in a normally-running object would burn wall-clock compute for no reason.

### 3.4 Hosting and Cost

Cloudflare's free tier covers the expected usage (family play) with a very large margin.
Verified against current Cloudflare documentation:

- Durable Objects are available on the Workers **Free** plan, SQLite-backed storage only,
  which is what this design uses regardless.
- Free plan allowances: 100,000 requests/day, 13,000 GB-s/day compute duration, 5 GB
  storage, 100,000 storage writes/day. Cloudflare Pages serves the static PWA free.
- Inbound WebSocket messages bill at a 20:1 ratio; outbound messages and protocol pings are
  free. A deal is roughly 70 inbound messages (26 draw turns, ~15 calls, 26 cards), so a
  five- or six-deal rubber bills as roughly **20 requests**.
- Duration is the only allowance worth designing around, and hibernation reduces idle cost
  to zero. Even without hibernation the free duration allowance would cover roughly 35
  rubbers a day.
- D1 is on the free plan as well: 5 GB storage, 5 million rows read/day, 100,000 rows
  written/day. Accounts cost a handful of rows per sign-in and one row read per session check,
  which does not register against any of those.
- Resend's free plan sends 3,000 emails a month, capped at 100 a day, from one custom domain.
  A sign-in link is sent once per device rather than once per game, so the daily cap is the only
  one that could ever bind, and only if something were wrong.

Sources: [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

Deliberately avoided: free tiers that spin down on idle (e.g. Render's). Cold starts drop
WebSockets, which is fatal for a live game.

### 3.5 Build Order

1. Rules engine, with unit tests — draw, auction, play, rubber scoring. Headless.
2. Robot version end to end: UI, one heuristic bot, playable on the phone. Ships standalone
   with no server.
3. Networked version: Durable Object, invite links, reconnection.

Nothing about phase 3 blocks phases 1 and 2, and the game is fully playable after phase 2.

### 3.6 Development and Testing

Development happens on Windows, in desktop Chrome. An iPhone is not needed for day-to-day work.

**Normal loop**
- Vite dev server with hot reload; Chrome DevTools device toolbar set to an iPhone preset for
  correct viewport dimensions and touch event emulation.
- Two-player networked testing: one normal Chrome window plus one incognito window. Separate
  `localStorage` means separate tokens, so they are genuinely two seats rather than one player
  twice.
- Rules engine is headless and unit tested, so the bulk of the game logic needs no browser at all.

**What desktop Chrome cannot verify.** Chrome's iPhone emulation changes the viewport, not the
rendering engine — iOS Safari is WebKit, not Blink. The following are only answerable on a real
device, and there is no Safari on Windows to substitute:
- Safe-area insets around the notch and home indicator.
- Viewport height as the URL bar shows and hides (use `dvh`, not `vh`).
- Scroll rubber-banding, tap highlight, and general touch feel.
- Hit-target sizing and whether cards are comfortably tappable one-handed.
- PWA installation: home-screen install, standalone display mode, splash screen, status bar styling.
- Background suspension dropping the WebSocket — which is the exact behavior §2.2's reconnection
  design exists to handle, and which desktop Chrome will not reproduce.
- **Where a sign-in link opened from Mail actually lands.** Checked, and the answer was the wrong
  place: iOS opens it in the default browser, and an app on the home screen has storage of its own,
  so the session arrives somewhere the app cannot see it. §3.7 now sends a typed code instead, and
  sends no link at all to an installed app. Worth restating as the general lesson rather than the
  specific bug — **anything that leaves the app and comes back cannot be assumed to come back to
  the same app**, and desktop Chrome will agree that it does every single time.

**Required tooling for the above**
- A **dev-only control that force-drops the WebSocket**, so reconnection is exercised deliberately
  rather than assumed to work. This is not optional; it is the only way to test the reconnect path
  on a schedule.
- A **dev-only "skip phase" control** that plays whatever phase is in progress out at once, and
  stops when the deal moves on. Twenty-six draw turns and thirteen tricks are the game, and they
  are also the wrong thing to sit through on the way to checking something in the scoring for the
  tenth time — the more so since a rubber runs several deals. It drives the ordinary `applyAction`
  path with both seats decided at random, so nothing about the rules is bypassed and the results
  are ordinary legal results.
- **The dev controls ship in the deployed build, switched off.** Compiling them out was tidy and
  wrong: the phone is where the game is actually judged and where a deployed build is the only way
  to reach it, so the shortcuts were unavailable exactly where they were most needed. They are
  turned on in **Settings**, reachable from every screen, and the choice is remembered — an
  installed PWA launches at its start URL with no query string, so a URL flag alone would not
  survive installation. `?dev=1` still works and wins over the stored value, for the case where
  reaching Settings is itself the thing being tested.
- **Settings also carries the build stamp** — the commit it was built from and when, with a
  trailing `+` when the tree had uncommitted changes. From a phone there is otherwise no way to
  tell a fresh deployment from a service worker still handing back the last one, which turns every
  "did that change land?" into guesswork.

  This is safe to ship because these controls cannot reveal anything a player is not entitled to
  see: they decide both seats at random through the ordinary `applyAction` path, fast-forwarding
  the game rather than opening it up. It stays safe in the networked version because the server is
  the authority there (§2.2) and would simply refuse a client-side skip — which is the test of
  whether a control like this is acceptable at all.
- **A dev-only way to obtain a session without email.** Two-player testing is one normal window
  plus one incognito window, and incognito discards its session every time it closes — so once
  playing a person requires signing in, the ordinary loop costs an email round trip per window per
  run. That would tax every future change to networked play, not merely the change that introduced
  the gate.

  **This is the one dev control that does not ship,** and the paragraph above says why without
  meaning to. A shortcut is safe in a deployed build when the server would refuse it regardless;
  the server cannot refuse this one, since honoring it is the entire point. So it fails the test
  the other controls pass, and is compiled out of the client *and* refused by the server outside
  the development environment — two independent conditions, because one of them will eventually be
  got wrong. The client's condition is `vite dev` rather than a setting, so testing from a phone
  over the LAN still has it while a deployed build never does. Sign-in on a real device is
  therefore always met the way a player meets it.
- On-device access: `vite --host` and browse to the PC's LAN address from the phone (needs a Windows
  Firewall allowance). Service workers require HTTPS, so testing the *installed PWA* specifically
  needs an HTTPS tunnel such as `cloudflared`.

**A script is not a browser, and saying "verified" on the strength of one is a mistake this project
has already made.** `curl`, Node and PowerShell send the request you asked for. A browser sends a
preflight first, refuses to attach headers it was not given permission for, and enforces an origin
policy none of those tools have. Sign-in shipped with `Authorization` missing from
`Access-Control-Allow-Headers`: every script passed, and in Chrome the session check never left the
page — so signing in appeared to work and the app still could not tell who you were. Anything
touching CORS, cookies, storage or the service worker is only tested once it has been done in a
browser.

**Real-device checkpoints.** Two planned, rather than continuous device testing:
1. Before the phone layout is locked down (end of phase 2).
2. Once networking works, to validate reconnection against real iOS backgrounding (end of phase 3).

### 3.6a What You Are Playing

Four cells, and five games behind them. A **rubber** as §1.7 describes it, whose length — first to one
game or to two — is chosen on the line beneath rather than as a format of its own: a single game is a
rubber that stops early, not a different kind of match, and putting it beside the others made the row
mix categories. A **mirror** of §1.9. And the two duplicate formats: **Replay** of §1.8 and **Doop**
of §1.8a.

A rubber is the game this was built to play; the one-game length exists because a rubber runs the
better part of an hour and not every sitting has that in it; duplicate exists to take the luck of the
cards out of the result; and a mirror does the same thing over a match short enough to finish in one
sitting.

**Replay and Doop are separate choices, drawn as a pair.** They are two formats and each is one tap —
not a cell you pick and then configure, which would put the choice a step further away than the other
three and make one of the four behave unlike the rest. But they are far more like each other than like
anything else on the row: a board is a seed, vulnerability is prescribed, a deal settles where it is
played, a board is one signed figure, and both read it through the same points-or-IMPs setting. Only
the source of the comparison differs. So **the row shows the pairing rather than stating it** — the two
sit in a container of their own, so they read as two ways of doing one thing, and the word
**Duplicate** is carried by the line beneath, which is where the explaining already happens. A caption
over the pair was the alternative and costs height on the one screen that must not scroll, to say what
the grouping already shows.

**The names are constrained by the fourth cell**, which is a width measurement rather than a matter of
taste: four cells in a phone's column leave about seventy pixels each, or roughly seven characters
under the padding, so nothing on this row can be as long as "Duplicate". **Replay** is this codebase's
own term for what §1.8 does — the replay hands each seat the other stream — and names the mechanic
honestly: you play the board, then play it again from the other side. **Doop** is what real bridge calls what §1.8a
adds — a way to get duplicate's comparison at a single table, by playing boards that have already been
played and scoring against what the people before you made of them. It was **Field** first, after the
bridge word for the set of results you are ranked among; that word is still the right one *inside* the
format and is used throughout this section, but it named the yardstick rather than the game. Four
characters, so the cell budget above is nowhere near binding.

**Nothing stored is re-modelled.** Replay keeps `"duplicate"`, so every session already recorded stays
in the same rating pool and on the same screens; Doop is a value of its own, because it is a different
match with a different result and pooling the two would be the mistake the rating pool exists to avoid.
**Its stored value is `"field"` and stays that way** — the name is drawn in the UI and nowhere below it,
which is the same relabelling-not-re-modelling constraint the one-game length respected, and for the
same reason: `ratings.ts` keys on the stored string, so renaming the value would move every recorded
session out of its pool.
The grouping is drawn on the row and is not a thing that is stored.

**Doop is playable at a table, and it needs both seats.** §1.8a scores each seat against its own
stream's field and compares the two percentages, so a head-to-head is the classic pairs arrangement
rather than an exception to the format. What it cannot do is happen to somebody: it is played on boards
that have already been played, so being dropped into one unasked means meeting a stock a stranger may
have met before. It therefore sits **last in the ordering, below Duplicate** — nothing outranks a seat
that did not ask for it — and a table settling on Doop needs boards **neither** seat has met, which is
the one extra thing the server has to arrange that no other format asks for.

**Chosen on the home screen, above the buttons that start a match, and not in Settings.** The test is
not *when* a setting is read — every one of these is read once, when a match starts — but **how often
the answer changes.** This changes from one sitting to the next; how hard the computer plays, which
release it is, and the two dials beside them are set once and left for months, so they stay in Settings
and keep their "takes effect on the next match" caveat, which is fair for something touched twice a
year. Two things a Settings row could not do: a format nobody has heard of stays unheard of behind a
gear, and there is no staleness to explain when the control sits directly above the button that
consumes it.

**One row, not one per action.** The two ways of starting a match would each carry their own copy of
the same options, and two controls for one preference is a preference that can disagree with
itself. Joining a table takes the format from the table it is joining, so it needs none.

**A duplicate session's length is chosen with it, in deals**, on a line under that row whose height
never changes. In deals rather than boards because how long is this game is the question being
answered, and it is how a rubber is experienced too. A field session's length is the same control read
as boards, since §1.8a plays each board once, and it carries no even rule — nor the points-or-IMPs
choice, which reaches Replay alone. That line is not blank for the other formats — it says what a rubber
and a single game are, which is the explanation the Settings row's own description used to carry. Its
constant height is the point: a control that appears and disappears shifts the primary button out from
under the thumb reaching for it, which this did twice before it was fixed.

**A single game pays 300.** Rubber bridge has no bonus for winning a *game* — its 700/500 is
specifically for taking the rubber — so a single game played by the rubber rules would end with no
bonus at all and be settled on trick points alone. The 300 is Chicago's non-vulnerable game bonus,
and it is the one convention here borrowed from another form of the game. Everything else is
unchanged: the same trick values, the same part-scores accumulating to a hundred, the same line.

**Nobody is ever vulnerable in a single game**, and this is the substantive consequence rather than
a detail of the implementation. Vulnerability is having won a game, and in this format winning a
game ends the match — so every deal is played non-vulnerable, and the doubled vulnerable penalties,
the vulnerable slam bonuses, and the whole pressure of being vulnerable while the opponent is not
simply never arise. A shorter match is also a flatter one.

**At a table with somebody else, two rules settle it, and they answer different questions.**

*Which game* resolves by a **total ordering: mirror, then a rubber or a game, then replay, then
field.** The higher of the two preferences is what gets played, so a disagreement always has an answer and nobody
is left unpaired for a preference. This replaced a rule where duplicate and mirror each needed *both*
seats and anything else fell back to a rubber — sound at an invite, where two people who know each
other can simply agree, and bad in a queue, where somebody asking for a session either waited for a
stranger who wanted the same thing or was handed a rubber with nothing saying why. **A rule that
leaves somebody waiting is worse here than one that hands them a neighbouring game.**

Doop is last and replay second to last, and the ordering is by how far each is from the game
everyone else came for. Doop goes below replay because it is played on boards that have already
been played: being handed one unasked means meeting a stock somebody else may remember, which is a
worse thing to be dropped into than a session of fresh ones. Replay is below the rubber for the
reason duplicate always was — a board is a scoring unit, the deals repeat, and being dropped into
one unasked is being dropped into a different evening. So in practice it still takes both seats,
since nothing outranks somebody who did not ask for it. Mirror is first because it is the least
imposing thing that is not a rubber: rubber scoring, a line, a part-score, a race to a hundred, over
deals that come back once. The cost, stated because it is the one asymmetry the old rule existed to
avoid — somebody who asked for a single game and meets a mirror gets about twice what they asked
for, which is a rubber's own length.

*How long* is separate and always takes the **shorter** of what the two asked. Deliberately not
symmetric: somebody who wanted one game and is held in a rubber owes the best part of an hour they
never agreed to, while somebody who wanted a rubber and gets a game can simply play another. The two
mistakes are not the same size. It is read off both seats whichever format won, since a client sends
every preference it holds rather than only the one matching its own choice.

This also means the queue matches **right away** and needs no matching on format or on length — a
table settles both once two seats are filled, so nobody waits to be paired for the sake of it.

The preference is read **when a match starts** and never again. Changing the setting cannot move
the goalposts on a sitting under way, and a player reconnecting mid-match carries no authority over
it.

### 3.6b The Open Discard — withdrawn

**Built, played, and taken back out. There is one draw rule again and §1.2 is it.** This section is
kept because deleting it would leave the reasoning that produced the rule looking unanswered, and
because deals already in the hand log were played under it.

**What it was.** The top of the discard pile lay face up, so a turn offered three cards and took one:
card 1 face up, card 2 sight-unseen, and the pile's top — always the opponent's own last discard,
since turns alternate and every turn ends by covering the pile with a card the acting player threw.
Taking the pile threw *both* of the turn's own cards, so two cards still left the stock every turn and
the deck still exhausted exactly on turn 26. Settings offered it as "Draw style", two cards or three,
off by default.

**Why it was built.** The draw phase has no interaction in it. A turn spends two stock cards whichever
card is taken, so nothing either player does changes what the other is offered — twenty-six of a
deal's fifty-two decisions, and most of its playing time, are two games of solitaire running side by
side. The variant made the card you throw a card they may pick up, so rejecting a good card stopped
being free and keeping a card you did not want in order to deny it became a real move.

**Why it went.** Played, it made the draw *less* strategic rather than more. The keep-or-reject
against an unseen pool is a bet with a real price; a face-up card with a known value mostly answers
itself, so the interesting decision was crowded out by an easy one a quarter of the time. The
interaction was real and what it displaced was worth more.

**The complaint it was built for still stands, and duplicate is the better answer to it.** The
variant tried to make the draw interactive. Duplicate makes it *scored*: thirteen private decisions
against a shared stock stop being solitaire the moment somebody else's result on the same stock is the
yardstick, which is exactly what duplicate bridge does to a bidding decision. The interaction moves
into the comparison rather than into the pile — and it costs the base game nothing, where the variant
charged it a decision a turn.

**What its removal was worth beyond the rule itself.** It was the only thing in the game that widened
what a seat may be told: `drawRevealFor` named the card the opponent lifted off the pile, and
`packages/protocol/test/snapshot.test.ts` carried a conditional permission for it. §2.2's projection
has no exceptions again — whose turn it was is the whole of the permission.

**What stays.** `DEFENSE_SHARE` was found by watching the three-card draw and is not about it: a
growing hand was valued purely as declarer in its best strain, so a low trump outscored an ace, which
is wrong under either rule. And logged deals may still carry `rules: { openDiscard: true }` —
`bench/hands.ts` keeps them separable rather than pooling them with deals of the game as specified,
since a deal where the pile could be taken is a different game from one where it could not.

### 3.6c Game Speed

One pace governs the draw's twenty-six turns and the beat a finished trick sits before the next one
starts, as a single multiplier over `game/timing.ts` — they are one budget rather than two settings,
since the pause before the opponent acts is derived from the animation it has to wait out.

**Fast by default, and that is now an answer rather than a guess.** Whether twenty-six repetitions of
one decision read as deliberate or as waiting was the longest-running open question in this project —
it is why the draw screen went onto a phone as early as it did — and no bench has an opinion about it.
Playing it settled it: fast, which is what it had defaulted to all along.

**The control is an ordinary setting, not a testing one.** It sat behind the playtester flag while it
was still a question. Closing the question does not delete the row, because what is left is a real
preference — and it matters more now the game is shared beyond the family, since the fastest pace is
not the right one for somebody meeting the draw for the first time. That is precisely who §1.3a's
walkthrough is written for, and behind the flag they could not have reached it.

### 3.7 Accounts and Sign-in

Listed as out of scope for v1 (§4) and built anyway, because the thing actually wanted — *how do I
do against each of the people I play* — cannot be built without it. A record has to attach to a
person, and a `localStorage` token is a browser rather than a person: it dies with cleared site
data and does not follow anyone to a second device.

**An account is required to sit down with another person.** This reverses the rule the section was
built around — *an account never gates a game* — and the reversal is the substance of it rather
than a detail. A record of how you do against each person you play is written at the moment the
game is played and cannot be reconstructed afterwards, so an account that is optional at that
moment yields a record that is mostly holes: most seats anonymous, a column of opponents all called
"Player", and nothing for the next game to attach to. Without the gate the feature does not
half-work, it does not work.

What the old rule was protecting is still real, and scope protects it now instead. The game against
the computer needs no account, no server and no network, and it is what somebody sees before
deciding whether this is worth handing over an email address for. Nothing gates that.

**The gate is on sitting down, not on staying seated.** A rubber runs long, and a session can
expire or be invalidated underneath one. A reconnecting player presenting a token that matches a
seat at the table resumes it whatever their session says. The alternative is that rotating a secret
or shipping a deploy takes a game away from somebody in the middle of it, which is a worse failure
than the one the gate prevents. The older sentence below — a stale session should cost somebody
their attribution, not their game — survives, scoped now to the reconnect.

**An invite costs a round trip, and that price is paid deliberately.** The old text said somebody
opening an invite should be seated in seconds rather than standing in front of a sign-up, and that
objection was not wrong; it was outweighed. This is a game for a family who play each other
repeatedly, where signing in happens once per device and lasts a year, and where wanting a record
at all meant wanting to compare it with the same handful of people. A one-time cost amortised over
years buys the thing the app is for.

The cost is real enough to design around rather than wave through. A link that arrives after the
tab it was meant for has gone is a dead end unless the destination survives the round trip, so it
survives twice over: stashed locally when the link is requested, and encoded in the link itself.
The local copy covers the ordinary case; the encoded one covers asking on a laptop and opening the
mail on a phone, where there is no local copy to find. Either way the sign-in screen says what it
is asking *for*, because joining a particular table is a different sentence from a bare email box
and the person reading it was in the middle of being invited.

**Email and a code, no passwords.** A password would mean storing a hash, building a reset flow —
which is a magic link with extra steps — and asking family to invent a password for a card game.
Email is the one identifier people can already receive something at, and what arrives there *is*
the proof: it reached somewhere only that person can read.

**The code is the credential; the link is a convenience.** It began the other way round, and a
phone corrected it. iOS gives an app added to the home screen its own storage, separate from
Safari's — so a link opened from Mail signs *Safari* in and leaves the installed app exactly as it
was, with the link then spent, because one works only once. This is not something carrying the
destination in the link can fix: the session is real and sitting in a container the app cannot see.
It was found the first evening the gate was live, on the first real device, by the person who
built it.

A code goes the other way. It is carried by the person *into* whichever app asked for it, so it
signs in the thing they are actually looking at, and it works when the mail is read on a different
device entirely. It is the same alphabet as an invite code and chosen for the same reason — read
off one screen, typed into another.

So **a request from an installed app is sent no link at all.** Offering one there is offering
something that cannot work, and the person who taps it ends up signed in somewhere they were not
using. From a browser tab both are sent, since there the link is genuinely one tap.

**Six characters is enough because a guess needs the address too.** A code is looked up by address
and code together, so it cannot be attacked without knowing who to attack, and five wrong tries
burn every outstanding code for that address. The count rises on every attempt rather than on every
failure — otherwise the cheapest attack is the one that never matches. The remedy for being burned
is asking for another, which is why this is not a lockout.

An email address and a display name are the only personal data held. No marketing, nothing else.
The address is lower-cased on the way in, so one person cannot end up with two accounts and one
confusing history.

**The name is on the account, and it is there because the alternative was showing an address.** The
accounts table was built with no name in it deliberately, and the consequence was a record screen
that identified an opponent by their email — the only place in the app where one player was shown
another's personal data, and it happened purely because there was nothing else to print. A name is
what somebody wants to be called across a table; an address is a credential that happens to be
readable. The name is asked for once, after the first sign-in, so that a person joining a table
already has one instead of being asked for it while somebody waits.

**A link works once and lasts ten minutes.** Only a hash of the token is stored, so a copy of the
table grants nobody a login. Single use is enforced by the write itself — the statement marks the
row used and requires it to be unused in the same breath, so two taps on the same link cannot both
succeed and there is no transaction to get wrong.

**Ten outstanding links per address per fifteen minutes, and forty per IP per hour.** The address
limit was five, and five was sized as a brake on an optional convenience. It is the wrong shape for
a gate: somebody who taps "send again" twice because nothing arrived would be locked out of
*playing*, not merely out of signing in, and an impatient person is not the threat. The threat is a
script, and a script uses a different address every time — so the per-address limit never protected
the send quota at all. The limit that does is per-IP, and it did not exist while exhausting the
quota only cost money. It exists now that exhausting the quota takes the app down.

Two details that were wrong at first and are worth keeping right. A link that failed to send is *deleted*, so it
does not count: the row must be written before the mail is attempted, because the token has to
exist before it can be sent, but a row for a message that never left records nothing and holding it
against the next attempt punishes somebody for our fault. And being turned away is now **said out
loud**, with how long to wait. That admits the address has asked recently, which is a small thing to
give up, and the alternative is worse — a silent refusal makes the app claim a link is coming when
it is not, which is indistinguishable from mail going missing and sent this exact feature's
debugging down the wrong path for an evening.

**A sign-in link is never logged.** A live link in the logs is a credential in the logs. One was
added deliberately for a single round of end-to-end verification and removed immediately after,
which is the only form that is acceptable.

**Signing in claims the device token rather than replacing it.** The token exists before any
account does — it is what seated the player and what any record is already attached to. An account
whose first act was to discard the history it was created to keep would be worse than no account.

**Signing out mints a new one.** Claiming a token and then leaving it in place meant the next
account signed in on that device inherited the previous one's anonymous history. That was harmless
while an account was optional and sharing a device was unusual. It is neither once every game
against a person is attributed and the device in question is the one the family passes around.

**Sessions are signed, not stored.** An HMAC over the account id and issue time, held by the
client. Nothing to look up per request and no session table to leak; the signature is what makes it
trustworthy. Sessions last a year, because signing in should be something done once per device.

The cost is that rotating the signing secret invalidates every session at once. That was accepted
when it meant everybody quietly lost their attribution; it now means nobody can play a person until
every device has redone the email round trip. It is still the only revocation mechanism there is,
and the client still drops a session the server refuses rather than carrying a string that can
never work again — but it is an outage now rather than an inconvenience, and worth knowing before
reaching for it. A game already under way is not affected, since a seat is resumed by its token.

**Asking for a link never reveals whether an address is known here.** The answer is the same
either way.

**Accounts live in D1, not in a Durable Object.** A Durable Object is right for one live table:
small, long-lived, strongly consistent, singly addressed. It is precisely wrong for "my record
against everyone", which is a query across many players and many tables — the one question no
per-table object can answer.

**Mail goes out as `play@ericonice.com`,** the domain Resend has verified. SPF, DKIM and DMARC are
published; DMARC sits at `p=none` with a reporting address, which asks receivers to report without
acting, so nothing can break while the reports are watched.

It was first written to send from `play@send.ericonice.com`, reasoning that a subdomain keeps the
game's sending reputation apart from anything the domain's owner sends themselves. That is a real
technique and this was not it: the `send.` records Resend asks for are the parent domain's return
path and SPF, not a domain in their own right, and Resend answers a `From:` on one with a flat 403.
Doing it properly means verifying `send.ericonice.com` as a domain of its own, and the free plan
verifies one. Worth revisiting only if this ever sends enough mail for reputation to matter.

**Sending failures are reported.** Every message was rejected for the first stretch of this
feature's life and nothing said so: the endpoint answered "ok" whatever happened, on the reasoning
that a uniform answer is what stops a stranger probing which addresses have accounts. That
reasoning is right about the *address* and wrong about the *server* — a refusal to send is a fault
on this side and reveals nothing, so it now returns a failure and the screen says so. Being unable
to send is not a reason to tell somebody their link is on its way.

**A seat records the account holding it, and never takes that on trust.** The session travels in
the `join` message rather than a header, because a browser cannot set headers on a WebSocket. The
table verifies the signature itself before believing any of it — a seat that merely *claimed* an
account would make the record it produced worthless, which is the whole reason for having accounts.

The name is read from that verified account too, and no longer travels in `join` beside it. It used
to, which meant a seat could call itself anything at all; the same reasoning that stops the server
believing a claimed account id stops it believing a claimed name. This also removes the several
places that separately decided what to call somebody who had not set a name, since there is no
longer any such person at a table.

What a seat is *held* by is still the device token. Signing in does not let a second device take
over a rubber in progress; that stays out of scope (§4), and keeping the two separate means the
account decides attribution while the token decides possession.

A session that fails for any reason — absent, forged, altered, or signed with a secret since
rotated — no longer seats the player anonymously. It refuses a join at a table they are not already
sitting at, and resumes the seat if they are: possession by token, permission by account. The
sentence this replaces said a stale session should cost somebody their attribution rather than
their game, and that is still the rule on the second half of it.

The queue uses the same verified account to avoid pairing somebody with themselves, and every
socket in it now carries one, so that no longer depends on the token happening to catch it. The
token still catches two tabs on one device; the account catches the same person on two devices.

**Results attach to the account id, not the email.** The id is the stable key; the address is a
property of the account that a display joins back to. Copying an address into every result would
make it a duplicate of something that can change.

**The record is its own screen**, reached from the home screen rather than shown inside Settings.
Settings is where you go to *change* something and every row in it is short and bounded; the record
grows with every person played and doubles again because rubbers and single games are counted
apart. Scrolling past a scoreboard to reach a theme switch is the wrong way round. Signed out, the
screen explains what an account buys instead of showing nothing, which makes it a reason to sign in
rather than a dead end.

**A robot rubber records which computer it was played against.** The bot is versioned from v1, and
each version carries a name shown in Settings — hockey players in alphabetical order by first name, so the
ordering is obvious to anybody reading a list of them. The name appears there and nowhere else:
across the table the opponent stays the computer, because a first name in the seat opposite
promises a personality that is not there.

This exists for the same reason accounts do. A record against "the computer" pooled across every
version there has been describes an opponent nobody ever played, and the bot changes enough between
versions to make that a real distortion rather than a pedantic one. It cannot be applied backwards:
rows written before the column have no version and never will, and null there means *before
versions* rather than *unknown version*. A report that omits the version is still accepted, because
the service worker keeps older builds in circulation and a rubber somebody actually played is worth
recording whether or not their client knew to name its opponent.

**A finished rubber is what gets recorded**, not a deal. A rubber is what people say they won;
nobody asks how many deals they have won. Only completed ones land in the table — §2.2 already ends
an abandoned rubber unscored, which also means a record cannot be improved by walking out of a game
going badly.

Each row keeps both seats twice over: the account signed in at the time and the device token. Every
networked rubber recorded from here on has both, since a seat cannot be taken without an account.
The null accounts are the ones played before the gate, and they are why the token column stays —
the token is what makes those games recoverable, so signing in claims it and the games already
played on that device come along. Storing only the account would have thrown them away, and that is
the whole reason claiming a token was chosen over replacing one.

Because a name can change and a record is read long after the game, the record shows the name the
account has *now*, falling back to the nickname stored on the row only for those older rows that
have no account behind them. The alternative rewrites some of the history and not the rest of it,
which reads as a bug whichever way somebody notices it.

**Rubbers against the computer are kept in their own section.** The row is identical — won, lost,
points either way — because a rubber against the computer is won exactly as a rubber against a
person is. What differs is where the claim comes from: a networked rubber was witnessed by the
server that owned the state and applied every rule, while the game against the computer runs
entirely in a browser (§2.1) and is therefore reported by that browser and taken on its word.
Nothing can make that verifiable without moving the robot game to the server, which would cost it
the one thing it has that the networked game does not — working with no network at all. So the two
are shown side by side and never summed into a single record.

---

## 4. Out of Scope for v1

- Bidding conventions and alerting (meaningless without a partner — see §1.5).
- Defensive carding signals, for the same reason.
- ~~Claiming~~, conceding, undo. **Claiming reversed, see §1.6** — conceding and undo have not.
- ~~Accounts, authentication~~ — **built after all, and now required to play a person**, see §3.7.
  The reason for the reversal is that per-opponent results need somewhere to attach and a browser
  is not a person; the reason for the second reversal, from optional to required, is that results
  which only sometimes attach are not results. The game against the computer needs no account.
  **Cross-device seat recovery stays out:** an account carries a *record* between devices, not a
  rubber in progress.
- Spectators.
- Ratings and hand records. Standings and game history are partly reversed with §3.7: a record
  against each opponent is now the point of having accounts at all, though nothing yet writes one.
- Turn clocks.
- Player-selectable robot difficulty.
- Native App Store distribution. (Expo/React Native is the alternative route if this ever
  becomes a requirement; it costs web polish and build complexity now for a maybe later.)

---

## 5. Open Questions

1. **How much should the bot be allowed to remember? Settled by measurement, in both currencies.**
   Discards are not shown (§1.4), so recall is part of the game and a perfect-memory bot has a real
   edge. Two separate questions turned out to hide inside that one, and they came out opposite ways.
   *Within* a deal, remembering its own discards is worth 13% of everything the bot throws away in
   card play and nothing at all in the draw — and against a whole rubber's outcome it is worth
   nothing at the top of the difficulty ladder and about 76 points at the bottom, because a card
   wrongly left in the pool is diluted across sixty sampled hands and is a sixth of everything the
   bot believes across six. *Across* deals it only exists in duplicate, where it is worth +157 ± 52
   points a session. Both are levers on the ladder rather than fixed properties: the top rung
   remembers everything and the rungs below forget, which is why an old note here asking whether v1
   forgets no longer has a single answer.
2. ~~**Robot bidding approach.**~~ **Settled, and not the way it was framed.** Point counting is
   a tool for finding a *partnership* fit — it answers "how much do we have between us". With no
   partner there is nothing to add up: a bid has to be supported by thirteen cards alone. So the
   bot counts **playing tricks** instead (trump length plus winners in the side suits) and bids the
   most it expects to take.

   Counting winners under-predicts badly, because it credits only the certain cards while length
   and middle cards win tricks too — the more so here, where half the deck is out of play and a
   nine is often high. The estimate is therefore calibrated against measurement rather than
   reasoned about. The fit is in `evaluate.ts` and **wants refitting whenever card play changes**.

   What has changed is what it is fitted *against*. The first three fits used deals the bot had
   itself bid and played, which was circular twice over — the contracts in the sample were the ones
   the previous constants chose, and the tricks were whatever the previous card play managed. Each
   fit disagreed with the one before it. It is now fitted against **par**, computed by the
   double-dummy solver for every hand in every strain whether or not anything would bid it, so the
   sample is the hands rather than the auctions they happened to produce.

   The remaining problem is no longer the fit but the thing being fitted: r-squared is 0.42 and the
   residual is ±1.4 tricks, which no straight line through this feature can improve. Hand
   evaluation is the weak link, and the specific defect and why the obvious fix cannot land alone
   are recorded in `CLAUDE.md`.
3. **Turn clock**, if the untimed draw phase proves tedious in practice (§2.2).
