import { cardId, finishedHandsFor, legalActionsForView } from "@hb/engine";
import type {
  Call,
  Card,
  DealPhase,
  DrawReveal,
  FieldResult,
  Pair,
  PlayerId,
  PlayerView,
} from "@hb/engine";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawPlayout } from "../game/timing.js";
import type { Density } from "../game/identity.js";
import type { GameSession } from "../game/session.js";
import { useGameFeedback } from "../game/useGameFeedback.js";
import { useWakeLock } from "../game/wakeLock.js";
import { AchievementToast } from "./AchievementToast.js";
import { AuctionPhase } from "./AuctionPhase.js";
import type { BoardReviewing } from "../game/boardReview.js";
import { reviewKeyOf, runReviewKey, useBoardReviews } from "../game/boardReview.js";
import { RUN_NAMES, revealTogether, twoRunBoardAt } from "../game/boardRuns.js";
import { BoardReview } from "./BoardReview.js";
import { BiddingOverlay } from "./BiddingOverlay.js";
import { ClaimConfirm } from "./ClaimConfirm.js";
import { ClaimReveal } from "./ClaimReveal.js";
import type { ClaimResult } from "./ClaimResultToast.js";
import { ClaimResultToast } from "./ClaimResultToast.js";
import { ContractBar } from "./ContractBar.js";
import { DealComplete } from "./DealComplete.js";
import { DrawPhase } from "./DrawPhase.js";
import { HAND_HEIGHT, Hand } from "./Hand.js";
import { LastTrickOverlay } from "./LastTrickOverlay.js";
import { LeaveConfirm } from "./LeaveConfirm.js";
import { OpponentPeek } from "./OpponentPeek.js";
import { PlayPhase } from "./PlayPhase.js";
import { PlayToolbar } from "./PlayToolbar.js";
import { ScoreOverlay } from "./ScoreOverlay.js";
import { TopBar } from "./TopBar.js";
import { TwoRunsPage } from "./TwoRunsPage.js";

/**
 * The way out of this match, and what to say about taking it.
 *
 * The board knows nothing about where the game is running, and whether anybody
 * else is told when you walk out is exactly that knowledge — so the words come
 * from whoever set the game up, and this only renders them.
 */
export interface GameExit {
  /** Heading on the confirmation. */
  readonly title: string;
  /** What leaving costs. */
  readonly warning: string;
  leave(): void;
}

export interface GameBoardProps {
  /** How much room the chrome may take — see `Density`. */
  readonly density: Density;
  readonly devTools: boolean;
  /** Null when this match has no exit of its own to offer. */
  readonly exit: GameExit | null;
  /** See `PlayPhase`'s own prop of the same name. */
  readonly matchDetail: boolean;
  readonly peeking: boolean;
  /** See `PlayPhase`'s own prop of the same name. */
  readonly ratings: { readonly mine: number | null; readonly opponent: number | null };
  readonly session: GameSession;
  readonly sound: boolean;
  readonly tapToSelect: boolean;
  /** Whether to draw each side's trick countdown — see `TrickRing`. */
  readonly trickCount: boolean;
  /** Whether a first-time player is walked through the draw — see `walkthrough.ts`. */
  readonly walkthrough: boolean;
  onShowSettings(): void;
}

/**
 * The cards the follow-suit rule allows right now, or null outside the play
 * phase — going by the phase this seat is *shown*, not the engine's, since the
 * engine has already moved on by the time an auction close is still being
 * held open. The engine's own phase would light these up against whatever the
 * computer just led, in sync with a screen the player has not reached yet.
 *
 * Not blocked by `GameSession.trickAwaitingDismissal`, on purpose: a tap on a
 * card in hand is already the deliberate "I have seen enough, move on" a tap
 * on the table would have been, so it plays immediately rather than asking
 * for that as a separate motion first — see the `onPlay` that dismisses
 * alongside it.
 */
function playableCards(view: PlayerView, shownPhase: DealPhase): Card[] | null {
  if (shownPhase !== "play" || view.toAct !== view.me) {
    return null;
  }
  return legalActionsForView(view).flatMap((action) =>
    action.type === "play" ? [action.card] : [],
  );
}

