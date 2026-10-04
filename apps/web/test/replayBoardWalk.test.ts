// @vitest-environment jsdom
import { legalActionsForView, summarizeMatch } from "@hb/engine";
import type { DuplicateSummary, PlayerId } from "@hb/engine";
import { snapshotFor } from "@hb/protocol";
import { act, cleanup, screen } from "@testing-library/react";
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

/** Every row of the pad that opens onto its board, by name. */
function openableBoards(): string[] {
  return screen
    .queryAllByRole("button", { name: /^Board \d+$/ })
    .map((one) => one.getAttribute("aria-label") ?? "");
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
    tapTable();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(openableBoards()).toEqual(closed());
    waiting += halfPlayed().length;
    if (closed().length > 0) {
      return waiting;
    }
    board.next();
    settle(4000);
  }
  throw new Error("no board closed");
}

describe("a Replay session's boards on the real screen", () => {
  /**
   * Under the two hands, the reveal draws this board's row from the pad rather than the
   * deal's own breakdown: the board is the unit in Replay, and its two runs side by side
   * are what is worth seeing the moment one finishes.
   */
  it("shows the board's row under the revealed hands, not the deal's breakdown", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playOut();

    const lines = [...document.querySelectorAll("[data-run]")].map(
      (line) => line.getAttribute("data-run") ?? "",
    );
    expect(lines).toEqual(["first", "replay"]);
    expect(screen.getByText("Tap to continue")).toBeTruthy();
    // The breakdown's own row labels, which a rubber's reveal still draws.
    expect(screen.queryByText("Contract")).toBeNull();
  });

  it("opens a board once both its runs are in, and none still to come round", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    const waiting = playUntilABoardCloses();

    expect(waiting).toBeGreaterThan(0);
    expect(openableBoards()).toHaveLength(1);
  });

  it("shows both runs of an opened board, each with its hands", () => {
    renderBoard({ format: "duplicate", seat: ME, seed: 7 });
    playUntilABoardCloses();
    const [name] = openableBoards();

    tap(name!);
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
