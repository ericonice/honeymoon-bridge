import { totalScore } from "@hb/engine";
import type { DealRecord, MatchStanding, Pair, PlayerView } from "@hb/engine";
import { mirrorBoardAt, mirrorRun } from "../game/boardRuns.js";
import type { RunSpec } from "./PairedBoard.js";
import { PairedBoardRow } from "./PairedBoard.js";
import { signed } from "./fieldText.js";

/** One half: its deals, and what it finally came to, which is not the same sum. */
interface Half {
  readonly deals: readonly DealRecord[];
  /** Null for a half not started. Otherwise its real total, game bonus included. */
  readonly total: Pair<number> | null;
}

/**
 * The scorepad of a mirror: a board a row, both halves' runs of it, each ending on what
 * the board came to — the same shape Replay's pad has, drawn by the same row.
 *
 * **It replaced a column per half**, which gave each deal half a phone's width and left
 * the comparison a mirror is for — the same cards from both sides — to be added up in
 * the reader's head. A board's two nets summed is what you made of that stock holding
 * it once each way, so it is the board's verdict, at the right edge.
 *
 * **Unlike Replay the shape cannot be drawn from the start.** How long a half runs is
 * decided by when somebody wins its game, so the first half grows a board a deal, and
 * the second half's line on each says "to come" until it is played.
 *
 * **What the boards add up to is not the match, and the pad says where the rest went.**
 * Winning a half pays a game bonus onto that half's rubber rather than onto any deal, so
 * the verdicts sum short of the total by exactly those bonuses. Each is ruled under the
 * board that won its half, where a paper scorepad rules its line, and the halves'
 * real totals sit under the match total.
 *
 * Two kinds of board have one run and no verdict: a fresh board the second half dealt
 * past the first half's length, and a first-half board the second half never reached.
 */
