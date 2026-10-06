import { totalScore } from "@hb/engine";
import type {
  DealScore,
  MatchFormat,
  MatchStanding,
  Pair,
  PlayerId,
  PlayerView,
} from "@hb/engine";
import { useState } from "react";
import { matchNoun } from "../game/labels.js";
import { ratingChange } from "../game/records.js";
import { Columns, Row } from "./ScoreRows.js";
import { Scorepad } from "./Scorepad.js";
import type { BoardReviewing } from "../game/boardReview.js";
import { FieldPad } from "./FieldPad.js";
import { SessionPad } from "./SessionPad.js";

export interface DealCompleteProps {
  readonly opponentName: string;
  /** True once the other player has asked to move on and you have not. */
  readonly opponentWaitingToContinue: boolean;
  /**
   * What the opponent is rated, or null when nothing has said.
   *
   * Only needed to work out what finishing this match did to *your* rating, and
   * only on the screen that ends one — which is why this takes the number rather
   * than the pair the standing strip takes.
   */
  readonly opponentRating: number | null;
  /** Played back on boards from an earlier match, which the server will not rate. */
  readonly repeated: boolean;
  /** Looking a board up again — see `useBoardReviews`. */
  readonly reviews: BoardReviewing;
  readonly standing: MatchStanding;
  readonly score: DealScore | null;
  readonly view: PlayerView;
  /** True once you have asked to move on and the other player has not. */
  readonly waitingToContinue: boolean;
  /**
   * Finishes here rather than starting another. Null while a match is still
   * running, where stopping is abandoning and belongs behind a confirmation.
   */
  readonly onDone: (() => void) | null;
  onNextDeal(): void;
  /**
   * Plays the finished match's boards back, from the other side. Null when there
   * is nothing to return.
   *
   * A quiet link under "Done" rather than a button beside it: most of the time a
   * finished rubber is the end of the sitting, and this is the one screen it can be
   * offered from.
   */
  readonly onPlaySameBoards: (() => void) | null;
  /** See `GameBoardProps`: whether the end of a match offers to play again. */
  readonly rematch: boolean;
  /** What is being played — the standing cannot say for a two-game match. */
  readonly format: MatchFormat;
  /** Whether the *match* is over, as opposed to the half in progress. */
  readonly matchComplete: boolean;
  /** The first game of a two-game match is over and the match is not. */
  readonly halfComplete: boolean;
  /** Who won the match. Null while it runs, and null for a draw. */
  readonly matchWinner: PlayerId | null;
}

/**
 * The three figures a two-game match ends on, or null for a match that is not one.
 *
 * Read **unreversed**, unlike almost everything else this feature draws. Per deal the
 * unit is the cards, so a seat is compared against whoever held them; across a whole
 * match each player has had both sides of every deal, so the totals compare the
 * players.
 */
function pairFigures(
  standing: MatchStanding,
): { readonly both: Pair<number>; readonly first: Pair<number>; readonly second: Pair<number> } | null {
  if (standing.kind !== "rubber" || standing.previousPoints === null) {
    return null;
  }
  const first = standing.previousPoints;
  const second = totalScore(standing.rubber);
  return { both: [first[0] + second[0], first[1] + second[1]], first, second };
}

