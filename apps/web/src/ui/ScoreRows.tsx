import type { DealScore, Pair, PlayerView } from "@hb/engine";

export function Row({
  divider,
  emphasis,
  label,
  view,
  values,
}: {
  /** A plain rule above the row — the line a paper scorepad draws between
   * its above- and below-the-line sections, with no weight of its own. */
  readonly divider?: boolean;
  readonly emphasis?: boolean;
  readonly label: React.ReactNode;
  readonly view: PlayerView;
  readonly values: Pair<number>;
}): React.JSX.Element {
  const cell = "w-16 text-right tabular-nums";
  const tone =
    emphasis === true
      ? "border-t border-white/20 pt-2 font-semibold"
      : divider === true
        ? "border-t border-white/15 pt-2"
        : "";

  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${tone}`}>
      <span className="whitespace-nowrap text-white/75">{label}</span>
      <span className="flex gap-3">
        <span className={cell}>{values[view.me] || "—"}</span>
        <span className={`${cell} text-white/60`}>{values[view.opponent] || "—"}</span>
      </span>
    </div>
  );
}

export function Columns({ opponentName }: { readonly opponentName: string }): React.JSX.Element {
  return (
    <div className="flex justify-end gap-3 pb-1 text-xs text-white/45">
      <span className="w-16 text-right">You</span>
      <span className="w-16 text-right">{opponentName}</span>
    </div>
  );
}

/**
 * How a deal came out, in three words at most.
 *
 * Shared by both scorepads, which is the whole reason it is here: a session's pad
 * and a rubber's pad describe the same event and would otherwise say it in two
 * slightly different vocabularies, which reads as two kinds of thing happening.
 */
export function dealResultText(score: DealScore | null): string {
  if (score === null) {
    return "passed out";
  }
  const { detail } = score;
  if (!detail.made) {
    return `down ${detail.undertricks}`;
  }
  return detail.overtricks > 0 ? `made +${detail.overtricks}` : "made";
}

/**
 * How the contract went, in bridge's own notation rather than in prose.
 *
 * `dealResultText` says the same thing in words and is what a surface with room
 * uses. This is for the two-column scorepad, where a cell is about half a phone
 * wide and already holds a contract, a declarer and a signed total — "made +2"
 * does not fit and `+2` does.
 *
 * **A contract made exactly is `=` rather than nothing**, which is the lesson that
 * pad has already learnt once from the other side: a blank cell has to mean there
 * is no deal there. A mark that disappears when the news is "made it" would leave
 * the reader deciding which kind of nothing they are looking at.
 */
export function resultMark(score: DealScore | null): string | null {
  if (score === null) {
    return null;
  }
  const { detail } = score;
  if (!detail.made) {
    // U+2212, matching the signed totals it sits beside rather than a hyphen.
    return `−${detail.undertricks}`;
  }
  return detail.overtricks > 0 ? `+${detail.overtricks}` : "=";
}
