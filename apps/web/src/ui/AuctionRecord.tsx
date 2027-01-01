import type { AuctionEntry, Contract, Pair, PlayerId } from "@hb/engine";
import { CallText, ContractText } from "./CardText.js";

export interface AuctionRecordProps {
  readonly auction: readonly AuctionEntry[];
  /** What to rule under the calls — the contract they settled on, where there is one. */
  readonly children?: React.ReactNode;
  readonly me: PlayerId;
  readonly opponentName: string;
  /**
   * The columns by position rather than by player: whose calls go on the left, and
   * what each seat's column is headed. Absent, the left is yours and is headed "You".
   *
   * A board played twice is read by position — see `BoardRun.north` — so its record
   * puts North on the left on both runs, whoever sat there.
   */
  readonly seats?: { readonly left: PlayerId; readonly names: Pair<string> };
}

/**
 * The auction, written onto a scorecard.
 *
 * Two columns, because calls strictly alternate: each one belongs to a fixed column
 * and the rows line up without any bookkeeping.
 *
 * **The surface is what makes a spade black here** (§1.5). A black suit cannot be
 * printed black on the table, and giving each call its own little chip of paper was
 * tried and reads as a row of specks — so the record gets *one* surface instead of
 * six, and every call on it takes the cards' own inks. A spade in the auction record
 * is then the same black as the spade in your hand.
 *
 * Paper at 55% rather than solid, so it composites with whatever table is behind it:
 * it reads as a ruled area the auction is written into rather than a white card laid
 * on top of one, and it needs no per-theme value of its own. That figure is the only
 * dial here — lower melds further and costs contrast.
 *
 * It takes the calls rather than a `PlayerView`, which is what lets a board already
 * played draw its own auction from what was kept of it. Three screens showed this
 * record and two of them held their own copy of the markup; this is that copy taken
 * down to one.
 */
export function AuctionRecord({
  auction,
  children,
  me,
  opponentName,
  seats,
}: AuctionRecordProps): React.JSX.Element {
  const left = seats?.left ?? me;
  const right: PlayerId = left === 0 ? 1 : 0;
  const nameOf = (seat: PlayerId): string =>
    seats?.names[seat] ?? (seat === me ? "You" : opponentName);
  return (
    <div className="scorecard rounded-xl px-3 py-2">
      <div className="grid grid-cols-2 gap-x-6 text-sm">
        <p className="pb-1 text-xs text-ink-black/55">{nameOf(left)}</p>
        <p className="pb-1 text-xs text-ink-black/55">{nameOf(right)}</p>
        {auction.map((entry, index) => (
          // The auction is append-only, so the index is a stable identity.
          <p key={index} className={entry.by === left ? "col-start-1" : "col-start-2"}>
            <CallText call={entry.call} on="light" />
          </p>
        ))}
      </div>
      {auction.length === 0 ? <p className="text-sm text-ink-black/50">No calls yet.</p> : null}
      {children}
    </div>
  );
}

/**
 * What the calls settled on, ruled under them.
 *
 * A child of the record rather than part of it, because the auction in progress has
 * nothing to rule off yet — and its own component rather than markup repeated at
 * each call site, which is what the record itself was until now.
 */
export function ContractLine({
  contract,
  me,
  names,
  opponentName,
}: {
  readonly contract: Contract;
  readonly me: PlayerId;
  /** What to call each seat, where a position says more than a person — "by North". */
  readonly names?: Pair<string>;
  readonly opponentName: string;
}): React.JSX.Element {
  return (
    <p className="mt-2 border-t border-ink-black/15 pt-2 text-sm text-ink-black/75">
      <ContractText contract={contract} on="light" />{" "}
      {names !== undefined
        ? `by ${names[contract.declarer]}`
        : contract.declarer === me
          ? "by you"
          : `by ${opponentName}`}
    </p>
  );
}