function CurrentPhase({
  handOriginRef,
  matchDetail,
  onDismissTrick,
  onDone,
  onHandsSettled,
  onShowingStandingChange,
  onStartPlay,
  peeking,
  phase,
  ratings,
  reviews,
  revealedHands,
  session,
  trickCount,
  walkthrough,
}: {
  readonly handOriginRef: React.RefObject<DOMRect | null>;
  /** See `GameBoardProps`. */
  readonly matchDetail: boolean;
  onDismissTrick(): void;
  readonly onDone: (() => void) | null;
  /** See `PlayPhase`'s own prop of the same name. */
  onHandsSettled(): void;
  /** See `PlayPhase`'s own prop of the same name. */
  onShowingStandingChange(showing: boolean): void;
  /** Non-null only while the closed auction — or the deal's last trick — is waiting to be dismissed. */
  readonly onStartPlay: (() => void) | null;
  readonly peeking: boolean;
  readonly phase: DealPhase;
  /** See `PlayPhase`'s own prop of the same name. */
  readonly ratings: { readonly mine: number | null; readonly opponent: number | null };
  /** See `PlayPhase`'s own prop of the same name. */
  readonly reviews: BoardReviewing;
  /** See `PlayPhase`'s own prop of the same name. */
  readonly revealedHands: Pair<readonly Card[]> | null;
  readonly session: GameSession;
  /** See `GameBoardProps`. */
  readonly trickCount: boolean;
  /** See `GameBoardProps`. */
  readonly walkthrough: boolean;
}): React.JSX.Element {
  const { lastDraw, lastTrick, matchComplete, nextDeal, score, standing, view, vulnerable } = session;

  switch (phase) {
    case "draw": {
      return (
        <DrawPhase
          lastDraw={lastDraw}
          opponentName={session.opponentName}
          ratings={ratings}
          thinking={session.thinking}
          peekLastDraw={peeking ? session.opponentLastDraw : null}
          peekPending={peeking ? session.opponentPending : null}
          showingTheirCards={peeking && session.opponentHand !== null}
          vulnerable={vulnerable}
          view={view}
          walkthrough={walkthrough}
          onDecide={(take) => {
            session.act({ type: "draw-decide", take });
          }}
        />
      );
    }
    case "auction": {
      return (
        <AuctionPhase
          opponentName={session.opponentName}
          ratings={ratings}
          thinking={session.thinking}
          view={view}
          vulnerable={vulnerable}
          onCall={(call: Call) => {
            session.act({ type: "call", call });
          }}
          onStartPlay={onStartPlay}
        />
      );
    }
    case "play": {
      return (
        <PlayPhase
          dealBonus={session.dealBonus}
          format={session.format}
          matchDetail={matchDetail}
          ratings={ratings}
          thinking={session.thinking}
          dealScore={score}
          handOriginRef={handOriginRef}
          lastTrick={lastTrick}
          // Null exactly when this deal also finished the rubber — see the
          // prop's own doc comment for why that one stays its own screen
          // rather than folding into this same tap.
          //
          // **And when it finished the first game of a two-game match**, which is the
          // same kind of moment: something ended that the next tap would otherwise
          // walk straight past. Without this the half-time screen was unreachable —
          // the reveal handed you into the second game with nothing having said the
          // first was over.
          onContinue={
            matchComplete || session.halfComplete
              ? null
              : () => {
                  session.dismissTrick();
                  nextDeal();
                }
          }
          opponentName={session.opponentName}
          opponentWaitingToContinue={session.opponentWaitingToContinue}
          release={onStartPlay}
          reviews={reviews}
          revealedHands={revealedHands}
          standing={standing}
          trickCount={trickCount}
          view={view}
          vulnerable={vulnerable}
          waitingToContinue={session.waitingToContinue}
          onDismissTrick={onDismissTrick}
          onHandsSettled={onHandsSettled}
          onShowingStandingChange={onShowingStandingChange}
        />
      );
    }
    default: {
      return (
        <DealComplete
          dealBonus={session.dealBonus}
          format={session.format}
          halfComplete={session.halfComplete}
          matchDetail={matchDetail}
          matchWinner={session.winner}
          matchComplete={session.matchComplete}
          opponentName={session.opponentName}
          opponentRating={ratings.opponent}
          opponentWaitingToContinue={session.opponentWaitingToContinue}
          repeated={session.repeated}
          reviews={reviews}
          score={score}
          standing={standing}
          view={view}
          vulnerable={vulnerable}
          waitingToContinue={session.waitingToContinue}
          onDone={onDone}
          onNextDeal={nextDeal}
          onPlaySameBoards={session.playSameBoards}
        />
      );
    }
  }
}

/**
 * What the phase just left still needs before it can be replaced, or null when
 * it has nothing left to show.
 *
 * All three are the same mistake in three places: a phase ends on a beat the
 * engine has no reason to wait for, so the last thing that happened in it is
 * the one thing nobody gets to see.
 */