export function MirrorPad({
  onOpenBoard,
  opponentName,
  standing,
  view,
}: {
  /** Opens a board on its own page, offered only once `mirrorBoardAt` allows it. */
  readonly onOpenBoard?: (at: number) => void;
  readonly opponentName: string;
  readonly standing: Extract<MatchStanding, { kind: "rubber" }>;
  readonly view: PlayerView;
}): React.JSX.Element {
  const { first, second } = halvesOf(standing);
  const rows = Math.max(first.deals.length, second.deals.length);
  const netOf = (half: Half): number | null => netOfHalf(half, view);
  const match = (netOf(first) ?? 0) + (netOf(second) ?? 0);

  return (
    <div className="flex w-full max-w-sm flex-col text-sm">
      <p className="pb-1 text-xs tracking-wide text-white/45 uppercase">The match · two games</p>
      <p className="pb-2 text-xs text-white/45">
        Each board twice, once from each side, against {opponentName}.
        {onOpenBoard === undefined ? "" : " Tap a board both games have played for both runs and the hands."}
      </p>

      {rows === 0 ? (
        <p className="py-2 text-white/40">No deals yet.</p>
      ) : (
        <ul>
          {Array.from({ length: rows }, (_unused, at) => (
            <li key={at} className="border-b border-white/7 last:border-b-0">
              <MirrorBoardRow
                at={at}
                {...(onOpenBoard === undefined ? {} : { onOpenBoard })}
                standing={standing}
                view={view}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-1 border-t border-white/15 pt-1.5">
        <p className="flex items-baseline justify-between gap-2 font-semibold">
          <span className="text-white/70">Both games</span>
          <span className="tabular-nums">{signed(match)}</span>
        </p>
        {/* The halves' real totals, bonuses in — what the match is the sum of. */}
        <p className="pt-0.5 text-xs text-white/45 tabular-nums">
          First game {signed(netOf(first) ?? 0)} · Second game{" "}
          {netOf(second) === null ? "—" : signed(netOf(second) ?? 0)}
        </p>
      </div>
    </div>
  );
}

/** Both halves of a mirror as the standing holds them, whichever half is in play. */
function halvesOf(standing: Extract<MatchStanding, { kind: "rubber" }>): {
  readonly done: boolean;
  readonly first: Half;
  readonly inSecond: boolean;
  readonly second: Half;
} {
  const inSecond = standing.previousPoints !== null;
  return {
    done: inSecond && standing.rubber.complete,
    first: {
      deals: inSecond ? standing.previous : standing.history,
      total: inSecond ? standing.previousPoints : totalScore(standing.rubber),
    },
    inSecond,
    second: {
      deals: inSecond ? standing.history : [],
      total: inSecond ? totalScore(standing.rubber) : null,
    },
  };
}

/** What a half came to, signed this seat's way, or null for a half not started. */
function netOfHalf(half: Half, view: PlayerView): number | null {
  return half.total === null ? null : half.total[view.me] - half.total[view.opponent];
}

/**
 * One board of a mirror: both halves' runs of it, its verdict, and the game it won if
 * it won one — drawn in the pad and, on its own, in the reveal after a deal.
 */
export function MirrorBoardRow({
  at,
  onOpenBoard,
  standing,
  view,
}: {
  /** Which deal of the halves, from zero. */
  readonly at: number;
  readonly onOpenBoard?: (at: number) => void;
  readonly standing: Extract<MatchStanding, { kind: "rubber" }>;
  readonly view: PlayerView;
}): React.JSX.Element {
  const { done, first, inSecond, second } = halvesOf(standing);
  // The deal on the table is the one the eye wants, once it has finished.
  const latest =
    view.phase === "complete"
      ? { at: (inSecond ? second : first).deals.length - 1, second: inSecond }
      : null;
  const dealtOf = (half: Half): number =>
    half.deals.reduce((sum, _deal, index) => sum + mirrorRun(half.deals, index, view.me).net, 0);
  /** The game bonus a half paid, signed your way — what its total is beyond its deals. */
  const bonusOf = (half: Half): number => (netOfHalf(half, view) ?? 0) - dealtOf(half);

  const line = (half: Half, label: string, isSecond: boolean): RunSpec => ({
    highlight: latest !== null && latest.second === isSecond && latest.at === at,
    label,
    missing: isSecond ? (done ? "not reached" : "to come") : "not dealt — a fresh board",
    run: half.deals[at] === undefined ? null : mirrorRun(half.deals, at, view.me),
  });

  const one = first.deals[at];
  const two = second.deals[at];
  const both =
    one === undefined || two === undefined
      ? null
      : mirrorRun(first.deals, at, view.me).net + mirrorRun(second.deals, at, view.me).net;
  const waiting = one !== undefined && two === undefined && !done;

  return (
    <PairedBoardRow
      lines={[line(first, "first", false), line(second, "second", true)]}
      me={view.me}
      number={at + 1}
      open={
        onOpenBoard !== undefined && mirrorBoardAt("mirror", standing, at, view.me) !== null
          ? () => {
              onOpenBoard(at);
            }
          : null
      }
      verdict={
        both !== null
          ? { settled: true, text: signed(both) }
          : waiting
            ? { settled: false, text: "—" }
            : null
      }
    >
      {[
        { half: first, label: "First game" },
        { half: second, label: "Second game" },
      ].map(({ half, label }) =>
        // Ruled under the board that won the half, and nowhere else: a game bonus is
        // what that half finishing was worth, not another deal.
        bonusOf(half) !== 0 && at === half.deals.length - 1 ? (
          <span key={label} className="flex items-center gap-1.5 pr-[1.375rem] text-xs">
            <span className="h-px flex-1 bg-amber-300/40" />
            <span className="shrink-0 text-amber-200/70 tabular-nums">
              {label} won · game {signed(bonusOf(half))}
            </span>
          </span>
        ) : null,
      )}
    </PairedBoardRow>
  );
}

/** The board of the deal just played — what the reveal after a deal shows of the pad. */
export function latestMirrorBoard(standing: Extract<MatchStanding, { kind: "rubber" }>): number {
  const { first, inSecond, second } = halvesOf(standing);
  return (inSecond ? second : first).deals.length - 1;
}
