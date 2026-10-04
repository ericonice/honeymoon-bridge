import { drewFirstOn, netTo, opponentOf, vulnerableFor } from "@hb/engine";
import type { TwoRunFormat } from "./boardReview.js";
import type {
  BoardOutcome,
  Contract,
  DealRecord,
  DealScore,
  DuplicateResult,
  DuplicateSummary,
  MatchFormat,
  MatchStanding,
  Pair,
  PlayerId,
} from "@hb/engine";

/**
 * One run of a board that is played twice, said the way its page says it.
 *
 * The same shape for a mirror and for Replay, because what the page draws is the same
 * — a contract, who bought it, how it went, the terms it was played at, what it paid —
 * and only where those come from differs: a mirror's run is a rubber deal, a Replay run
 * a duplicate one with a bonus in its net.
 */
export interface BoardRun {
  readonly contract: Contract | null;
  /** Net honors toward this seat, or null when nobody held any. */
  readonly honors: number | null;
  /** What the run paid this seat, net of what it paid the other. */
  readonly net: number;
  /**
   * Who held North on this run — the hand that draws first.
   *
   * **The one hand with the same cards on both runs**, which is why a board played
   * twice is compared by it rather than by player: the replay swaps who draws first,
   * but whoever draws first is offered the same pairs. So "North went down one both
   * times" is a flat board, where "you lost 50 and then won 50" reads like two results.
   */
  readonly north: PlayerId;
  readonly tricks: Pair<number>;
  /** Vulnerability as it stood when this run was dealt. */
  readonly vulnerable: Pair<boolean>;
}

/** Both runs of one board, either of which may not exist. */
export interface BoardRuns {
  readonly first: BoardRun | null;
  readonly second: BoardRun | null;
}

/**
 * One board of a mirror, or null while it may not be opened.
 *
 * **A board opens once it will not be dealt again in this match**, and that is the
 * whole rule. Doop can show any finished board because none of them come back; a
 * mirror deals every first-half board a second time with the draw swapped, so the
 * opponent's hand on a first-half board is thirteen cards picked out of the stream
 * this seat is about to be offered. Looking that up again before the replay would hand
 * a person exact recall of their own coming offers, which the computer structurally
 * does not get — its memory of a board says nothing about its own draw — and which the
 * mirror's rating assumes neither side has.
 *
 * So in the first half nothing opens. In the second, a board opens once its replay has
 * been played, and a board past the first half's length is fresh and opens as soon as
 * it is played. When the match is over, everything opens, including first-half boards
 * the second half finished too soon to reach.
 *
 * Both the pad's rows and the page itself ask this one function, so a row offering a
 * board and the page declining to draw it cannot happen.
 */
export function mirrorBoardAt(
  format: MatchFormat,
  standing: MatchStanding,
  at: number,
  me: PlayerId,
): BoardRuns | null {
  if (format !== "mirror" || standing.kind !== "rubber" || standing.previousPoints === null) {
    return null;
  }
  const first = standing.previous[at];
  const second = standing.history[at];
  if (second === undefined && !standing.rubber.complete) {
    return null;
  }
  if (first === undefined && second === undefined) {
    return null;
  }
  return {
    first: first === undefined ? null : mirrorRun(standing.previous, at, me),
    second: second === undefined ? null : mirrorRun(standing.history, at, me),
  };
}

/**
 * One board of a Replay session, or null while it may not be opened.
 *
 * **The same rule as a mirror's, and simpler to state: a board opens once both its runs
 * are in.** A board with only its first run played is coming back with the draw swapped,
 * and the opponent's hand on it is cut from exactly the stream this seat will be offered;
 * a board with both is spent. Every board of a finished session has both, so the end of
 * a session needs no case of its own.
 */
export function replayBoardAt(
  summary: DuplicateSummary,
  at: number,
  me: PlayerId,
): BoardRuns | null {
  const outcome = summary.boards[at];
  if (outcome === undefined || outcome.margin === null) {
    return null;
  }
  const run = (replay: boolean): BoardRun | null => {
    const played = outcome.played.find((one) => one.replay === replay);
    return played === undefined ? null : replayRun(outcome, played, me);
  };
  return { first: run(false), second: run(true) };
}

