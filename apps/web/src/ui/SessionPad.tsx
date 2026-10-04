import { firstPlayTotal, impsFor, marginTo, replayTotal } from "@hb/engine";
import type { BoardOutcome, DuplicateResult, DuplicateSummary, PlayerView } from "@hb/engine";
import type { BoardRun } from "../game/boardRuns.js";
import { replayBoardAt, replayRun } from "../game/boardRuns.js";
import { ORDER_LABEL } from "../game/identity.js";
import { ContractText } from "./CardText.js";
import { Declarer, Tags } from "./Traveller.js";
import { contractTags, resultOf } from "./fieldText.js";
import { ChevronRightIcon } from "./icons.js";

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
            <BoardRow
              board={board}
              imps={imps}
              lastCompleted={
                summary.lastCompleted?.board === board.board ? summary.lastCompleted.replay : null
              }
              open={
                onOpenBoard !== undefined && replayBoardAt(summary, board.board, view.me) !== null
                  ? () => {
                      onOpenBoard(board.board);
                    }
                  : null
              }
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
 * One board: both its runs, labelled, its verdict at the right edge, and the way in
 * once it is settled.
 *
 * **Both lines from the first deal**, played or not, so the pad is the session's whole
 * shape from the start and nothing grows as it fills in — a run not yet played says
 * "to come" on the line it will take. And **both lines labelled**, `first` and
 * `replay`: the comparison between them is what a Replay board is, and a pad that left
 * one of them to be inferred from the order made the reader carry the convention. Plain
 * text rather than chips, because a chip marks what might not apply and every line has
 * one.
 * **The board is named on a line of its own above them**, rather than in a column
 * beside them: a column spanning both lines cost every line its width, which is what
 * the contract and the chips needed, and on its own line there is room to say "Board 3"
 * in full — it is naming the thing now, not labelling a row.
 *
 * A real `button` when it opens, with a chevron, the way a Doop row is; the chevron's
 * column is held on every other row, so verdicts line up down the edge whether or not
 * their board opens yet.
 */
function BoardRow({
  board,
  imps,
  lastCompleted,
  open,
  view,
}: {
  readonly board: BoardOutcome;
  readonly imps: boolean;
  /** Which run of this board just finished — the replay or not — or null. */
  readonly lastCompleted: boolean | null;
  readonly open: (() => void) | null;
  readonly view: PlayerView;
}): React.JSX.Element {
  const first = board.played.find((one) => !one.replay) ?? null;
  const second = board.played.find((one) => one.replay) ?? null;
  const margin = board.margin === null ? null : marginTo(board, view.me);
  const verdict = margin === null ? "—" : signed(imps ? impsFor(margin) : margin);

  const contents = (
    <>
      <span className="text-xs text-white/45 tabular-nums">Board {board.board + 1}</span>
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <RunLine
            board={board}
            highlight={lastCompleted === false}
            label="first"
            run={first}
            view={view}
          />
          <RunLine
            board={board}
            highlight={lastCompleted === true}
            label="replay"
            run={second}
            view={view}
          />
        </span>
        <span
          data-verdict
          className={`w-11 shrink-0 text-right tabular-nums ${
            margin === null ? "text-white/30" : "font-semibold"
          }`}
        >
          {verdict}
        </span>
        {open === null ? (
          <span className="w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-white/30" />
        )}
      </span>
    </>
  );

  if (open === null) {
    return <div className="flex flex-col gap-0.5 py-1.5">{contents}</div>;
  }
  return (
    <button
      type="button"
      aria-label={`Board ${board.board + 1}`}
      className="flex w-full flex-col gap-0.5 py-1.5 text-left"
      onClick={open}
    >
      {contents}
    </button>
  );
}

/**
 * One run in a line: which run it is, then a Doop row's vocabulary — who bought it, the
 * contract and how it went, the chips, and what it paid you. A run not yet played keeps
 * its line and says so.
 *
 * **Both chips' room is held**, as on a Doop row, so `vul` and honors each land in one
 * column down the whole pad. That is why the board's name has a line of its own: with
 * the board number in a column beside the runs, reserving both chips left about thirty
 * pixels for the contract and clipped `+3` to `+`. The gaps inside a line are the
 * tightest the pad uses for the same reason — at the default spacing `3NT XX −5`, the
 * widest contract there is, lost its result.
 *
 * `highlight` marks the run that just finished, so the eye lands on the line it filled
 * in — see `DuplicateSummary.lastCompleted`'s own doc for why naming it is not a leak.
 */
function RunLine({
  board,
  highlight,
  label,
  run,
  view,
}: {
  readonly board: BoardOutcome;
  readonly highlight: boolean;
  readonly label: string;
  readonly run: DuplicateResult | null;
  readonly view: PlayerView;
}): React.JSX.Element {
  const lead = <span className="w-8 shrink-0 text-[0.65rem] text-white/40">{label}</span>;

  // One phrase rather than a label and a field: a run not yet played has nothing to line
  // up with the columns of a played one, so "first to come" is said as words, with the
  // status in italic so it does not read as another figure on the line.
  if (run === null) {
    return (
      <span data-run={label} className="text-[0.65rem] text-white/40">
        {label} <span className="text-white/30 italic">to come</span>
      </span>
    );
  }

  const said: BoardRun = replayRun(board, run, view.me);
  const { contract } = said;
  const tags =
    contract === null
      ? []
      : contractTags({ honors: said.honors, vulnerable: said.vulnerable[contract.declarer] });

  return (
    <span
      data-run={label}
      className={`flex min-w-0 items-baseline gap-1 ${highlight ? "-mx-1 rounded bg-amber-300/10 px-1" : ""}`}
    >
      {lead}
      {contract === null ? (
        <span className="min-w-0 flex-1 text-xs text-white/45">passed out</span>
      ) : (
        <>
          <Declarer name={contract.declarer === view.me ? "us" : "them"} />
          <span className="flex min-w-0 flex-1 items-baseline gap-1 overflow-hidden whitespace-nowrap">
            <ContractText contract={contract} on="dark" />
            <span className="text-xs text-white/45">{resultOf(contract, said.tricks)}</span>
          </span>
          <span className="flex shrink-0 items-baseline gap-1">
            <Tags reserve tags={tags} />
          </span>
        </>
      )}
      <span
        className={`w-11 shrink-0 text-right tabular-nums ${said.net === 0 ? "text-white/30" : "text-white/60"}`}
      >
        {signed(said.net)}
      </span>
    </span>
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
