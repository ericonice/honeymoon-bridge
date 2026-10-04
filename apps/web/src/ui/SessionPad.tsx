import { firstPlayTotal, impsFor, marginTo, replayTotal } from "@hb/engine";
import type { BoardOutcome, DuplicateSummary, PlayerView } from "@hb/engine";
import { replayBoardAt, replayRun } from "../game/boardRuns.js";
import { ORDER_LABEL } from "../game/identity.js";
import type { RunSpec } from "./PairedBoard.js";
import { PairedBoardRow } from "./PairedBoard.js";

/**
 * The scorepad of a Replay session: a board a row, each ending on what it came to.
 *
 * **The row's verdict is at its right edge, which is what a Doop row taught.** A Replay
 * board is worth the sum of its two runs, and for three versions this pad showed both
 * runs and left the sum to be done in the reader's head — on the argument that two
 * adjacent figures say it "more plainly than a number claiming it". They do not: a pad
 * whose rows end on a verdict is scanned, and one whose rows end on raw material is
 * read. So the board's margin sits where Doop's placing sits, bold, in whatever the
 * session is scored in — which is also what retired the separate IMPs column, since a
 * board's IMPs *is* its verdict under IMPs. An open board shows `—` there, so which
 * boards are settled is a glance down one edge.
 *
 * **The two runs are stacked inside the row rather than split into columns.** The
 * columns gave each run half a phone's width, which held a contract, a declarer and a
 * net and nothing else — vulnerability, which Replay prescribes board by board and
 * which explains more of a figure than anything, had nowhere to go. A full-width line
 * each carries the same vocabulary a Doop row does: who bought it, the contract, how
 * it went, the chips, the net. First play above replay, so a row still reads in the
 * order it happened; what the columns made their main axis — how you did meeting a
 * board against how you did when it came back — is the order within each row and the
 * two subtotals under the total.
 *
 * **Every board is on the pad from the first deal, both lines of it**, so a session's
 * length and shape are there without counting and nothing grows as it fills in. A run
 * not yet played says "to come" on its own line, which is also why its board does not
 * open: see `replayBoardAt`.
 */
export function SessionPad({
  onOpenBoard,
  summary,
  view,
}: {
  /**
   * Opens a board on its own page. A row offers it only once `replayBoardAt` says both
   * runs are in; absent, no row offers anything.
   */
  readonly onOpenBoard?: (at: number) => void;
  readonly summary: DuplicateSummary;
  readonly view: PlayerView;
}): React.JSX.Element {
  const imps = summary.scoring === "imps";
  const firstPlays = firstPlayTotal(summary, view.me);
  const replays = replayTotal(summary, view.me);

  return (
    <div className="flex w-full max-w-sm flex-col text-sm">
      <p className="pb-1 text-xs tracking-wide text-white/45 uppercase">
        The session · {ORDER_LABEL[summary.schedule]}
        {imps ? " · IMPs" : ""}
      </p>
      <p className="pb-2 text-xs text-white/45">
        Each board twice, once from each side.
        {onOpenBoard === undefined ? "" : " Tap a settled board for both runs and the hands."}
      </p>

      <ul>
        {summary.boards.map((board) => (
          <li key={board.board} className="border-b border-white/7 last:border-b-0">
            <ReplayBoardRow
              at={board.board}
              {...(onOpenBoard === undefined ? {} : { onOpenBoard })}
              summary={summary}
              view={view}
            />
          </li>
        ))}
      </ul>

      <div className="mt-1 border-t border-white/15 pt-1.5">
        <p className="flex items-baseline justify-between gap-2 font-semibold">
          <span className="text-white/70">Session{imps ? " (IMPs)" : ""}</span>
          <span className="tabular-nums">{signed(summary.margin[view.me])}</span>
        </p>
        {/* Secondary on purpose: the total is the result, and these are how it divides
            between meeting the boards and meeting them again — the gap between the two
            is what a replay's memory is worth to you. Always in points, since that is
            what each run is scored in, and said so under IMPs where the total is not. */}
        {firstPlays === null ? null : (
          <p className="pt-0.5 text-xs text-white/45 tabular-nums">
            First plays {signed(firstPlays)} · Replays {replays === null ? "—" : signed(replays)}
            {imps ? " (points)" : ""}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * One Replay board: its first play and its replay, ending on the board's margin — see
 * `PairedBoardRow`, which draws it the same way a mirror's pad does. Drawn in the pad
 * and, on its own, in the reveal after a deal.
 */
export function ReplayBoardRow({
  at,
  onOpenBoard,
  summary,
  view,
}: {
  /** Which board, from zero. */
  readonly at: number;
  readonly onOpenBoard?: (at: number) => void;
  readonly summary: DuplicateSummary;
  readonly view: PlayerView;
}): React.JSX.Element | null {
  const board: BoardOutcome | undefined = summary.boards[at];
  if (board === undefined) {
    return null;
  }
  const imps = summary.scoring === "imps";
  // Which run of this board just finished — the replay or not — or null.
  const lastCompleted =
    summary.lastCompleted?.board === board.board ? summary.lastCompleted.replay : null;
  const open =
    onOpenBoard !== undefined && replayBoardAt(summary, board.board, view.me) !== null
      ? () => {
          onOpenBoard(board.board);
        }
      : null;
  const margin = board.margin === null ? null : marginTo(board, view.me);
  const line = (replay: boolean, label: string): RunSpec => {
    const played = board.played.find((one) => one.replay === replay);
    return {
      highlight: lastCompleted === replay,
      label,
      missing: "to come",
      run: played === undefined ? null : replayRun(board, played, view.me),
    };
  };

  return (
    <PairedBoardRow
      lines={[line(false, "first"), line(true, "replay")]}
      me={view.me}
      number={board.board + 1}
      open={open}
      verdict={
        margin === null
          ? { settled: false, text: "—" }
          : { settled: true, text: signed(imps ? impsFor(margin) : margin) }
      }
    />
  );
}

/**
 * A signed figure, with a real minus rather than a hyphen.
 *
 * Zero is drawn as a zero: a flat board, or a run that netted nothing, is a result
 * rather than an absence — an empty cell means there is no deal there.
 */
function signed(value: number): string {
  if (value === 0) {
    return "0";
  }
  return `${value > 0 ? "+" : "−"}${Math.abs(value)}`;
}