/** One half's deal of a mirror board as this seat reads it — exported for the pad. */
export function mirrorRun(deals: readonly DealRecord[], at: number, me: PlayerId): BoardRun {
  const record = deals[at]!;
  const { score } = record;
  const opponent = opponentOf(me);
  return {
    contract: record.contract,
    honors: honorsOf(score, me),
    net:
      score === null
        ? 0
        : score.aboveLine[me] + score.belowLine[me] - score.aboveLine[opponent] - score.belowLine[opponent],
    north: record.starter,
    tricks: record.tricksWon,
    vulnerable: vulnerableBefore(deals, at),
  };
}

/**
 * One run of a Replay board as this seat reads it — exported because the session pad
 * draws every run in the same terms the board's own page does.
 */
export function replayRun(outcome: BoardOutcome, run: DuplicateResult, me: PlayerId): BoardRun {
  return {
    contract: run.contract,
    honors: honorsOf(run.score?.deal ?? null, me),
    net: netTo(outcome, run, me),
    north: drewFirstOn(outcome, run),
    tricks: run.tricksWon,
    vulnerable: vulnerableFor(outcome, outcome.board, run.replay),
  };
}

function honorsOf(score: DealScore | null, me: PlayerId): number | null {
  if (score === null || (score.detail.honors[0] === 0 && score.detail.honors[1] === 0)) {
    return null;
  }
  return score.detail.honors[me] - score.detail.honors[opponentOf(me)];
}

/**
 * Who was vulnerable when deal `at` of a half was dealt.
 *
 * A record does not carry it, but a half is a rubber of its own, so it follows from
 * the deals before: a side is vulnerable once it has won a game in this half. In a
 * half that is a single game nobody ever is, since the game that would make a side
 * vulnerable is the one that ends it.
 */
export function vulnerableBefore(deals: readonly DealRecord[], at: number): Pair<boolean> {
  const won = (seat: PlayerId): boolean =>
    deals.slice(0, at).some((one) => one.wonGameBy === seat);
  return [won(0), won(1)];
}

/** A board played twice, in whichever format it was. */
export interface TwoRunBoard {
  readonly format: TwoRunFormat;
  readonly runs: BoardRuns;
}

/**
 * What each format calls its two passes, in the words its own pad heads its columns
 * with — so the page and the row it was opened from agree.
 */
export const RUN_NAMES: Readonly<Record<TwoRunFormat, Readonly<Record<"first" | "second", string>>>> = {
  mirror: { first: "First half", second: "Second half" },
  replay: { first: "First play", second: "Replay" },
};

/**
 * The board at `at`, in whichever format plays its boards twice, or null while it may
 * not be opened — the one question every pad row and the page itself ask.
 */
export function twoRunBoardAt(
  format: MatchFormat,
  standing: MatchStanding,
  at: number,
  me: PlayerId,
): TwoRunBoard | null {
  if (standing.kind === "duplicate") {
    const runs = replayBoardAt(standing.summary, at, me);
    return runs === null ? null : { format: "replay", runs };
  }
  const runs = mirrorBoardAt(format, standing, at, me);
  return runs === null ? null : { format: "mirror", runs };
}

/**
 * Whether the reveal after a deal is one screen — both hands laid together above what
 * the second stage used to show — rather than two.
 *
 * True in Replay, a mirror and Doop, where what follows the hands is about boards: the
 * session's pad in the first two, the board just played and its traveller in Doop. The
 * hands and that belong on one screen, so a tap goes on. False in a rubber, which keeps
 * the deal's own breakdown and its second stage, since there the breakdown is what
 * teaches above and below the line.
 *
 * One function because two places act on the answer — `PlayPhase` decides what the
 * reveal draws and whether a tap stages again, and `GameBoard` decides when the strip
 * may show the new score and whether the footer holds your hand — and they must agree.
 */
export function revealTogether(format: MatchFormat, standing: MatchStanding): boolean {
  return (
    standing.kind === "duplicate" ||
    standing.kind === "field" ||
    (format === "mirror" && standing.kind === "rubber")
  );
}
