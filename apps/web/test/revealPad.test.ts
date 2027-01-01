// @vitest-environment jsdom
import { legalActionsForView } from "@hb/engine";
import type { Contract, DealRecord, PlayerId, ScoreDetail } from "@hb/engine";
import { snapshotFor } from "@hb/protocol";
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { board, renderBoard, settle, stubBrowser } from "./support/board.js";

beforeEach(() => {
  vi.useFakeTimers();
  stubBrowser();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ME: PlayerId = 0;
const EARLIER_CONTRACT: Contract = { declarer: ME, doubling: "none", level: 2, strain: "H" };

/** One deal already on the scorepad before this rubber's current deal was dealt. */
function earlierDeal(): DealRecord {
  const detail: ScoreDetail = {
    contractTricks: 8,
    honors: [0, 0],
    insult: 0,
    made: true,
    overtricks: 0,
    slamBonus: 0,
    undertricks: 0,
  };
  return {
    contract: EARLIER_CONTRACT,
    score: { aboveLine: [0, 0], belowLine: [60, 0], detail },
    starter: ME,
    tricksWon: [8, 5],
    wonGameBy: null,
  };
}

/**
 * Drives the deal on the table through the auction and play, preferring a bid
 * over a pass so it reaches a real contract rather than being passed out — the
 * same driver `finalHorn.test.ts` uses.
 */
function driveToComplete(): void {
  for (let step = 0; step < 200; step += 1) {
    const onTable = board.deal;
    if (onTable.phase === "complete") {
      return;
    }
    const actor = onTable.toAct;
    const view = snapshotFor(board.match, actor).view;
    const legal = legalActionsForView(view).filter((action) => action.type !== "claim");
    const bidding = onTable.phase === "auction";
    const action =
      bidding && view.auction.length === 0
        ? (legal.find((call) => call.type === "call" && call.call.type === "bid") ?? legal[0]!)
        : bidding
          ? (legal.find((call) => call.type === "call" && call.call.type === "pass") ?? legal[0]!)
          : legal[0]!;
    board.apply(actor, action);
    settle(4000);
  }
  throw new Error("deal did not finish");
}

/** A row of `Scorepad`'s own history — see its exact class in `Scorepad.tsx`'s `DealLine`. */
function scorepadRows(): NodeListOf<Element> {
  return document.querySelectorAll('[class="flex items-baseline justify-between gap-2 py-1"]');
}

/**
 * **In a rubber the reveal is the scorepad and nothing else.** It used to be two
 * stages — the hand's own breakdown with both hands face up, then a tap for the
 * scorepad — and the breakdown said nothing the pad's own row does not, while the
 * hands are on a board's page for anyone who wants them. Matched on `Scorepad`'s own
 * row class rather than on the contract text, since the deal just played could bid
 * the same contract as the seeded one and make the assertion pass for the wrong
 * reason; and on `data-card-id`, which every rendered card carries, so this counts
 * real cards rather than trusting a layout class to mean "empty".
 */
test("the reveal is the rubber's scorepad, with no hands on it", () => {
  renderBoard({ played: [earlierDeal()], seat: ME, seed: 5 });
  driveToComplete();
  expect(board.deal.contract).not.toBeNull();

  // The last trick's own hold and sweep, then the reveal.
  settle(8000);
  expect(document.body.textContent).toContain("Tap to continue");
  // The seeded deal and the one just played, both on the pad at once.
  expect(scorepadRows()).toHaveLength(2);
  expect(document.querySelectorAll("[data-card-id]")).toHaveLength(0);
  expect(document.querySelector("footer")).toBeNull();
});

/** One screen, so one tap goes on to the next deal. */
test("a single tap on the reveal goes straight on to the next deal", () => {
  renderBoard({ played: [earlierDeal()], seat: ME, seed: 5 });
  driveToComplete();
  settle(8000);

  const table = document.querySelector<HTMLElement>("main div");
  act(() => {
    table?.click();
  });
  settle(4000);

  expect(board.deal.phase).not.toBe("complete");
});
