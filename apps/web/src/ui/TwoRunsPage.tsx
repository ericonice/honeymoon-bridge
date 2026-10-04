import type { PlayerId } from "@hb/engine";
import { useState } from "react";
import type { BoardReview } from "../game/boardReview.js";
import type { BoardRun, BoardRuns } from "../game/boardRuns.js";
import { useSwipeBack } from "../game/swipeBack.js";
import { BackButton } from "./BackButton.js";
import { PlayedDeal } from "./BoardDetail.js";
import { ContractText } from "./CardText.js";
import { Segmented } from "./Segmented.js";
import { Tags } from "./Traveller.js";
import { contractTags, resultOf, signed } from "./fieldText.js";

type Run = "first" | "second";

/** What a format calls its two passes — see `RUN_NAMES`. */
export type RunNames = Readonly<Record<Run, string>>;

export interface TwoRunsPageProps {
  /** Which board, from zero. */
  readonly at: number;
  readonly board: BoardRuns;
  readonly me: PlayerId;
  readonly names: RunNames;
  readonly opponentName: string;
  /** What this device kept of each run, or null where it kept nothing. */
  readonly reviews: Readonly<Record<Run, BoardReview | null>>;
  onBack(): void;
}

/**
 * One board of a mirror or a Replay session, both times it was played.
 *
 * **The Doop board page's shape, with the field replaced by the other run.** A Doop
 * board is compared against strangers who held the same cards; a board played twice is
 * compared against itself, played once from each side. So the header is two lines —
 * what each run's contract was, who bought it, how it went, and what it paid — and
 * the tabs are the two runs rather than the field and the deal.
 *
 * **This is where the like-for-like comparison can finally be drawn.** The two-game
 * pads cannot put it on screen, because the seats swap and a row read across compares
 * a player against themselves holding different cards. Here the hands are on screen
 * with names on them, so "what I built out of that stream" against "what they built
 * out of it" is a tab apart, and the line under the header says which is which.
 *
 * Only reachable once the board will not be dealt again — see `mirrorBoardAt` and
 * `replayBoardAt`.
 */
export function TwoRunsPage({
  at,
  board,
  me,
  names,
  onBack,
  opponentName,
  reviews,
}: TwoRunsPageProps): React.JSX.Element {
  useSwipeBack(onBack);
  const played: readonly Run[] = (["first", "second"] as const).filter(
    (which) => board[which] !== null,
  );
  const [tab, setTab] = useState<Run>(played[0] ?? "first");
  const run = board[tab];

  return (
    <div className="safe-inset absolute inset-0 z-40 flex flex-col bg-table-dark/97">
      <div className="px-4 pt-4">
        <BackButton onBack={onBack} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-5 pt-2 pb-6">
        <div className="flex w-full max-w-sm flex-col gap-3 text-sm">
          <h1 className="text-lg font-semibold">Board {at + 1}</h1>

          <div className="flex flex-col gap-1">
            {(["first", "second"] as const).map((which) => (
              <RunLine
                key={which}
                label={names[which]}
                me={me}
                missing={
                  which === "first"
                    ? `A fresh board — not dealt in the ${names.first.toLowerCase()}`
                    : "Not reached"
                }
                opponentName={opponentName}
                run={board[which]}
              />
            ))}
          </div>

          {/* Said once, because it is what the two tabs below are for: without it
              the hands read as two unrelated deals. */}
          {played.length === 2 ? (
            <p className="text-xs text-white/45">
              These cards were dealt again with the draw swapped, so on the{" "}
              {names.second.toLowerCase()} you held what {opponentName} held on the{" "}
              {names.first.toLowerCase()}.
            </p>
          ) : null}

          {played.length === 2 ? (
            <Segmented<Run>
              options={played.map((which) => ({ label: names[which], value: which }))}
              value={tab}
              onChange={setTab}
            />
          ) : null}

          {run === null ? null : reviews[tab] === null ? (
            <p className="text-xs text-white/35">
              The hands and the bidding are not kept for this deal.
            </p>
          ) : (
            <PlayedDeal
              contract={run.contract}
              me={me}
              opponentName={opponentName}
              review={reviews[tab]}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * One run in a line: the contract, who bought it, how it went, the terms the
 * contract cannot explain, and what it paid this seat.
 *
 * "by you" and "by Computer" rather than the pad's `you` and `opp`, because there is
 * room here to name somebody, and naming them is what makes the line read as a
 * sentence about the deal rather than a key to it.
 */
function RunLine({
  label,
  me,
  missing,
  opponentName,
  run,
}: {
  readonly label: string;
  readonly me: PlayerId;
  /** What to say where there is no run — only a mirror ever has one missing. */
  readonly missing: string;
  readonly opponentName: string;
  readonly run: BoardRun | null;
}): React.JSX.Element {
  const caption = <span className="w-16 shrink-0 text-xs text-white/45">{label}</span>;

  if (run === null) {
    return (
      <div className="flex items-baseline gap-2">
        {caption}
        <span className="text-xs text-white/40">{missing}</span>
      </div>
    );
  }

  const { contract, honors, net, tricks } = run;

  return (
    <div className="flex items-baseline gap-2">
      {caption}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-1.5">
        {contract === null ? (
          <span className="text-white/60">Passed out</span>
        ) : (
          <>
            <ContractText contract={contract} on="dark" />
            <span>{contract.declarer === me ? "by you" : `by ${opponentName}`}</span>
            <span className="text-xs text-white/45">{resultOf(contract, tricks)}</span>
            <Tags tags={contractTags({ honors, vulnerable: run.vulnerable[contract.declarer] })} />
          </>
        )}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{signed(net)}</span>
    </div>
  );
}
