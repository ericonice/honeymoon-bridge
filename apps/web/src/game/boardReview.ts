import { finishedHandsFor } from "@hb/engine";
import type { AuctionEntry, Card, FieldBoard, Pair, PlayerId } from "@hb/engine";
import { useCallback, useRef, useState } from "react";
import type { GameSession } from "./session.js";

/**
 * A board you have finished, kept so it can be looked at again.
 *
 * Everything in here was on screen at the reveal and is public by then: both hands
 * were played face up to thirteen tricks, and the auction was made in the open. It
 * is kept rather than re-derived because nothing else keeps it — `FieldResult`
 * records what a board *came to*, and a seed reconstructs a stock rather than the
 * two hands thirteen keep-or-reject decisions each built out of it.
 *
 * **Deliberately not on the wire.** The tempting version hangs this off
 * `FieldResult`, which puts both hands inside `snapshotFor` and re-introduces the
 * conditional permission in `packages/protocol/test/snapshot.test.ts` that
 * withdrawing the open discard removed. This is what the client saw, held by the
 * client, so the projection keeps having no exceptions.
 *
 * **Discards are not in it**, and their absence is a rule rather than an oversight:
 * a player has seen the thirteen cards they threw and remembering them is part of
 * §1, which is why `PlayerView` omits them. A screen that handed them back would be
 * the back door to a decision taken at the front.
 */
export interface BoardReview {
  readonly auction: readonly AuctionEntry[];
  readonly hands: Pair<readonly Card[]>;
  readonly tricks: Pair<number>;
}

export type BoardReviews = ReadonlyMap<string, BoardReview>;

/**
 * What a pad needs in order to offer a way back into a board.
 *
 * One object rather than a map and a callback threaded separately, because every
 * screen that draws a pad has to carry both and neither means anything alone.
 */
export interface BoardReviewing {
  /** Boards of this sitting that were kept — a pad offers nothing for the rest. */
  readonly kept: BoardReviews;
  /** Opens the panel on a board, by its place in the session. */
  open(at: number): void;
}

/**
 * What identifies one side of a stock, for a review to be filed and found under.
 *
 * The board's own id where there is one, which is what §1.8a ranks against. A seed
 * and a starter where there is not — solo play names only the seat the person
 * holds, so the other stream has no id, and a session played against a server too
 * old to have handed one over has none at all.
 *
 * One function rather than the expression written twice, for the reason `boardKeyOf`
 * exists: the copy that files a review and the copy that looks one up have to agree,
 * and a comment saying they do is not a mechanism.
 */
export function reviewKeyOf(board: FieldBoard, me: PlayerId): string {
  return board.ids[me] ?? `${board.seed}:${board.starter}`;
}

/**
 * Where one run of a board played twice is filed: the format, which run, which board.
 *
 * Not a seed, because a seed never reaches a client — and a position is enough. A
 * mirror's second half replays the first's boards in order, so deal `at` of either half
 * is one board; a Replay session numbers its boards outright. Prefixed by format so it
 * can never meet a Doop key, or the other format's, in the same map.
 */
export function runReviewKey(format: TwoRunFormat, run: 1 | 2, at: number): string {
  return `${format}:${run}:${at}`;
}

/** The formats whose boards are played twice and opened as a pair of runs. */
export type TwoRunFormat = "mirror" | "replay";

/**
 * Keeps every board of this sitting that can be looked back at.
 *
 * **Doop is the one format where this costs nothing**, and that is the rule rather
 * than a fact about this screen: a board here is played once, and `fieldBoardsFor`
 * excludes seeds met in earlier sessions, so nothing learnt from looking back can be
 * spent on a board still to come. In a return match the same facility would hand over
 * the second run, so it is not offered there. **A mirror and Replay file every deal but
 * open a board only once it will not come back** — see `boardRuns.ts`, which is where
 * that is decided; keeping a first run is harmless, looking at it early is not.
 *
 * Filed at the moment a board is complete, which is the only moment the hands exist
 * to be filed — the reveal shows them and the next deal replaces the state they came
 * from. `finishedHandsFor` is the whole of that test and is deliberately the only
 * one: it answers null for anything short of a full thirteen tricks, so a deal in
 * progress and a board finished by an accepted **claim** both come back with nothing
 * to keep. Guarding on the phase as well reads as belt and braces and is not — it is
 * a second condition that cannot fail independently, and a test aimed at it passes
 * whatever the code does.
 *
 * A ref written during render rather than state set in an effect, for the reason
 * `useShownPhase` gives: what is filed is a pure function of the render it is filed
 * from, and it has to be there for the screen drawn by that same commit. Writing the
 * same board twice is a no-op, which is what makes that safe.
 *
 * It lives and dies with the mount, which is exactly the life of a sitting: starting
 * a new session remounts, and a board is never worth reviewing after the session it
 * was played in.
 *
 * **Which panel is open is held here too, and drawn by `GameBoard` rather than by the
 * pad.** A pad is drawn in three places, one of which is already inside an overlay
 * and another inside the reveal's own tap-to-continue area — so a panel owned by the
 * pad is a modal nested in whatever happens to be around it. Owned at the top it is a
 * sibling of every other overlay, which is what all of them already are.
 */