type FinalBeat =
  /** Dismissed by hand, because nothing about it supplies a length. */
  | { readonly kind: "dismissed" }
  | { readonly kind: "timed"; readonly ms: number };

function finalBeat({
  claimedFinish,
  entered,
  lastDraw,
  left,
  meIsDeclarer,
  theirCardsShowing,
}: {
  /** True when the deal completed via an accepted claim rather than a 13th trick. */
  readonly claimedFinish: boolean;
  readonly entered: DealPhase;
  readonly lastDraw: DrawReveal | null;
  readonly left: DealPhase;
  /** Only meaningful for an auction that just closed. */
  readonly meIsDeclarer: boolean;
  readonly theirCardsShowing: boolean;
}): FinalBeat | null {
  // The twenty-sixth draw turn becomes the auction the instant it resolves, and
  // on a keep that made card 2 — which §1.3 requires you to be shown — the one
  // card of the phase you never saw.
  if (left === "draw" && lastDraw !== null) {
    return { kind: "timed", ms: drawPlayout(lastDraw, theirCardsShowing).duration };
  }
  // The thirteenth trick is the same shape as a closed auction — dismissed by
  // hand rather than timed, now that every trick is — except when a claim
  // ended the deal early: accepting awards the remaining tricks directly
  // rather than playing them, so there is no freshly completed trick on the
  // table to look at, and holding for one would show whatever partial trick
  // the claim interrupted. `ClaimResultToast` is what tells the claimant what
  // happened instead.
  if (left === "play" && entered === "complete") {
    return claimedFinish ? null : { kind: "dismissed" };
  }
  // And the auction, which is the same shape with no length to borrow: a sweep
  // and a card 2 can be waited out, a closed auction cannot. The contract lives
  // on in the top bar but the calls that reached it do not, so the record of
  // how the deal got priced is what vanishes — unless the pass that closed the
  // auction was this seat's own. That pass already said "done" the instant it
  // was made, and the leader of the first trick is always declarer's opponent,
  // so this seat's own closing pass means it leads next regardless — nothing
  // for a held screen to protect it from. A pass from the other side is the
  // one that needs a beat, since that is the case where the computer leads.
  if (left === "auction" && entered === "play") {
    return meIsDeclarer ? { kind: "dismissed" } : null;
  }
  return null;
}

/** The phase to show, and the way out of it when only a tap will end it. */
interface ShownPhase {
  readonly phase: DealPhase;
  /** Non-null only while the screen is waiting to be dismissed. */
  readonly release: (() => void) | null;
}

/**
 * The phase to *show*, which lags the engine at the end of every phase but one.
 *
 * Holding the outgoing phase gives the last thing that happened in it the same
 * ending as everything before it. What ends the hold differs: an animation
 * supplies its own length, and a closed auction supplies none, so that one is
 * dismissed by hand.
 *
 * Nothing here holds up the *game* — only this seat's view of it. The engine
 * has moved on, the computer goes on taking its turns, and over a network the
 * other seat could not be stopped anyway.
 */
