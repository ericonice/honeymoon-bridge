import type { PlayerId } from "@hb/engine";
import { useState } from "react";
import type { BoardReview } from "../game/boardReview.js";
import type { MirrorBoard, MirrorRun } from "../game/mirrorBoards.js";
import { useSwipeBack } from "../game/swipeBack.js";
import { BackButton } from "./BackButton.js";
import { PlayedDeal } from "./BoardDetail.js";
import { ContractText } from "./CardText.js";
import { Segmented } from "./Segmented.js";
import { Tags } from "./Traveller.js";
import { contractTags, resultOf, signed } from "./fieldText.js";

type Half = "first" | "second";

const HALF_NAMES: Record<Half, string> = { first: "1st half", second: "2nd half" };

export interface MirrorBoardPageProps {
  /** Which deal of the halves, from zero. */
  readonly at: number;
  readonly board: MirrorBoard;
  readonly me: PlayerId;
  readonly opponentName: string;
  /** What this device kept of each half's run, or null where it kept nothing. */
  readonly reviews: Readonly<Record<Half, BoardReview | null>>;
  onBack(): void;
}

/**
 * One board of a mirror, both times it was played.
 *
 * **The Doop board page's shape, with the field replaced by the other run.** A Doop
 * board is compared against strangers who held the same cards; a mirror board is
 * compared against itself, played once from each side. So the header is two lines —
 * what each half's contract was, who bought it, how it went, and what it paid — and
 * the tabs are the two halves rather than the field and the deal.
 *
 * **This is where the like-for-like comparison can finally be drawn.** The two-game
 * pad cannot put it on screen, because the seats swap and a row read across compares
 * a player against themselves holding different cards. Here the hands are on screen
 * with names on them, so "what I built out of that stream" against "what they built
 * out of it" is a tab apart, and the line under the header says which is which.
 *
 * Only reachable once the board will not be dealt again — see `mirrorBoardAt`.
 */
export function MirrorBoardPage({
  at,
  board,
  me,
  onBack,
  opponentName,
  reviews,
}: MirrorBoardPageProps): React.JSX.Element {
  useSwipeBack(onBack);
  const played: readonly Half[] = (["first", "second"] as const).filter(
    (half) => board[half] !== null,
  );
  const [tab, setTab] = useState<Half>(played[0] ?? "first");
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
            {(["first", "second"] as const).map((half) => (
              <RunLine
                key={half}
                half={half}
                me={me}
                opponentName={opponentName}
                run={board[half]}
              />
            ))}
          </div>

          {/* Said once, because it is what the two tabs below are for: without it
              the hands read as two unrelated deals. */}
          {played.length === 2 ? (
            <p className="text-xs text-white/45">
              The second half dealt these cards again with the draw swapped, so you
              held what {opponentName} held in the first.
            </p>
          ) : null}

          {played.length === 2 ? (
            <Segmented<Half>
              options={played.map((half) => ({ label: HALF_NAMES[half], value: half }))}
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
              contract={run.record.contract}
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
 * One half's run in a line: the contract, who bought it, how it went, the terms the
 * contract cannot explain, and what it paid this seat.
 *
 * "by you" and "by Computer" rather than the pad's `you` and `opp`, because there is
 * room here to name somebody, and naming them is what makes the line read as a
 * sentence about the deal rather than a key to it.
 */
function RunLine({
  half,
  me,
  opponentName,
  run,
}: {
  readonly half: Half;
  readonly me: PlayerId;
  readonly opponentName: string;
  readonly run: MirrorRun | null;
}): React.JSX.Element {
  const label = <span className="w-14 shrink-0 text-xs text-white/45">{HALF_NAMES[half]}</span>;

  if (run === null) {
    return (
      <div className="flex items-baseline gap-2">
        {label}
        <span className="text-xs text-white/40">
          {half === "first" ? "A fresh board — not dealt in the 1st half" : "Not reached"}
        </span>
      </div>
    );
  }

  const { contract, score, tricksWon } = run.record;
  const opponent: PlayerId = me === 0 ? 1 : 0;
  const net =
    score === null
      ? 0
      : score.aboveLine[me] + score.belowLine[me] - score.aboveLine[opponent] - score.belowLine[opponent];
  const honors =
    score === null || (score.detail.honors[0] === 0 && score.detail.honors[1] === 0)
      ? null
      : score.detail.honors[me] - score.detail.honors[opponent];

  return (
    <div className="flex items-baseline gap-2">
      {label}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-1.5">
        {contract === null ? (
          <span className="text-white/60">Passed out</span>
        ) : (
          <>
            <ContractText contract={contract} on="dark" />
            <span>{contract.declarer === me ? "by you" : `by ${opponentName}`}</span>
            <span className="text-xs text-white/45">{resultOf(contract, tricksWon)}</span>
            <Tags tags={contractTags({ honors, vulnerable: run.vulnerable[contract.declarer] })} />
          </>
        )}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{signed(net)}</span>
    </div>
  );
}
