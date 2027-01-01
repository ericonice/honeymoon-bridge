import type { Card } from "@hb/engine";
import { useTheme } from "../game/theme.js";
import { CardBack, CardFace, CardSlot } from "./CardFace.js";

const MAX_LAYERS = 4;

const DECK_SIZE = 52;

/** One card per turn is thrown away, across 26 turns. */
const TOTAL_DISCARDS = 26;

/**
 * Layers to draw for a pile of `count` cards, measured against how big that
 * pile ever gets rather than against a fixed number of cards. The stock runs
 * 52 down to 0 and the discard runs 0 up to 26, so a shared scale would leave
 * the discard permanently half-height and make one pile's thickness mean
 * something different from the other's.
 */
function layersFor(count: number, max: number): number {
  return Math.min(MAX_LAYERS, Math.ceil((count / max) * MAX_LAYERS));
}

/**
 * A pile as a stack of cards one card in size, and nothing else.
 *
 * Split out from the labelled piles below so that both of them, and the takeable
 * form of the discard, draw the same stack rather than each keeping a copy of the
 * layering and the count.
 */
function PileStack({
  compact = false,
  count,
  dimmed,
  face,
  max,
}: {
  /** Drawn at two-thirds size with a lighter count — see `LabelledPile`. */
  readonly compact?: boolean;
  readonly count: number;
  readonly dimmed: boolean;
  /**
   * A card to lay face up as the frontmost layer, which takes the count's place
   * rather than sharing the middle of the card with it. Only the open discard has
   * one.
   */
  readonly face: Card | null;
  readonly max: number;
}): React.JSX.Element {
  const layers = layersFor(count, max);
  const theme = useTheme();

  // Two-thirds of a table card, by scaling the full-size stack rather than redrawing
  // it: the layering, the count and the theme's puck all come along unchanged, and
  // the outer box is the scaled size, so a flight aimed at it lands on what is drawn.
  const stack = (
    <div className={`relative h-24 w-16 ${dimmed ? "opacity-55" : ""}`}>
      {layers === 0 ? (
        <CardSlot size="table" />
      ) : (
        Array.from({ length: layers }, (_, index) => {
          // Back to front, so the last one sits square and the count printed
          // on top of it lines up with a card rather than the stack's edge.
          const depth = layers - 1 - index;
          return (
            <div
              key={depth}
              className="absolute inset-0"
              style={{ transform: `translate(${depth * 2}px, ${depth * -2}px)` }}
            >
              <CardBack size="table" />
            </div>
          );
        })
      )}
      {face === null ? (
        <span className="absolute inset-0 flex items-center justify-center">
          {theme === "hockey" ? (
            // The count on a puck. The number is the information and the spot
            // beneath it is decoration, so the number gets its own ground
            // instead of competing with the ring for the middle of the card.
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold tabular-nums text-white ring-1 ring-white/15 ${
                compact ? "bg-stone-950/60" : "bg-stone-950/85"
              }`}
            >
              {count}
            </span>
          ) : (
            <span className="text-xl font-bold tabular-nums text-white">{count}</span>
          )}
        </span>
      ) : (
        <div className="absolute inset-0">
          <CardFace card={face} size="table" />
        </div>
      )}
    </div>
  );

  return compact ? (
    <div className="relative h-16 w-[2.667rem]">
      <div className="absolute top-0 left-0 origin-top-left scale-[0.667]">{stack}</div>
    </div>
  ) : (
    stack
  );
}

/**
 * A pile that is only ever scenery: a stack, its count, and a word for what it is.
 *
 * Kept at full card size with the count printed across it. A compact strip was tried
 * — a small stack with the number beside it — to buy back about 120px of a phone's
 * height for the third choice below, on the reasoning that the deck's count is
 * derivable from the turn track and the opponent's hand row anyway. It reads worse:
 * the count on the card is the thing you actually look at, and at a third the size
 * there is nowhere to print it. §1.3's piles stand.
 *
 * **Two-thirds is the size they settled at**, drawn compact with a lighter badge: big
 * enough to keep the count printed across a card, small enough to stop being the
 * largest thing on the screen. They had been the largest and highest-contrast thing
 * there while rarely deciding anything, above the two cards that are the decision.
 */
function LabelledPile({
  compact,
  count,
  dimmed,
  label,
  max,
  stackRef,
}: {
  readonly compact: boolean;
  readonly count: number;
  readonly dimmed: boolean;
  readonly label: string;
  readonly max: number;
  /** Where a flight leaves from or lands, so it aims at the card and not the label. */
  readonly stackRef: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  return (
    <div className={`flex flex-col items-center ${compact ? "gap-1" : "gap-2"}`}>
      <div ref={stackRef}>
        <PileStack compact={compact} count={count} dimmed={dimmed} face={null} max={max} />
      </div>
      <p className={`text-white/50 ${compact ? "text-[0.65rem]" : "text-xs"}`}>{label}</p>
    </div>
  );
}

/**
 * The stock, as a stack that visibly wears down over the 26 turns.
 *
 * The draw phase is structurally about the deck emptying two cards at a time, and a
 * number alone in the top bar does not convey that. The thickness carries the same
 * information as the count, more bluntly.
 */
export function DrawDeck({
  compact = false,
  remaining,
  stackRef,
}: {
  /** See `LabelledPile`. */
  readonly compact?: boolean;
  readonly remaining: number;
  readonly stackRef: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  return (
    <LabelledPile
      compact={compact}
      count={remaining}
      dimmed={false}
      label="in the deck"
      max={DECK_SIZE}
      stackRef={stackRef}
    />
  );
}

/**
 * Where both players' thrown-away cards go.
 *
 * Inert, and dimmed to say so: a place for cards to land and never something to
 * open, every card in it face down and permanently gone including your own. What it
 * carries is the count, which is the one thing about the pile a player needs — and
 * `stackRef`, so a card thrown away has somewhere to fly to.
 */
export function DiscardPile({
  compact = false,
  count,
  label,
  stackRef,
}: {
  /** See `LabelledPile`. */
  readonly compact?: boolean;
  readonly count: number;
  readonly label: string;
  /** Where a flight lands, so it aims at the card and not the label. */
  readonly stackRef: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  return (
    <div className={`flex flex-col items-center ${compact ? "gap-1" : "gap-2"}`}>
      <div ref={stackRef}>
        <PileStack compact={compact} count={count} dimmed face={null} max={TOTAL_DISCARDS} />
      </div>
      <p className={`text-white/50 ${compact ? "text-[0.65rem]" : "text-xs"}`}>{label}</p>
    </div>
  );
}