function useShownPhase(session: GameSession, peeking: boolean): ShownPhase {
  const actual = session.view.phase;
  const [held, setHeld] = useState<DealPhase | null>(null);
  const [dismissable, setDismissable] = useState(false);
  const previous = useRef(actual);
  const { lastDraw } = session;
  // The setting alone is not enough: over a network the opponent's cards are
  // never sent to this device, so nothing is showing however it is set. Same
  // rule the draw screen goes by, so the two cannot disagree about whether the
  // turn it is holding the phase open for was animated.
  const theirCardsShowing = peeking && session.opponentHand !== null;
  const meIsDeclarer = session.view.contract?.declarer === session.view.me;

  // Decided during the render that first sees the change, not in the effect
  // that records it. A hold is a pure function of the transition, so there is
  // nothing here to wait for — and waiting costs more than a frame. The effect
  // below runs *after* the render it would correct has been committed, so for
  // that one commit this hook reports the phase the engine has reached rather
  // than the one still on screen: a phase nobody ever sees, that anything
  // reading it from an effect of its own nonetheless does. The victory horn
  // sounded on exactly that — a "complete" that was never a screen — and then
  // again when the screen actually arrived. See `GameSounds.showingFinalScore`.
  const left = previous.current;
  const changed = left !== actual;
  const beat = changed
    ? finalBeat({
        claimedFinish: actual === "complete" && session.view.completedTricks.length < 13,
        entered: actual,
        lastDraw,
        left,
        meIsDeclarer,
        theirCardsShowing,
      })
    : null;

  useLayoutEffect(() => {
    if (!changed) {
      return;
    }
    previous.current = actual;

    if (beat === null) {
      // Also clears whatever an *earlier* transition was holding: a shortcut
      // can reach this phase before that hold's own timer ever fires, and its
      // cleanup then cancels that timer without anything else left to clear
      // `held` — the phase this seat is shown would otherwise stick on
      // whatever it left, forever, with the engine already long past it.
      setHeld(null);
      setDismissable(false);
      return;
    }

    setHeld(left);
    // Set either way: a phase reached by a shortcut rather than by being played
    // out can arrive while an earlier hold is still standing.
    setDismissable(beat.kind === "dismissed");
    if (beat.kind === "dismissed") {
      return;
    }

    const timer = setTimeout(() => {
      setHeld(null);
    }, beat.ms);
    return () => {
      clearTimeout(timer);
    };
    // Only the transition matters; re-running on anything else would reopen a
    // phase the player has already left.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual]);

  return {
    // On the render that first sees a transition, `beat` already says which
    // phase belongs on screen, and `held` is still whatever the *previous*
    // transition left there — so it is deliberately not consulted until the
    // effect above has caught up. Reading it there was a frame of the last
    // phase held open at the start of the next one, which is the same bug in
    // the other direction.
    phase: changed ? (beat !== null ? left : actual) : (held ?? actual),
    // Read off `beat` on that same first render, for the same reason: a screen
    // held open for a tap that has no way to take one, even for one frame, is
    // a button that is there and does nothing.
    release: (changed ? beat?.kind === "dismissed" : dismissable)
      ? () => {
          setDismissable(false);
          setHeld(null);
          // The deal's last trick still sets `trickAwaitingDismissal` — the
          // completed-trick count that flag watches does not know which
          // trick ends a deal — but this hook's own `release` is what stands
          // in for `onDismissTrick` here, since there is no next trick
          // within *this* deal for the flag to be guarding a lead against.
          // Left uncleared, it stays stuck true into the next deal: that
          // deal's count starts back at 0, which is a decrease rather than
          // the increase the flag watches for, so nothing ever notices and
          // clears it there either — and if the computer is first to act in
          // that new deal, it never will.
          session.dismissTrick();
        }
      : null,
  };
}

/**
 * What just happened to a claim *you* made, the moment it is answered.
 *
 * `view.claim` goes from your own seat back to null on both an accept and a
 * deny, and by then the phase already says which: accepting sets it to
 * "complete" in the same transition, denying leaves it "play". Scoped to
 * claims you made — the responder already knows their own answer the instant
 * they tap it.
 */
function useClaimResult(view: PlayerView): { readonly clear: () => void; readonly result: ClaimResult } {
  const [result, setResult] = useState<ClaimResult>(null);
  const previousClaim = useRef<PlayerId | null>(view.claim);

  useEffect(() => {
    const was = previousClaim.current;
    previousClaim.current = view.claim;
    if (was === view.me && view.claim === null) {
      setResult(view.phase === "complete" ? "accepted" : "denied");
    }
  }, [view.claim, view.me, view.phase]);

  // Stable across renders on purpose: `ClaimResultToast` restarts its dismiss
  // timer whenever this identity changes, and play resuming after a denial
  // re-renders the board often enough that a fresh closure every time kept
  // the timer perpetually reset instead of ever actually firing.
  const clear = useCallback(() => {
    setResult(null);
  }, []);

  return {
    clear,
    result,
  };
}

/**
 * Whether the footer owes its own reveal yet — see `PlayPhase`'s
 * `onHandsSettled`, which is what actually flips this.
 *
 * Cleared the moment the deal *leaves* "complete", not when it reaches it.
 * Clearing it on arrival looked equivalent and was not: by then it is already
 * true from the deal before, so the guard against a stale `true` never fired
 * on the one transition it was written for. The reveal of the next deal's
 * thirteenth trick was therefore on screen for the render that finished it,
 * before its own last trick had gone anywhere. A fresh deal is the honest
 * place to reset, and there is no deal in between for it to be wrong in.
 */
function useHandsSettled(view: PlayerView): { markSettled(): void; readonly settled: boolean } {
  const [settled, setSettled] = useState(false);
  const previous = useRef(view.phase);

  useEffect(() => {
    const left = previous.current;
    previous.current = view.phase;
    if (left === "complete" && view.phase !== "complete") {
      setSettled(false);
    }
  }, [view.phase]);

  const markSettled = useCallback(() => {
    setSettled(true);
  }, []);

  return { markSettled, settled };
}

/**
 * The board, for any session.
 *
 * Knows nothing about where the game is running: against the computer it is fed
 * by a reducer in this tab, over a network by a Durable Object. That the same
 * component serves both is the test of whether `GameSession` was drawn in the
 * right place.
 */
export function GameBoard({
  density,
  devTools,
  exit,
  matchDetail,
  onShowSettings,
  peeking,
  ratings,
  session,
  sound,
  tapToSelect,
  trickCount,
  walkthrough,
}: GameBoardProps): React.JSX.Element {
  const [showingScore, setShowingScore] = useState(false);
  const [showingBidding, setShowingBidding] = useState(false);
  const [showingLastTrick, setShowingLastTrick] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [confirmingClaim, setConfirmingClaim] = useState(false);
  // Mirrors `PlayPhase`'s own local `showingStanding` — see its doc comment —
  // so the footer below can stop showing this seat's own thirteen revealed
  // cards for the same beat `PlayPhase` stops showing the opponent's. The
  // match pad is cramped between two hands neither is still about; freeing
  // both is what actually gives it the room the screen has to spare.
  const [showingStanding, setShowingStanding] = useState(false);
  const { view } = session;
  const { phase, release } = useShownPhase(session, peeking);
  const claimResult = useClaimResult(view);
  const handsSettled = useHandsSettled(view);
  // Every board of this sitting that can be looked at again — see `useBoardReviews`
  // for why the client keeps this rather than the wire carrying it. Empty in every
  // format but Doop, a mirror and Replay — and the last two open a board only once it
  // will not come back, which `boardRuns.ts` decides.
  //
  // **Drawn here rather than by the pad that offers it**, because a pad appears in
  // three places — inside the Score overlay, inside `DealComplete`, and inside the
  // reveal's own tap-to-continue area — and a panel owned by the pad is a modal
  // nested in whichever of those it happened to be drawn in. Here it is a sibling of
  // every other overlay, which is what all of them already are.
  const { close: closeReview, reviewing: reviews, showing: reviewingBoard } = useBoardReviews(session);
  /**
   * The board whose panel is open, **resolved once rather than at each of the two
   * places that ask**.
   *
   * They asked separately and could disagree, which is the whole of a fault reported
   * from real play: one decided to hide the Score panel and the other decided there
   * was nothing to draw, so a tap on certain rows left the screen with neither — and
   * because nothing was on screen there was nothing to close, so the open board
   * stayed set and every later tap on the score strip did nothing at all. A dead tap
   * made the score unreachable for the rest of the sitting.
   *
   * One value now, and it is the *result* rather than the index: the panel needs a
   * board to describe, and whether there is one is exactly the question both sides
   * were answering differently.
   */
  const reviewedSummary = session.standing.kind === "field" ? session.standing.summary : null;
  const reviewedBoard =
    reviewedSummary === null || reviewingBoard === null
      ? null
      : (reviewedSummary.results[reviewingBoard] ?? null);
  // A board played twice — a mirror's or a Replay session's — resolved by the same
  // function the pad's rows ask, so a row that offers a board and a page that
  // declines it cannot both happen.
  const twoRunBoard =
    reviewingBoard === null
      ? null
      : twoRunBoardAt(session.format, session.standing, reviewingBoard, view.me);
  // `PlayPhase` unmounts the instant the shown phase leaves "play" — into
  // `DealComplete` on a match or half finishing, or straight into the next
  // deal's draw or auction — and an unmount fires none of its own effects, so
  // nothing else would ever clear this back to false.
  useEffect(() => {
    if (phase !== "play") {
      setShowingStanding(false);
    }
  }, [phase]);
  // Null until the engine's own phase — not the shown one — is complete, so
  // this is already showing throughout the last-trick hold, the same beat
  // `PlayPhase` is still on screen for. Also null for a claimed finish: see
  // `finishedHandsFor`.
  const revealedHands = view.phase === "complete" ? finishedHandsFor(view) : null;
  // True once both hands are actually showing rather than merely available —
  // see `useHandsSettled`. `PlayToolbar` and the footer both key off this: a
  // claim button, a bidding recap, both hands' cards laid bare — none of it
  // is still this deal's to offer once there is no more deal left to act on.
  const showingRevealedHands = revealedHands !== null && handsSettled.settled;

  /**
   * **The strip holds the standing until the reveal is actually on screen.**
   *
   * The engine settles a deal the instant its thirteenth card lands, so the running
   * score moved while the player was still looking at the trick — a placing stepping
   * from 59% to 62% with nothing yet having said why, and, in a Doop session, the
   * "boards not back yet" line appearing beneath it for the length of a round trip.
   * Reported as jitter, which it was: the score changed before the screen that explains
   * it.
   *
   * **Held until the pad is on screen, not merely until the hands are.** Releasing at
   * the reveal was the first attempt and was not enough in a Doop session, because the
   * placing does not move when the board is committed — a session's figure is the mean
   * of its *ranked* boards, so it moves when the **field fetch lands**, which is around
   * or after the reveal. The score still stepped while the player was reading the hands.
   *
   * So the hold runs through the reveal's first stage and releases when the second
   * arrives — the stage that draws the pad, which is where these figures are meant to
   * be read — or when the deal-complete screen is reached, whichever comes first. With
   * `matchDetail` off there is no second stage and the phase change is what releases it.
   *
   * Keyed on `revealedHands` so a **passed-out** deal never holds at all: there is no
   * reveal there to wait for, and a passed-out field board is still a result.
   *
   * The ref is written during render rather than in an effect, which is the rule this
   * file already follows for `useShownPhase`: a hold is a pure function of the
   * transition, and an effect runs after the commit it would have corrected.
   *
   * Only the strip takes it. Everything else that draws a standing — the reveal's own
   * pad, `DealComplete` — is reached after the hold has released, so there is never a
   * moment when two surfaces disagree about the score.
   */
  //
  // **Where the reveal is one screen it releases as soon as the hands are**, because
  // there the pad is on that screen — see `revealTogether`. Holding past it would leave
  // the strip on the old total over a pad already showing the new one, which is the
  // disagreement the hold exists to prevent. In Doop that means the placing can move
  // when the board's field arrives, on the screen whose traveller explains it.
  const boardOnReveal = revealTogether(session.format, session.standing);
  const holdingStanding =
    revealedHands !== null &&
    phase === "play" &&
    !showingStanding &&
    !(boardOnReveal && showingRevealedHands);
  const heldStanding = useRef(session.standing);
  if (!holdingStanding) {
    heldStanding.current = session.standing;
  }
  const shownStanding = holdingStanding ? heldStanding.current : session.standing;
  // The footer's own reading of `showingRevealedHands`: this seat's revealed
  // thirteen are worth the room right up until a tap asks to see the match
  // pad instead, at which point they are competing with it for the same
  // screen rather than explaining anything still on it. `PlayToolbar` and
  // `OpponentPeek` keep reading `showingRevealedHands` unchanged — a deal
  // that is over is over for them regardless of which half of the reveal is
  // currently showing.
  const footerShowsCards = showingRevealedHands && !showingStanding;
  const playable = playableCards(view, phase);
  // The *shown* phase, not the engine's: `DealComplete` is what carries the
  // "You win the rubber" headline, and it is not on screen until the hold over
  // the last trick releases. See `GameSounds.showingFinalScore`.
  useGameFeedback({
    enabled: sound,
    session,
    showingFinalScore: phase === "complete" && session.matchComplete,
  });
  // Unconditional: a match is on screen for as long as this component is
  // mounted, robot game or table alike, and that is exactly the window this
  // needs to cover.
  useWakeLock(true);
  // Captured the instant a card is tapped, before `session.act` removes it
  // from the hand — `PlayPhase` reads this once to aim that card's flight,
  // rather than the fixed point it would otherwise have nothing better than.
  const handOriginRef = useRef<DOMRect | null>(null);

  // The engine's own phase, not the shown one: the toolbar is still on screen
  // for the beat that holds the thirteenth trick after the engine has already
  // moved on, and claiming a deal that is already over is not a real option.
  // `trickAwaitingDismissal` too — offering it the instant a won trick's
  // `toAct` lands is the same early tap `playableCards` guards against, just
  // spent on a claim instead of a lead.
  const claimable =
    view.phase === "play" &&
    view.toAct === view.me &&
    view.claim === null &&
    !session.trickAwaitingDismissal;

  // Once the match is won there is nothing left to lose by going, so the exit
  // stops asking. Mid-rubber it always asks, including between deals — a
  // part-score and two games' history are exactly what walking out throws away.
  const settled = session.matchComplete;

  return (
    <>
      <TopBar
        phase={phase}
        view={view}
        onLeave={
          exit === null
            ? null
            : settled
              ? exit.leave
              : () => {
                  setConfirmingLeave(true);
                }
        }
        onShowSettings={onShowSettings}
        onSkipPhase={
          devTools && view.phase !== "complete" && session.skipPhase !== null
            ? session.skipPhase
            : null
        }
      />

      <ContractBar
        density={density}
        format={session.format}
        handsPlayed={session.dealsPlayed}
        opponentName={session.opponentName}
        phase={phase}
        standing={shownStanding}
        view={view}
        // The complete screen already shows the scorepad in full, so a
        // button that opens the same thing again is not a real option there.
        onShowScore={
          phase === "complete"
            ? null
            : () => {
                setShowingScore(true);
              }
        }
      />

      {/* Just below the scoring section rather than just above the hand: the
          deal these options act on is exactly what `ContractBar` is
          reporting on, so the two sit together instead of the toolbar
          floating next to the footer it has nothing to do with. It no
          longer needs to double as the divider between the table and the
          footer below — the footer draws that border itself now, on every
          phase, rather than only when this was there to supply it.

          Withheld once both hands are revealed: claiming, checking the
          bidding, glancing at the last trick are all things to do about a
          deal still in progress, and this one no longer is. */}
      {phase === "play" && !showingRevealedHands ? (
        <PlayToolbar
          claimable={claimable}
          lastTrickAvailable={session.lastTrick !== null}
          onClaim={() => {
            setConfirmingClaim(true);
          }}
          onShowBidding={() => {
            setShowingBidding(true);
          }}
          onShowLastTrick={() => {
            setShowingLastTrick(true);
          }}
        />
      ) : null}

      {peeking && session.opponentHand !== null ? (
        <OpponentPeek cards={session.opponentHand} />
      ) : null}

      <main className="flex min-h-0 flex-1 flex-col">
        {/* Offered only on the screen that ends a match, where "done" is a real
            answer rather than a way out of something unfinished. */}
        <CurrentPhase
          handOriginRef={handOriginRef}
          matchDetail={matchDetail}
          peeking={peeking}
          phase={phase}
          ratings={ratings}
          reviews={reviews}
          revealedHands={revealedHands}
          trickCount={trickCount}
          session={session}
          walkthrough={walkthrough}
          onDismissTrick={session.dismissTrick}
          onDone={settled && exit !== null ? exit.leave : null}
          onHandsSettled={handsSettled.markSettled}
          onShowingStandingChange={setShowingStanding}
          onStartPlay={release}
        />
      </main>

      {/* Held open through the shown phase rather than dropped the instant
          `view.hand` empties — the last card is played, and so the hand is
          empty, well before the screen actually leaves "play" for the beat
          that lets the thirteenth trick be seen. Unmounting the footer on the
          engine's own timing rather than the shown one was a layout jump with
          nothing left above to fill the space, ahead of the real transition.

          "No cards yet" is true at the start of the draw and a lie at the end
          of the thirteenth trick, where the hand is empty because all of it
          has been played — so that beat gets a blank placeholder, the same
          height as `Hand`'s own empty state, rather than that text.

          The reveal is the one exception, and needs no change to *when* the
          footer shows: the shown phase is still "play" for the whole
          last-trick hold that carries it, exactly like any other trick. Only
          *what* it shows changes — this seat's own thirteen as they stood at
          the start of the deal, in the same spot the now-empty `view.hand`
          would otherwise leave blank. Held back until `handsSettled.settled`
          on top of `revealedHands` itself, so it does not appear until the
          last trick has actually cleared away — see `useHandsSettled`. Before
          that it falls through to the ordinary blank placeholder below,
          which is already exactly right: the hand is empty either way. */}
      {/* Withheld while a board played twice is revealed: there `PlayPhase` lays your
          thirteen directly under theirs, so the two can be compared together, and the
          room this held is what the pad below them scrolls in. See `revealTogether`. */}
      {phase === "complete" || (boardOnReveal && showingRevealedHands) ? null : (
        <footer className="hand-footer border-t border-white/10 pt-1">
          {footerShowsCards ? (
            <Hand
              cards={revealedHands[view.me]}
              highlight={null}
              onPlay={null}
              playable={null}
              tapToSelect={tapToSelect}
            />
          ) : phase !== "draw" && view.hand.length === 0 ? (
            <div style={{ height: HAND_HEIGHT }} />
          ) : (
            <Hand
              cards={view.hand}
              highlight={session.justTaken}
              playable={playable}
              tapToSelect={tapToSelect}
              onPlay={
                playable === null
                  ? null
                  : (card: Card) => {
                      // Read before `session.act`, which is what removes this
                      // very card from the hand — a moment later there is no
                      // element left here to measure.
                      const el = document.querySelector<HTMLElement>(
                        `[data-card-id="${cardId(card)}"]`,
                      );
                      handOriginRef.current = el?.getBoundingClientRect() ?? null;
                      session.act({ type: "play", card });
                      // A harmless no-op unless a resolved trick was still
                      // sitting there — see `playableCards`.
                      session.dismissTrick();
                    }
              }
            />
          )}
        </footer>
      )}

      {/* **Left mounted under the board's own page**, which is opaque and covers it:
          Back is then instant and the list keeps its scroll. It used to be suppressed
          while a board was open, and that was one half of a dead screen — the other
          half being the panel declining to draw, so certain rows left neither on
          screen. Two conditions that had to agree; now there are none. */}
      {showingScore ? (
        <ScoreOverlay
          format={session.format}
          opponentName={session.opponentName}
          reviews={reviews}
          standing={session.standing}
          view={view}
          vulnerable={session.vulnerable}
          onClose={() => {
            setShowingScore(false);
          }}
        />
      ) : null}

      {reviewedBoard === null || reviewingBoard === null ? null : (
        <ReviewedBoard
          at={reviewingBoard}
          me={view.me}
          opponentName={session.opponentName}
          result={reviewedBoard}
          reviews={reviews}
          onBack={closeReview}
        />
      )}

      {twoRunBoard === null || reviewingBoard === null ? null : (
        <TwoRunsPage
          // Keyed on the board so another one opens on its first run again.
          key={reviewingBoard}
          at={reviewingBoard}
          board={twoRunBoard.runs}
          me={view.me}
          names={RUN_NAMES[twoRunBoard.format]}
          opponentName={session.opponentName}
          reviews={{
            first: reviews.kept.get(runReviewKey(twoRunBoard.format, 1, reviewingBoard)) ?? null,
            second: reviews.kept.get(runReviewKey(twoRunBoard.format, 2, reviewingBoard)) ?? null,
          }}
          onBack={closeReview}
        />
      )}

      {showingBidding ? (
        <BiddingOverlay
          opponentName={session.opponentName}
          view={view}
          onClose={() => {
            setShowingBidding(false);
          }}
        />
      ) : null}

      {showingLastTrick && session.lastTrick !== null ? (
        <LastTrickOverlay
          opponentName={session.opponentName}
          trick={session.lastTrick}
          view={view}
          onClose={() => {
            setShowingLastTrick(false);
          }}
        />
      ) : null}

      <AchievementToast unlocked={session.justUnlocked} onDismiss={session.clearUnlocks} />
      <ClaimResultToast result={claimResult.result} onDismiss={claimResult.clear} />

      {confirmingClaim ? (
        <ClaimConfirm
          onCancel={() => {
            setConfirmingClaim(false);
          }}
          onConfirm={() => {
            session.act({ type: "claim" });
            setConfirmingClaim(false);
          }}
        />
      ) : null}

      {/* `toAct` moves to whoever is deciding the instant a claim is offered,
          so this is exactly "a claim is pending and it is mine to answer" —
          the same seam the rest of the board already reads turns off. */}
      {view.claim !== null && view.toAct === view.me && view.revealedHand !== null ? (
        <ClaimReveal
          cards={view.revealedHand.cards}
          claimantName={session.opponentName}
          onAccept={() => {
            session.act({ type: "claim-response", accept: true });
          }}
          onDeny={() => {
            session.act({ type: "claim-response", accept: false });
          }}
        />
      ) : null}

      {confirmingLeave && exit !== null ? (
        <LeaveConfirm
          title={exit.title}
          warning={exit.warning}
          onCancel={() => {
            setConfirmingLeave(false);
          }}
          onConfirm={exit.leave}
        />
      ) : null}
    </>
  );
}

/** The review panel for one board, or nothing when that board has none kept. */
/**
 * The review panel for one board.
 *
 * **Never null**, which is the point: the caller has already established there is a
 * board, and a board always has a field. What this device kept of the deal may be
 * missing, and `BoardReview` says so rather than declining to open.
 */
function ReviewedBoard({
  at,
  me,
  onBack,
  opponentName,
  result,
  reviews,
}: {
  readonly at: number;
  readonly me: PlayerId;
  /** The only way out, because there is only one way in — see `BoardReview`. */
  onBack(): void;
  readonly opponentName: string;
  readonly result: FieldResult;
  readonly reviews: BoardReviewing;
}): React.JSX.Element {
  return (
    <BoardReview
      at={at}
      me={me}
      opponentName={opponentName}
      result={result}
      review={reviews.kept.get(reviewKeyOf(result.board, me)) ?? null}
      onBack={onBack}
    />
  );
}
