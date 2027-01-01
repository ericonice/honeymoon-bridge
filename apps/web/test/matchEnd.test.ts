// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { newRubber } from "@hb/engine";
import type { PlayerId, PlayerView } from "@hb/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DealComplete } from "../src/ui/DealComplete.js";
import { TopBar } from "../src/ui/TopBar.js";

afterEach(() => {
  cleanup();
});

const ME: PlayerId = 0;
const view = { contract: null, me: ME, opponent: 1, phase: "complete" } as PlayerView;

/**
 * The screen that ends a match, with the ways off it it offers.
 *
 * A finished rubber, so `onPlaySameBoards` can be offered or withheld independently
 * of the rest — the one way on that only this screen can start.
 */
function ended(options: {
  readonly onDone: (() => void) | null;
  readonly onNextDeal?: () => void;
  readonly opponentWaitingToContinue?: boolean;
  readonly sameBoards: boolean;
  readonly waitingToContinue?: boolean;
}): void {
  render(
    createElement(DealComplete, {
      format: "rubber",
      halfComplete: false,
      matchComplete: true,
      matchWinner: ME,
      onDone: options.onDone,
      onNextDeal: options.onNextDeal ?? (() => {}),
      onPlaySameBoards: options.sameBoards ? () => {} : null,
      opponentName: "Computer",
      opponentRating: 1400,
      opponentWaitingToContinue: options.opponentWaitingToContinue ?? false,
      repeated: false,
      reviews: { kept: new Map(), open: () => {} },
      score: null,
      standing: {
        history: [],
        kind: "rubber",
        previous: [],
        previousPoints: null,
        rubber: { ...newRubber("rubber"), complete: true },
      },
      view,
      waitingToContinue: options.waitingToContinue ?? false,
    }),
  );
}

function buttons(): string[] {
  return screen.getAllByRole("button").map((one) => one.textContent ?? "");
}

describe("the end of a match", () => {
  /**
   * **An ending's main button is "Done".** It was "New rubber", big and white, with
   * "Done for now" a link under it — so the natural tap at the end of a match started
   * another. A rematch is second, and the same whoever is across the table.
   */
  it("offers Done, then a rematch", () => {
    ended({ onDone: () => {}, sameBoards: false });
    expect(buttons()).toEqual(["Done", "Rematch"]);
  });

  it("starts the next match from Rematch, and only leaves from Done", () => {
    const onDone = vi.fn();
    const onNextDeal = vi.fn();
    ended({ onDone, onNextDeal, sameBoards: false });
    fireEvent.click(screen.getByText("Rematch"));
    expect(onNextDeal).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  /** A rematch at a table takes both seats, so each half of the wait is said. */
  it("says it is waiting once you have asked, and can still be left", () => {
    ended({ onDone: () => {}, sameBoards: false, waitingToContinue: true });
    expect(buttons()).toEqual(["Done"]);
    expect(screen.getByText("Waiting for Computer…")).toBeTruthy();
  });

  it("says when the other player has asked", () => {
    ended({ onDone: () => {}, opponentWaitingToContinue: true, sameBoards: false });
    expect(buttons()).toEqual(["Done", "Rematch"]);
    expect(screen.getByText("Computer wants a rematch")).toBeTruthy();
  });

  /** A return match is started from the rubber it returns and from nowhere else. */
  it("offers the same boards back after a rubber, last", () => {
    ended({ onDone: () => {}, sameBoards: true });
    expect(buttons()).toEqual(["Done", "Rematch", "Same boards back"]);
  });

  /** With nowhere to go back to, playing again is what is left, and takes the main button. */
  it("makes playing again the main button when there is no way home", () => {
    ended({ onDone: null, sameBoards: false });
    expect(buttons()).toEqual(["New rubber"]);
  });
});

describe("the title once a match is over", () => {
  const bar = (ended: string | null): string => {
    render(
      createElement(TopBar, {
        ended,
        onLeave: null,
        onShowSettings: () => {},
        onSkipPhase: null,
        phase: "complete",
        view,
      }),
    );
    return screen.getByRole("heading").textContent ?? "";
  };

  it("names what ended rather than the deal", () => {
    expect(bar("Session complete")).toBe("Session complete");
  });

  it("still says the deal is complete between deals", () => {
    expect(bar(null)).toBe("Deal complete");
  });
});
