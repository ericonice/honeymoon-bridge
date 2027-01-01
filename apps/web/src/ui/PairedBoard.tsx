import type { PlayerId } from "@hb/engine";
import type { BoardRun } from "../game/boardRuns.js";
import { ContractText } from "./CardText.js";
import { Tags } from "./Traveller.js";
import { contractTags, resultOf, signed } from "./fieldText.js";
import { ChevronRightIcon } from "./icons.js";

/** One line of a board played twice: which run, and what it was or why there is none. */
export interface RunSpec {
  /** The line's label — `first`, `replay`, `second` — in the format's own words. */
  readonly label: string;
  /** Marks the run that just finished, so the eye lands on the line it filled in. */
  readonly highlight: boolean;
  /** What to say where there is no run: `to come`, `not reached`, `not dealt`. */
  readonly missing: string;
  readonly run: BoardRun | null;
}

/**
 * One board of a pad whose boards are played twice — Replay's and a mirror's — with
 * both its runs labelled, its verdict at the right edge, and the way in once settled.
 *
 * **One component for both pads**, because they answer the same question about the same
 * kind of thing, and two copies of a layout tuned this finely to a phone's width would
 * drift a pixel at a time.
 *
 * **Both lines labelled**: the comparison between them is what such a board is, and a
 * pad that left one to be inferred from the order made the reader carry the convention.
 * Plain text rather than chips, because a chip marks what might not apply and every line
 * has one. **The board is named on a line of its own above them**, rather than in a
 * column beside them: a column spanning both lines cost every line its width, which is
 * what the contract and the chips needed.
 *
 * **The verdict is at the right edge, which is what a Doop row taught** — a pad whose
 * rows end on a verdict is scanned, and one whose rows end on raw material is read.
 *
 * A real `button` when it opens, with a chevron; the chevron's column is held on every
 * other row, so verdicts line up down the edge whether or not their board opens yet.
 * `children` sit under the runs, inside the row — a mirror rules a won game there.
 */
export function PairedBoardRow({
  children,
  lines,
  me,
  number,
  open,
  verdict,
}: {
  readonly children?: React.ReactNode;
  readonly lines: readonly [RunSpec, RunSpec];
  readonly me: PlayerId;
  /** The board's number as the reader counts it, from one. */
  readonly number: number;
  readonly open: (() => void) | null;
  /** The board's result to this seat, `—` while it is still open, or null for none. */
  readonly verdict: { readonly settled: boolean; readonly text: string } | null;
}): React.JSX.Element {
  const contents = (
    <>
      <span className="text-xs text-white/45 tabular-nums">Board {number}</span>
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {lines.map((line) => (
            <RunLine key={line.label} line={line} me={me} />
          ))}
        </span>
        <span
          data-verdict
          className={`w-11 shrink-0 text-right tabular-nums ${
            verdict?.settled === true ? "font-semibold" : "text-white/30"
          }`}
        >
          {verdict?.text ?? ""}
        </span>
        {open === null ? (
          <span className="w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-white/30" />
        )}
      </span>
      {children}
    </>
  );

  if (open === null) {
    return <div className="flex flex-col gap-0.5 py-1.5">{contents}</div>;
  }
  return (
    <button
      type="button"
      aria-label={`Board ${number}`}
      className="flex w-full flex-col gap-0.5 py-1.5 text-left"
      onClick={open}
    >
      {contents}
    </button>
  );
}

/**
 * One run in a line: which run it is, then a Doop row's vocabulary — who bought it, the
 * contract and how it went, the chips, and what it paid you. A run that is not there
 * keeps its line and says why.
 *
 * **Both chips' room is held**, as on a Doop row, so `vul` and honors each land in one
 * column down the whole pad. That is why the board's name has a line of its own: with
 * the board number in a column beside the runs, reserving both chips left about thirty
 * pixels for the contract and clipped `+3` to `+`. The gaps inside a line are the
 * tightest the pad uses for the same reason — at the default spacing `3NT XX −5`, the
 * widest contract there is, lost its result.
 */
function RunLine({ line, me }: { readonly line: RunSpec; readonly me: PlayerId }): React.JSX.Element {
  const { highlight, label, missing, run } = line;

  // One phrase rather than a label and a field: a missing run has nothing to line up
  // with the columns of a played one, so "first to come" is said as words, with the
  // status in italic so it does not read as another figure on the line.
  if (run === null) {
    return (
      <span data-run={label} className="text-[0.65rem] text-white/40">
        {label} <span className="text-white/30 italic">{missing}</span>
      </span>
    );
  }

  const { contract } = run;
  const tags =
    contract === null
      ? []
      : contractTags({ honors: run.honors, vulnerable: run.vulnerable[contract.declarer] });

  return (
    <span
      data-run={label}
      className={`flex min-w-0 items-baseline gap-1 ${highlight ? "-mx-1 rounded bg-amber-300/10 px-1" : ""}`}
    >
      <span className="w-10 shrink-0 text-[0.65rem] text-white/40">{label}</span>
      {contract === null ? (
        <span className="min-w-0 flex-1 text-xs text-white/45">passed out</span>
      ) : (
        <>
          <By us={contract.declarer === me} />
          <span className="flex min-w-0 flex-1 items-baseline gap-1 overflow-hidden whitespace-nowrap">
            <ContractText contract={contract} on="dark" />
            <span className="text-xs text-white/45">{resultOf(contract, run.tricks)}</span>
          </span>
          <span className="flex shrink-0 items-baseline gap-1">
            <Tags reserve tags={tags} />
          </span>
        </>
      )}
      <span
        className={`w-11 shrink-0 text-right tabular-nums ${run.net === 0 ? "text-white/30" : "text-white/60"}`}
      >
        {signed(run.net)}
      </span>
    </span>
  );
}

/**
 * Who bought the contract, `us` or `them` — `Declarer`'s field, narrower.
 *
 * Its own copy because `Declarer` is sized for a Doop row, where a board is one line.
 * Here every line also carries its run's label, and a mirror's `second` is the widest
 * of them: the eight pixels `them` does not need are what the label column took, so
 * the contract kept the room `3NT XX −5` needs.
 */
function By({ us }: { readonly us: boolean }): React.JSX.Element {
  return (
    <span className={`w-7 shrink-0 text-[0.65rem] ${us ? "text-white/55" : "text-white/30"}`}>
      {us ? "us" : "them"}
    </span>
  );
}
