import type { DealRecord, MatchFormat, MatchStanding, Pair, PlayerId } from "@hb/engine";

/** One half's run of a board: what was bid and scored, and on what terms. */
export interface MirrorRun {
  readonly record: DealRecord;
  /** Vulnerability as it stood when this run was dealt. */
  readonly vulnerable: Pair<boolean>;
}

/** Both runs of one board of a mirror, either of which may not exist. */
export interface MirrorBoard {
  readonly first: MirrorRun | null;
  readonly second: MirrorRun | null;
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
): MirrorBoard | null {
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
    first: first === undefined ? null : runOf(standing.previous, at),
    second: second === undefined ? null : runOf(standing.history, at),
  };
}

function runOf(deals: readonly DealRecord[], at: number): MirrorRun {
  return { record: deals[at]!, vulnerable: vulnerableBefore(deals, at) };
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
