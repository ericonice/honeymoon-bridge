// @vitest-environment jsdom
import { legalActionsForView, summarizeMatch } from "@hb/engine";
import type { PlayerId } from "@hb/engine";
import { snapshotFor } from "@hb/protocol";
import { act, cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { board, renderBoard, settle, stubBrowser } from "./support/board.js";

/**
 * A mirror played on the real board, for the one rule its board page lives on: a
 * board opens only once it will not be dealt again.
 *
 * Driven rather than rendered from a fixture, because what is under test is *when* a
 * row starts offering its board — and that depends on the standing a real pair passes
 * through, half time included, which a hand-built standing would agree with by
 * construction.
 */

const ME: PlayerId = 0;

beforeEach(() => {
  vi.useFakeTimers();
  stubBrowser();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Plays the deal on the table out, opening the cheapest contract so one is reached. */
function playOut(): void {
  for (let step = 0; step < 200; step += 1) {
    const onTable = board.deal;
    if (onTable.phase === "complete") {
      settle(8000);
      return;
    }
    const actor = onTable.toAct;
    const view = snapshotFor(board.match, actor).view;
    const legal = legalActionsForView(view).filter((action) => action.type !== "claim");
    const opening =
      onTable.phase === "auction" && view.auction.length === 0
        ? legal.find((one) => one.type === "call" && one.call.type === "bid")
        : undefined;
    const passing =
      onTable.phase === "auction"
        ? legal.find((one) => one.type === "call" && one.call.type === "pass")
        : undefined;
    board.apply(actor, opening ?? passing ?? legal[0]!);
    settle(4000);
  }
  throw new Error("the deal did not finish");
}

function deals(): number {
  return summarizeMatch(board.match).dealsPlayed;
}

/** Plays deals until the first half is over, leaving its last deal on the table. */
function playFirstHalf(): number {
  for (let played = 0; played < 40; played += 1) {
    playOut();
    if (summarizeMatch(board.match).halfComplete) {
      return deals();
    }
    board.next();
    settle(4000);
  }
  throw new Error("the first half did not end");
}

/**
 * Opens the Score page from the strip — which is where the whole pad is now: the reveal
 * after a deal shows only the board just played, and a tap goes on to the next deal.
 */
function openScore(): HTMLElement {
  tap("Show the score");
  const page = screen.getByRole("heading", { name: "Score" }).closest<HTMLElement>('[class*="inset-0"]');
  if (page === null) {
    throw new Error("the Score page did not open");
  }
  return page;
}

/** Every row of the Score page's pad that opens onto its board, by name. */
function openableBoards(page: HTMLElement): string[] {
  return within(page)
    .queryAllByRole("button", { name: /^Board \d+$/ })
    .map((one) => one.getAttribute("aria-label") ?? "");
}

function closeScore(page: HTMLElement): void {
  act(() => {
    within(page).getByRole("button", { name: /Back/ }).click();
  });
}

/** A tap on the table, which is what moves the reveal on to the pad. */
function tapTable(): void {
  const table = document.querySelector<HTMLElement>("main div");
  act(() => {
    table?.click();
  });
}

function tap(name: string | RegExp): void {
  act(() => {
    screen.getByRole("button", { name }).click();
  });
}

describe("a mirror's boards on the real screen", () => {
  /** The same in a mirror: both hands together above the whole pad. */
  it("reveals both hands together above the whole pad, not the deal's breakdown", () => {
    renderBoard({ format: "mirror", seat: ME, seed: 7 });
    playOut();
    board.next();
    settle(4000);
    playOut();

    // Both boards played so far — the pad, not only the deal just played.
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(document.querySelectorAll(".card-face")).toHaveLength(26);
    expect(document.querySelector("footer")).toBeNull();
    expect(screen.getByText("Tap to continue")).toBeTruthy();
    expect(screen.queryByText("Contract")).toBeNull();
  });

  it("opens no board in the first half, half time included", () => {
    renderBoard({ format: "mirror", seat: ME, seed: 7 });
    const length = playFirstHalf();
    const page = openScore();

    // The anti-vacuity half: the pad is on screen and has rows, so finding no
    // openable one means none was offered rather than that nothing was drawn.
    expect(length).toBeGreaterThan(1);
    expect(within(page).getAllByRole("listitem").length).toBe(length);
    expect(openableBoards(page)).toEqual([]);
  });

  it("opens a board once its replay has been played, and not the ones still to come", () => {
    renderBoard({ format: "mirror", seat: ME, seed: 7 });
    const length = playFirstHalf();
    expect(length).toBeGreaterThan(1);

    board.next();
    settle(4000);
    expect(summarizeMatch(board.match).halfComplete).toBe(false);
    playOut();
    const page = openScore();

    expect(openableBoards(page)).toEqual(["Board 1"]);

    act(() => {
      within(page).getByRole("button", { name: "Board 1" }).click();
    });
    expect(screen.getByRole("heading", { name: "Board 1" })).toBeTruthy();
    // Both halves' deals are kept, so each tab draws hands and an auction rather than
    // the line saying they were not kept.
    expect(screen.getByRole("button", { name: "First half" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("The hands")).toBeTruthy();
    tap("Second half");
    expect(screen.getByText("The hands")).toBeTruthy();
    expect(screen.queryByText(/not kept/)).toBeNull();
  });
});