export function DealComplete({
  format,
  halfComplete,
  matchComplete,
  matchWinner,
  onDone,
  onNextDeal,
  onPlaySameBoards,
  opponentName,
  opponentRating,
  rematch,
  repeated,
  opponentWaitingToContinue,
  reviews,
  score,
  standing,
  view,
  waitingToContinue,
}: DealCompleteProps): React.JSX.Element {
  /**
   * The match-end screen has moved on from the board just played to the sitting.
   */
  const [showingSession, setShowingSession] = useState(false);

  /**
   * **Whether the *match* is over, which a two-game match's standing cannot say.**
   *
   * Each half is a real single game whose `rubber.complete` goes true when somebody
   * reaches a hundred — and deriving the match from that declares a winner at half
   * time on a format whose entire point is that the first half decides nothing. So it
   * comes from the session, which knows.
   */
  const complete = matchComplete;

  // The pads are the one place the formats genuinely differ, and this screen
  // shows one on all four of its paths — so it is resolved once here rather than
  // branched at each of them.
  const pad =
    standing.kind === "field" ? (
      // **Between deals, the board just played with the session behind a tap; at the
      // end, the session with that board already open.**
      //
      // The staging is right while the sitting is under way — a reveal is about the
      // hand that just finished, and redrawing every earlier board under it buries
      // that in a scroll. It was wrong on the last one. Every other format's final
      // screen *is* its whole pad: a rubber ends on its entire scorepad. A session
      // ended on one board with the result behind a link nobody should have to find,
      // which made this the one format that asked for an extra tap to see how it went.
      //
      // **Every row shut, and the objection that used to answer is answered elsewhere
      // now.** Showing the session here skips the last board's own traveller — which
      // was true, and was why that row opened on mount. The reveal stages that
      // traveller before this screen is reached at all, so opening it again drew the
      // same thing twice in a row.
      <FieldPad
        latest={!complete && !showingSession}
        me={view.me}
        opponentName={opponentName}
        reviews={reviews}
        summary={standing.summary}
      />
    ) : standing.kind === "duplicate" ? (
      <SessionPad onOpenBoard={reviews.open} summary={standing.summary} view={view} />
    ) : (
      <Scorepad
        format={format}
        history={standing.history}
        onOpenBoard={reviews.open}
        opponentName={opponentName}
        previous={standing.previous}
        previousPoints={standing.previousPoints}
        rubber={standing.rubber}
        view={view}
      />
    );
  const pairPoints = pairFigures(standing);
  const noun = matchNoun(format);

  /** The first half of a pair is over: a real moment, but not a result. */
  const halfDone = halfComplete;

  /**
   * **The end of a match is an ending, so its main button is "Done".** It was "New
   * session" for a long time, big and white, with "Done for now" a small link under it
   * — so the natural tap at the end of an hour's play started another hour. Most games
   * end a match on its result with a way home, and this one now does: Home's own Play
   * button starts another in one tap, so offering it here again only made the screen a
   * choice.
   *
   * Two ways to carry on survive, as quiet links, because each can only be reached
   * from here. **At a table, play again**: it is the one way to play the same person
   * again without sending a fresh invite. **After a rubber, the same boards back**:
   * a return match is started from the rubber it returns and from nowhere else.
   */
  const ending = (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      {onDone === null ? null : (
        <button
          type="button"
          className="w-full rounded-xl bg-white px-4 py-4 text-lg font-semibold text-stone-900"
          onClick={onDone}
        >
          Done
        </button>
      )}

      {/* With nowhere to go back to, playing again is the only thing left to offer,
          so it takes the main button's place rather than a link's. */}
      {onDone === null ? (
        <button
          type="button"
          className="w-full rounded-xl bg-white px-4 py-4 text-lg font-semibold text-stone-900 disabled:bg-white/10 disabled:text-white/60"
          disabled={waitingToContinue}
          onClick={onNextDeal}
        >
          {waitingToContinue ? `Waiting for ${opponentName}…` : `New ${noun}`}
        </button>
      ) : rematch ? (
        waitingToContinue ? (
          <p className="text-sm text-white/50">Waiting for {opponentName}…</p>
        ) : (
          <button
            type="button"
            className="text-sm text-white/60 underline underline-offset-4"
            onClick={onNextDeal}
          >
            Play again
          </button>
        )
      ) : null}

      {/* The other half of "Waiting for X…": playing again takes both seats. */}
      {opponentWaitingToContinue ? (
        <p className="text-xs text-white/50">
          {opponentName} wants another {noun}
        </p>
      ) : null}

      {onPlaySameBoards === null || waitingToContinue ? null : (
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            className="text-sm text-white/60 underline underline-offset-4"
            onClick={onPlaySameBoards}
          >
            Same boards back
          </button>
          <p className="max-w-xs text-center text-xs text-white/45">
            The same deals again, with the draw swapped — you get the cards {opponentName}{" "}
            was offered.
          </p>
        </div>
      )}
    </div>
  );

  /** Between deals and at half time: one way on, since nothing has ended. */
  const button = complete ? (
    ending
  ) : (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <button
        type="button"
        className="w-full rounded-xl bg-white px-4 py-4 text-lg font-semibold text-stone-900 disabled:bg-white/10 disabled:text-white/60"
        disabled={waitingToContinue}
        onClick={onNextDeal}
      >
        {waitingToContinue
          ? `Waiting for ${opponentName}…`
          : halfDone
            ? // **Says where you are, not what the mechanic is.** "Same deals back" was
              // true and described the cards; what a player needs at half time is which
              // half they are about to play, and the paragraph above already says the
              // deals come back with the draw swapped. Same words as the strip and the
              // pad, so the three surfaces agree.
              "Play 2nd half"
            : "Next deal"}
      </button>
      {/* The other half of "Waiting for X…". Moving on takes both, and without
          this a finished deal looks the same whether or not somebody is sitting
          there waiting on you. */}
      {opponentWaitingToContinue ? (
        <p className="text-xs text-white/50">{opponentName} is ready</p>
      ) : null}
    </div>
  );

  if (complete) {
    // A drawn match is a third outcome rather than a loss, which duplicate makes
    // ordinary: a board is flat whenever both of its runs score the same, so a short
    // session really is level a fair fraction of the time.
    // From the session, never from the standing. For a two-game match the standing is
    // the *second game's*, and its winner is whoever won that game — so a player who
    // won on the total was being told the computer had taken it. Reported exactly that
    // way, and the recorded result was right all along, which is the worst shape for a
    // bug like this: the screen and the database disagreed and only the screen was
    // wrong.
    const winner = matchWinner;
    const drawn = winner === null;
    const won = winner === view.me;
    // Worked out here rather than waited for. The server is authoritative and
    // the next record fetch confirms it, but the moment worth showing is now.
    // A session is rated like a rubber or a mirror now — see `ratingsFor` for
    // what that concedes (no dedicated duplicate anchor, only the rubber one
    // standing in) — so it earns a line here too. This preview does not yet
    // know the per-match length weight the server applies there, only the
    // account's own settling-vs-settled step, so a long or short session's
    // shown delta can be a rough preview of the real one; the next fetch
    // still confirms the true number, the same tolerance the provisional
    // period already relies on.
    //
    // No rating line for a match on **repeated boards**, though: the computer
    // meets every one of them with perfect recall — which is the argument
    // that used to keep a mirror out too, until it was measured at +17 ± 34
    // rating points and the objection turned out to be about a quantity that
    // is zero. A mirror is rated; "Same boards back" is not.
    // **A Doop session is rated now, so it draws the line like every other format.**
    // It was null while §1.8a left rating open, on the argument that the server would
    // never move a rating for one and a figure here would be inventing a number that
    // never arrives. The server rates it: the field is the corpus bidder's own runs, so
    // placing above 50% is beating that bidder, and its anchor already exists.
    //
    // A match on repeated boards is still null — that exclusion is about the computer's
    // perfect recall of a board it has played, which is a different objection and still
    // stands.
    const rating =
      repeated ? null : ratingChange({ opponent: opponentRating, won });

    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-5 py-4">
        <div className="text-center">
          <h2 className="text-2xl font-semibold">
            {drawn
              ? `The ${noun} is level`
              : won
                ? `You win the ${noun}`
                : `${opponentName} wins the ${noun}`}
          </h2>
          {/* A single game is won one game to nothing by definition, so saying so
              is noise. The margin that means something there is the score. A
              session says how many boards it took, since that is not fixed by the
              format the way a rubber's two games are. */}
          {standing.kind === "field" ? (
            <p className="mt-1 text-sm text-white/60">
              {standing.summary.boardsPlayed} boards, {standing.summary.boardsRanked} ranked
            </p>
          ) : standing.kind === "duplicate" ? (
            <p className="mt-1 text-sm text-white/60">
              {standing.summary.boards.length} boards, {standing.summary.dealsPlayed} deals
            </p>
          ) : standing.rubber.format === "rubber" ? (
            <p className="mt-1 text-sm text-white/60">
              {standing.rubber.gamesWon[view.me]} games to{" "}
              {standing.rubber.gamesWon[view.opponent]}
            </p>
          ) : null}
        </div>
        {standing.kind === "duplicate" || standing.kind === "field" ? null : (
          <div className="w-full max-w-sm text-sm">
            <Columns opponentName={opponentName} />
            {/* **A mirror ends on the same three rows the strip carried all match.**
                Total, then each half — the figures a player has been reading the whole
                time, in the same order, one last time. Above and below the line are
                dropped here rather than kept: at the end of a pair they describe the
                *second half only*, which is a true statement about a thing nobody is
                asking about, sitting directly above the total that decides the match.

                Total leads rather than foots, because it is the verdict. On the strip
                it led for the same reason. */}
            {pairPoints === null ? (
              <>
                <Row label="Above the line" values={standing.rubber.aboveLine} view={view} />
                <Row
                  divider
                  label="Below the line"
                  values={standing.rubber.belowLineTotal}
                  view={view}
                />
                <Row emphasis label="Final score" values={totalScore(standing.rubber)} view={view} />
              </>
            ) : (
              <>
                <Row emphasis label="Total" values={pairPoints.both} view={view} />
                <Row divider label="1st half" values={pairPoints.first} view={view} />
                <Row label="2nd half" values={pairPoints.second} view={view} />
              </>
            )}
          </div>
        )}

        {/* Under the score rather than beside it: the score is what happened,
            and this is what it was worth. Rendered only when every part of it is
            known — a rating change is a claim about a specific number, and half
            of one is worse than none. */}
        {rating === null ? null : (
          <p className="text-sm text-white/60">
            Rating {rating.before} &rarr;{" "}
            <span className="font-semibold text-white/90 tabular-nums">{rating.after}</span>{" "}
            <span className={rating.delta >= 0 ? "text-emerald-300/80" : "text-white/45"}>
              ({rating.delta >= 0 ? "+" : ""}
              {rating.delta})
            </span>
          </p>
        )}

        {pad}

        {/* Only where there is a session still to reveal. A rubber's pad is already the
            whole rubber, and a *finished* session is showing all of itself — so the
            link would either do nothing or offer what is already on screen. */}
        {standing.kind === "field" && !complete && !showingSession ? (
          <button
            type="button"
            className="text-sm text-white/55 underline decoration-white/30 underline-offset-4"
            onClick={() => {
              setShowingSession(true);
            }}
          >
            See the whole session
          </button>
        ) : null}

        {button}
      </div>
    );
  }

  if (view.passedOut || score === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-5 py-4 text-center">
        <h2 className="text-2xl font-semibold">Passed out</h2>
        {/* **A board is not a deal, and Doop was being told a rubber's rule.** This
            read "duplicate, or else the rubber sentence", so a passed-out Doop board
            was described as thrown in and redealt — `nextFieldDeal` advances
            unconditionally and does no such thing. Fourth time a conditional of that
            shape has swallowed this format; the two board formats agree about the rule
            and differ about what the board is then worth, which is why they are two
            sentences rather than one.
            
            Doop says what it costs, because there a passed-out board is not merely a
            zero: §1.8a ranks it against everybody who bid something on the same cards,
            and it will place near the bottom of them. */}
        <p className="max-w-xs text-sm text-white/60">
          {standing.kind === "field"
            ? "Neither of you bid, so nothing is scored — and the board is not redealt. It still counts: it is ranked against everybody else who has played these cards, and they bid something."
            : standing.kind === "duplicate"
              ? "Neither of you bid, so nothing is scored — and the board is not redealt. A passed-out run is a result: whatever the other run comes to is the whole of what the board is worth."
              : "Neither of you bid, so the deal is thrown in and redealt with the same player drawing first. Nothing is scored."}
        </p>
        {pad}
        {button}
      </div>
    );
  }

  // Reached by a claimed finish, which never has a reveal to have shown the pad in, and
  // by half time. Shown the way the reveal shows it: the pad and the way on, with no
  // breakdown of the hand first — see `PlayPhase`'s `together`.
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-5 py-4">
      {/* Half time. Said plainly, and deliberately *not* as a verdict: winning the
          first game of a pair decides nothing, and a screen announcing it would teach
          the opposite of how the format is scored. What it does say is the figure that
          will decide it. */}
      {halfDone && standing.kind === "rubber" ? (
        <div className="w-full max-w-sm text-sm">
          <p className="pb-1 text-xs tracking-wide text-white/45 uppercase">
            First half done &middot; one more to come
          </p>
          <Columns opponentName={opponentName} />
          <Row emphasis label="First half" values={totalScore(standing.rubber)} view={view} />
          <p className="pt-2 text-xs text-white/50">
            The same deals again, with the draw swapped. The two halves added together
            decide it.
          </p>
        </div>
      ) : null}

      {pad}

      {button}
    </div>
  );
}