/**
 * Files the run of a board played twice that just finished, if it can be.
 *
 * **A position is only an identity within one match**, so the first deal of a fresh
 * one clears what the last one filed. Without it a new pair's board 3, passed out and
 * so never filed, would open onto the previous pair's board 3 — hands and an auction
 * from a different deal under this one's contract. Nothing of the new match can have
 * been filed by then, so clearing loses nothing.
 */
function fileRun(
  kept: Map<string, BoardReview>,
  format: TwoRunFormat,
  where: RunPlace,
  view: GameSession["view"],
): void {
  if (where === "fresh") {
    for (const key of [...kept.keys()]) {
      if (key.startsWith(`${format}:`)) {
        kept.delete(key);
      }
    }
    return;
  }
  const key = runReviewKey(format, where.run, where.at);
  if (kept.has(key)) {
    return;
  }
  const hands = finishedHandsFor(view);
  if (hands !== null) {
    kept.set(key, { auction: view.auction, hands, tricks: view.tricksWon });
  }
}

/** Which run of which board, or "fresh" at the first deal of a match. */
type RunPlace = { readonly at: number; readonly run: 1 | 2 } | "fresh";

/**
 * Which run of which board the deal just finished was, for `fileRun` — or null in a
 * format that plays nothing twice.
 *
 * A mirror's is the last of its half's history, a Replay session's is `lastCompleted`.
 * Either can name a deal while the *next* one is already being played, which is
 * harmless — that deal has no thirteen tricks yet, so `finishedHandsFor` declines it.
 */
function runOnTable(
  session: GameSession,
): { readonly format: TwoRunFormat; readonly where: RunPlace } | null {
  const { standing } = session;
  if (standing.kind === "rubber" && session.format === "mirror") {
    const half = standing.previousPoints === null ? 1 : 2;
    return {
      format: "mirror",
      where:
        half === 1 && standing.history.length === 0
          ? "fresh"
          : { at: standing.history.length - 1, run: half },
    };
  }
  if (standing.kind === "duplicate") {
    const { dealsPlayed, lastCompleted } = standing.summary;
    return {
      format: "replay",
      where:
        dealsPlayed === 0 || lastCompleted === null
          ? "fresh"
          : { at: lastCompleted.board, run: lastCompleted.replay ? 2 : 1 },
    };
  }
  return null;
}

export function useBoardReviews(session: GameSession): {
  /** What to hand a pad. */
  readonly reviewing: BoardReviewing;
  /** Which board's panel is open, or null. Read by whoever draws it. */
  readonly showing: number | null;
  close(): void;
} {
  const kept = useRef<Map<string, BoardReview>>(new Map());
  const [showing, setShowing] = useState<number | null>(null);
  const { standing, view } = session;

  const twice = runOnTable(session);
  if (twice !== null) {
    fileRun(kept.current, twice.format, twice.where, view);
  }

  if (standing.kind === "field") {
    const played = standing.summary.results[standing.summary.results.length - 1];
    if (played !== undefined) {
      const key = reviewKeyOf(played.board, view.me);
      if (!kept.current.has(key)) {
        const hands = finishedHandsFor(view);
        if (hands !== null) {
          kept.current.set(key, { auction: view.auction, hands, tricks: view.tricksWon });
        }
      }
    }
  }

  return {
    close: useCallback(() => {
      setShowing(null);
    }, []),
    reviewing: { kept: kept.current, open: setShowing },
    showing,
  };
}
