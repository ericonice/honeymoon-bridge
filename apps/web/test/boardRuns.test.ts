// @vitest-environment jsdom
import { actOn, dealOf, legalActionsForView, newRubber, nextIn, startMatch, summarizeMatch } from "@hb/engine";
import type { DealAction, DealRecord, MatchStanding, MatchState, Pair, PlayerView } from "@hb/engine";
import { snapshotFor } from "@hb/protocol";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useBoardReviews } from "../src/game/boardReview.js";
import { mirrorBoardAt, vulnerableBefore } from "../src/game/boardRuns.js";
import type { GameSession } from "../src/game/session.js";

function deal(wonGameBy: DealRecord["wonGameBy"] = null): DealRecord {
  return { contract: null, score: null, starter: 0, tricksWon: [0, 0], wonGameBy };
}

function standing(options: {
  readonly complete?: boolean;
  readonly first: number;
  readonly previousPoints?: Pair<number> | null;
  readonly second: number;
}): MatchStanding {
  return {
    history: Array.from({ length: options.second }, () => deal()),
    kind: "rubber",
    previous: Array.from({ length: options.first }, () => deal()),
    previousPoints: options.previousPoints === undefined ? [0, 0] : options.previousPoints,
    rubber: { ...newRubber("game"), complete: options.complete ?? false },
  };
}

describe("when a mirror's board may be opened", () => {
  it("opens nothing in the first half", () => {
    const first = { ...standing({ first: 0, second: 0 }), previous: [], previousPoints: null };
    const during = { ...first, history: [deal(), deal(), deal()] } as MatchStanding;
    expect([0, 1, 2].map((at) => mirrorBoardAt("mirror", during, at, 0))).toEqual([null, null, null]);
  });

  it("opens a first-half board once its replay is played, and not before", () => {
    const now = standing({ first: 4, second: 2 });
    expect(mirrorBoardAt("mirror", now, 1, 0)?.second).not.toBeNull();
    expect(mirrorBoardAt("mirror", now, 2, 0)).toBeNull();
    expect(mirrorBoardAt("mirror", now, 3, 0)).toBeNull();
  });

  it("opens the first-half boards the second half never reached, once the match is over", () => {
    const over = standing({ complete: true, first: 4, second: 2 });
    const unreached = mirrorBoardAt("mirror", over, 3, 0);
    expect(unreached?.first).not.toBeNull();
    expect(unreached?.second).toBeNull();
    expect(mirrorBoardAt("mirror", over, 4, 0)).toBeNull();
  });

  it("opens a fresh board past the first half's length as soon as it is played", () => {
    const overrun = mirrorBoardAt("mirror", standing({ first: 2, second: 3 }), 2, 0);
    expect(overrun?.first).toBeNull();
    expect(overrun?.second).not.toBeNull();
  });

  it("opens nothing in a return match, whose earlier boards were never kept here", () => {
    expect(mirrorBoardAt("rubber", standing({ first: 4, second: 2 }), 0, 0)).toBeNull();
  });
});

describe("who was vulnerable on a deal of a half", () => {
  it("is whoever had won a game in that half before it", () => {
    const half = [deal(), deal(1), deal(), deal(0), deal()];
    expect(vulnerableBefore(half, 0)).toEqual([false, false]);
    // The deal that wins the game is not itself played vulnerable.
    expect(vulnerableBefore(half, 1)).toEqual([false, false]);
    expect(vulnerableBefore(half, 2)).toEqual([false, true]);
    expect(vulnerableBefore(half, 4)).toEqual([true, true]);
  });
});

/** Opens the cheapest contract so deals reach thirteen tricks, then plays anything. */
function next(view: PlayerView): DealAction {
  const legal = legalActionsForView(view).filter((one) => one.type !== "claim");
  if (view.phase === "auction") {
    const opening =
      view.auction.length === 0
        ? legal.find((one) => one.type === "call" && one.call.type === "bid")
        : undefined;
    return opening ?? legal.find((one) => one.type === "call" && one.call.type === "pass") ?? legal[0]!;
  }
  return legal[0]!;
}

function sessionOf(match: MatchState): GameSession {
  return snapshotFor(match, 0) as unknown as GameSession;
}

/**
 * Plays a whole match through the hook, then deals the next one, and reports how many
 * runs of `format` were filed during the first and how many survive into the second.
 */
function filedAcrossMatches(start: MatchState, format: string): { during: number; after: string[] } {
  let match = start;
  const { rerender, result } = renderHook((session: GameSession) => useBoardReviews(session), {
    initialProps: sessionOf(match),
  });
  const keys = (): string[] =>
    [...result.current.reviewing.kept.keys()].filter((key) => key.startsWith(`${format}:`));

  let during = 0;
  for (let dealt = 0; dealt < 60 && !summarizeMatch(match).complete; dealt += 1) {
    while (dealOf(match).phase !== "complete") {
      const actor = dealOf(match).toAct;
      match = actOn(match, actor, next(snapshotFor(match, actor).view));
    }
    rerender(sessionOf(match));
    during = keys().length;
    if (!summarizeMatch(match).complete) {
      match = nextIn(match, 1000 + dealt);
      rerender(sessionOf(match));
    }
  }
  expect(summarizeMatch(match).complete).toBe(true);

  match = nextIn(match, 99);
  rerender(sessionOf(match));
  return { after: keys(), during };
}

describe("what a board played twice files for its page", () => {
  // Each asserts the match really did file its runs, so finding none afterwards means
  // they were cleared rather than never kept.
  it("forgets the last pair's deals when a new mirror begins", () => {
    const { after, during } = filedAcrossMatches(
      startMatch({ firstBoard: 1, format: "mirror", seed: 11, starter: 0 }),
      "mirror",
    );
    expect(during).toBeGreaterThan(2);
    expect(after).toEqual([]);
  });

  it("forgets the last session's runs when a new Replay session begins", () => {
    const { after, during } = filedAcrossMatches(
      startMatch({ boards: 3, firstBoard: 1, format: "duplicate", seed: 11, starter: 0 }),
      "replay",
    );
    expect(during).toBeGreaterThan(2);
    expect(after).toEqual([]);
  });
});
