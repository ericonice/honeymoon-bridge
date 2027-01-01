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
 * **Read by position, North and South, which is what makes it a like-for-like
 * comparison.** The pads read every figure from your chair, which is right for "how did
 * I do" and wrong for "who did better with these cards": the seats swap between runs,
 * so a flat board read from one chair is a loss and then a win of the same size. North
 * is the hand that draws first, which holds the same cards on both runs — so the runs'
 * contracts and scores line up directly, the hands sit North-on-top in both tabs, and
 * what the board came to for you is the one figure beside the title. Duplicate bridge
 * compares by direction for exactly this reason.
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
  // What the board came to for this seat, across whichever runs it has — the one figure
  // here that is about *you* rather than about a position.
  const total = played.reduce((sum, which) => sum + (board[which]?.net ?? 0), 0);
  const first = board.first;
  const second = board.second;

  return (
    // **Opaque, not the 97% the other full-screen pages use.** This page sits on the
    // Score page, and on a phone the board under it showed clearly through — every row of
    // the pad legible behind the runs and the auction. A page you drill into has nothing
    // behind it worth a glimpse.
    <div className="safe-inset absolute inset-0 z-40 flex flex-col bg-table-dark">
      <div className="px-4 pt-4">
        <BackButton onBack={onBack} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-5 pt-2 pb-6">
        <div className="flex w-full max-w-sm flex-col gap-3 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-lg font-semibold">Board {at + 1}</h1>
            {played.length === 0 ? null : (
              <span className="tabular-nums">
                <span className="text-xs text-white/45">you </span>
                <span className="font-semibold">{signed(total)}</span>
              </span>
            )}
          </div>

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

          {/* Said once, because it is what every figure above is read against: without
              it "N/S" is a convention from another game with nothing saying which hand
              is which here. */}
          {first !== null && second !== null ? (
            <p className="text-xs text-white/45">
              North is the hand that draws first, with the same cards both times:{" "}
              {first.north === me ? "you" : opponentName} held it on the{" "}
              {names.first.toLowerCase()} and {second.north === me ? "you" : opponentName} on
              the {names.second.toLowerCase()}. Scores are North–South's.
            </p>
          ) : (
            <p className="text-xs text-white/45">
              North is the hand that draws first. Scores are North–South's.
            </p>
          )}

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
              north={run.north}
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
 * One run in two lines: the contract by position, how it went, the terms the contract
 * cannot explain and North–South's score; and under it, who sat where.
 *
 * **By position rather than by player**, so the two runs read straight across: "3NT by
 * North, −1, N/S −50" twice is a flat board at a glance, where "by you −50" and "by
 * Computer +50" were the same fact told from two chairs. Who sat where is the second
 * line rather than gone, because it is still what turns a position into a person.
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
  const caption = <span className="w-20 shrink-0 text-xs text-white/45">{label}</span>;

  if (run === null) {
    return (
      <div className="flex items-baseline gap-2">
        {caption}
        <span className="text-xs text-white/40">{missing}</span>
      </div>
    );
  }

  const { contract, honors, net, north, tricks } = run;
  const position = (seat: PlayerId): string => (seat === north ? "North" : "South");
  const who = (seat: PlayerId): string => (seat === me ? "you" : opponentName);
  const south: PlayerId = north === 0 ? 1 : 0;
  // `net` is this seat's; North–South's is the same figure from North's chair.
  const northSouth = north === me ? net : -net;

  return (
    <div data-run={label} className="flex items-baseline gap-2">
      {caption}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-baseline gap-1.5">
          {contract === null ? (
            <span className="text-white/60">Passed out</span>
          ) : (
            <>
              <ContractText contract={contract} on="dark" />
              <span>by {position(contract.declarer)}</span>
              <span className="text-xs text-white/45">{resultOf(contract, tricks)}</span>
              <Tags tags={contractTags({ honors, vulnerable: run.vulnerable[contract.declarer] })} />
            </>
          )}
        </span>
        <span className="text-xs text-white/40">
          North {who(north)} · South {who(south)}
        </span>
      </span>
      <span className="shrink-0 tabular-nums">
        <span className="text-xs text-white/45">N/S </span>
        <span className="font-semibold">{signed(northSouth)}</span>
      </span>
    </div>
  );
}
