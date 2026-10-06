// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { newRubber } from "@hb/engine";
import type { PlayerId, PlayerView } from "@hb/engine";
import { afterEach, describe, expect, it } from "vitest";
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
  readonly rematch: boolean;
  readonly sameBoards: boolean;
}): void {
  render(
    createElement(DealComplete, {
      format: "rubber",
      halfComplete: false,
      matchComplete: true,
      matchWinner: ME,
      onDone: options.onDone,
      onNextDeal: () => {},
      onPlaySameBoards: options.sameBoards ? () => {} : null,
      opponentName: "Computer",
      opponentRating: 1400,
      opponentWaitingToContinue: false,
      rematch: options.rematch,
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
      waitingToContinue: false,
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
   * another. Against the computer there is nothing else: Home's Play button starts the
   * next one.
   */
  it("offers only Done against the computer", () => {
    ended({ onDone: () => {}, rematch: false, sameBoards: false });
    expect(buttons()).toEqual(["Done"]);
  });

  /** At a table, playing again is the one way back to the same person, so it stays. */
  it("offers to play again at a table, under Done", () => {
    ended({ onDone: () => {}, rematch: true, sameBoards: false });
    expect(buttons()).toEqual(["Done", "Play again"]);
  });

  /** A return match is started from the rubber it returns and from nowhere else. */
  it("offers the same boards back after a rubber, under Done", () => {
    ended({ onDone: () => {}, rematch: false, sameBoards: true });
    expect(buttons()).toEqual(["Done", "Same boards back"]);
  });

  /** With nowhere to go back to, playing again is what is left, and takes the main button. */
  it("makes playing again the main button when there is no way home", () => {
    ended({ onDone: null, rematch: false, sameBoards: false });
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
