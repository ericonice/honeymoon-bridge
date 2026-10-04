// @vitest-environment jsdom
import { legalActionsForView, summarizeMatch } from "@hb/engine";
import type { DuplicateSummary, PlayerId } from "@hb/engine";
import { snapshotFor } from "@hb/protocol";
import { act, cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { board, renderBoard, settle, stubBrowser } from "./support/board.js";

/**
 * A Replay session played on the real board, for the rule its board page lives on: a
 * board opens once both its runs are in, and not while it is still to come round.
 *
 * Driven rather than built, because the schedule decides which boards are half-played
 * at any moment, and that is exactly the state under test.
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

function summary(): DuplicateSummary {
  const standing = summarizeMatch(board.match).standing;
  if (standing.kind !== "duplicate") {
    throw new Error("not a Replay session");
  }
  return standing.summary;
}

/** The boards with exactly one run in, which are the ones that must not open. */
function halfPlayed(): string[] {
  return summary()
    .boards.filter((one) => one.played.length === 1)
    .map((one) => `Board ${one.board + 1}`);
}

function closed(): string[] {
  return summary()
    .boards.filter((one) => one.margin !== null)
    .map((one) => `Board ${one.board + 1}`);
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

/** The Score page already open. */
function scorePage(): HTMLElement {
  return screen.getByRole("heading", { name: "Score" }).closest<HTMLElement>('[class*="inset-0"]')!;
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

/**
 * Plays deals, checking the pad after each, until a board closes.
 *
 * Every pad on the way must offer exactly the closed boards — none, until one closes —
 * and the half-played ones are counted, so a walk that never passed through a board
 * waiting for its replay fails rather than passes.
 */
function playUntilABoardCloses(): number {
  let waiting = 0;
  for (let dealt = 0; dealt < 20; dealt += 1) {
    playOut();
    const page = openScore();
    expect(within(page).getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(openableBoards(page)).toEqual(closed());
    waiting += halfPlayed().length;
    if (closed().length > 0) {
      return waiting;
    }
    closeScore(page);
    board.next();
    settle(4000);
  }
  throw new Error("no board closed");
}

describe("a Replay session's boards on the real screen", () => {
  /**
   * The reveal is the whole pad under both hands laid together: the board is the unit in
   * Replay, so the moment a deal ends is the moment to see it beside every other board.
   */
  it("reveals both hands together above the whole pad, not the deal's breakdown", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playOut();

    // Every board of the session, not only the one just played.
    expect(screen.getAllByRole("listitem")).toHaveLength(summary().boards.length);
    expect(summary().boards.length).toBeGreaterThan(1);
    // Both thirteens face up, once each: yours moved up beside theirs, and the footer
    // that holds it the rest of the time is withheld rather than drawing it again.
    expect(document.querySelectorAll(".card-face")).toHaveLength(26);
    expect(document.querySelector("footer")).toBeNull();
    expect(screen.getByText("Tap to continue")).toBeTruthy();
    // The breakdown's own row labels, which a rubber's reveal still draws.
    expect(screen.queryByText("Contract")).toBeNull();
  });

  /**
   * **One stage, so one tap goes on.** The reveal used to stage a second time to draw
   * the whole pad; with the board's row already under the hands, that tap cost every
   * deal something the strip's Score button gives whenever it is wanted.
   */
  /**
   * The strip holds the old score until the screen explaining the new one is up — and
   * here that screen is the reveal, since it is the only stage. Held any longer, the
   * strip would sit on the old total under a row already showing the new one.
   */
  it("moves the strip's score with the reveal, since the reveal is the only stage", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playOut();
    expect(screen.getByText("Tap to continue")).toBeTruthy();

    const margin = summary().margin[ME];
    // Anti-vacuity: the deal moved the score, so the strip showing it means it moved.
    expect(margin).not.toBe(0);
    const strip = document.querySelector('[aria-label="Show the score"]')?.textContent ?? "";
    expect(strip).toContain(`Points${margin > 0 ? "+" : "−"}${Math.abs(margin)}`);
  });

  it("goes straight on to the next deal from the reveal", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playOut();
    expect(board.deal.phase).toBe("complete");

    tapTable();
    settle(4000);
    expect(board.deal.phase).not.toBe("complete");
    expect(summarizeMatch(board.match).dealsPlayed).toBe(1);
  });

  it("opens a board once both its runs are in, and none still to come round", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    const waiting = playUntilABoardCloses();

    expect(waiting).toBeGreaterThan(0);
    expect(openableBoards(scorePage())).toHaveLength(1);
  });

  it("shows both runs of an opened board, each with its hands", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playUntilABoardCloses();
    const page = scorePage();
    const [name] = openableBoards(page);

    // The Score page's row rather than any button of that name: the reveal under it draws
    // the same board's row, and it opens too.
    act(() => {
      within(page).getByRole("button", { name: name! }).click();
    });
    expect(screen.getByRole("heading", { name: name! })).toBeTruthy();
    expect(screen.getByRole("button", { name: "First play" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("The hands")).toBeTruthy();
    tap("Replay");
    expect(screen.getByText("The hands")).toBeTruthy();
    expect(screen.queryByText(/not kept/)).toBeNull();
  });
});
