// @vitest-environment jsdom
import { actOn, dealOf, legalActions, nextIn, startMatch, summarizeMatch } from "@hb/engine";
import type { MatchState } from "@hb/engine";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setDifficulty, setPreferredFormat, setSessionDeals, setSessionOrder } from "../src/game/identity.js";
import { useLocalSession } from "../src/game/localSession.js";
import { loadRobotMatch, saveRobotMatch } from "../src/game/robotPersistence.js";

/**
 * A rematch against the computer: new cards, and everything else as it was.
 *
 * Each match is played out in the engine and then resumed, which is the only way into
 * the hook with a match already finished.
 */

beforeEach(() => {
  // Nothing here may reach a server, and a field that never comes back is a case below.
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function playOut(start: MatchState): MatchState {
  let match = start;
  for (let deals = 0; deals < 60; deals++) {
    while (dealOf(match).phase !== "complete") {
      const deal = dealOf(match);
      const actions = legalActions(deal, deal.toAct).filter((one) => one.type !== "claim");
      match = actOn(match, deal.toAct, actions[0]!);
    }
    if (summarizeMatch(match).complete) {
      return match;
    }
    match = nextIn(match, 1000 + deals);
  }
  throw new Error("match did not finish");
}

function resume(match: MatchState): void {
  saveRobotMatch({
    boardOffers: [],
    dealSeed: 7,
    match,
    reported: false,
    rung: "kitchen",
    version: 2,
  });
}

/** What has been queued for the server, as the match reports among it. */
function matchesReported(): number {
  const queued = JSON.parse(localStorage.getItem("hb.outbox") ?? "[]") as { url: string; body: string }[];
  return queued.filter((one) => one.body.includes('"pointsAgainst"')).length;
}

describe("a rematch against the computer", () => {
  it("deals new boards under the finished session's settings, not the current ones", () => {
    const finished = playOut(
      startMatch({
        boards: 2,
        firstBoard: 500,
        format: "duplicate",
        schedule: "random",
        scoring: "imps",
        seed: 31,
        starter: 0,
      }),
    );
    resume(finished);
    // Everything a fresh start would read, set to something else.
    setPreferredFormat("rubber");
    setSessionDeals(16);
    setSessionOrder("halves");
    setDifficulty("championship");

    const { result } = renderHook(() => useLocalSession());
    expect(result.current.matchComplete).toBe(true);
    expect(matchesReported()).toBe(1);

    act(() => {
      result.current.nextDeal();
    });

    expect(result.current.matchComplete).toBe(false);
    expect(result.current.dealsPlayed).toBe(0);
    expect(result.current.rung).toBe("kitchen");
    expect(result.current.releaseVersion).toBe(2);

    const saved = loadRobotMatch()!.match;
    if (saved.kind !== "duplicate" || finished.kind !== "duplicate") {
      throw new Error("a session's rematch is a session");
    }
    expect(saved.session.boards).toHaveLength(2);
    expect(saved.session.scheduleKind).toBe("random");
    expect(saved.session.scoring).toBe("imps");
    const before = finished.session.boards.map((one) => one.seed);
    expect(saved.session.boards.some((one) => before.includes(one.seed))).toBe(false);
    // The finished match is recorded once, and starting another records nothing.
    expect(matchesReported()).toBe(1);
  });

  /**
   * A Doop session is remounted rather than dealt, and the mount resumes whatever is
   * saved. Asked for before the last board's field arrived, that was the finished
   * session itself.
   */
  it("files a Doop session and lets go of it, even before its fields arrive", () => {
    localStorage.setItem("hb.session", "a-session");
    resume(
      playOut(
        startMatch({
          fieldBoards: [{ ids: ["one", null], seed: 9, starter: 0, vulnerable: [false, false] }],
          firstBoard: 1,
          format: "field",
          me: 0,
          seed: 3,
          starter: 0,
        }),
      ),
    );
    const onNewSession = vi.fn();
    const { result } = renderHook(() => useLocalSession({ onNewSession }));
    expect(result.current.matchComplete).toBe(true);
    expect(matchesReported()).toBe(0);
    expect(loadRobotMatch()).not.toBeNull();

    act(() => {
      result.current.nextDeal();
    });

    expect(onNewSession).toHaveBeenCalledTimes(1);
    expect(matchesReported()).toBe(1);
    expect(loadRobotMatch()).toBeNull();
  });
});
