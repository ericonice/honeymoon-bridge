// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { Card, Pair, PlayerId } from "@hb/engine";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BoardReview } from "../src/game/boardReview.js";
import type { BoardRun } from "../src/game/boardRuns.js";
import { RUN_NAMES } from "../src/game/boardRuns.js";
import { TwoRunsPage } from "../src/ui/TwoRunsPage.js";
import { stubBrowser } from "./support/board.js";

beforeEach(() => {
  stubBrowser();
});

afterEach(() => {
  cleanup();
});

const ME: PlayerId = 0;
const THEM: PlayerId = 1;

/**
 * The board from the report that asked for this: 3NT by whoever held North, down one,
 * both times. You held North on the first play and the computer on the replay, so read
 * from your chair it was −50 and then +50 — two results — and read by position it is
 * one result twice, which is a flat board.
 */
function flatBoard(): { first: BoardRun; second: BoardRun } {
  const run = (north: PlayerId, net: number): BoardRun => ({
    contract: { declarer: north, doubling: "none", level: 3, strain: "NT" },
    honors: null,
    net,
    north,
    tricks: north === 0 ? [8, 5] : [5, 8],
    vulnerable: [false, false],
  });
  return { first: run(ME, -50), second: run(THEM, 50) };
}

const SPADES: readonly Card[] = [{ rank: 14, suit: "S" }];
const HEARTS: readonly Card[] = [{ rank: 2, suit: "H" }];

/** Hands told apart by one card each, so a row can be checked for whose it is. */
function kept(hands: Pair<readonly Card[]>): BoardReview {
  return { auction: [], hands, tricks: [8, 5] };
}

function show(): void {
  const { first, second } = flatBoard();
  render(
    createElement(TwoRunsPage, {
      at: 0,
      board: { first, second },
      me: ME,
      names: RUN_NAMES.replay,
      onBack: () => {},
      opponentName: "Computer",
      // On the first play you held the spade hand as North; on the replay the computer
      // held North — the same cards — and you held the heart hand as South.
      reviews: { first: kept([SPADES, HEARTS]), second: kept([HEARTS, SPADES]) },
    }),
  );
}

function runLines(): string[] {
  return [...document.querySelectorAll("[data-run]")].map((line) =>
    (line.textContent ?? "").replace(/\s+/g, " ").trim(),
  );
}

describe("a board played twice, read by position", () => {
  it("reads a flat board as the same result twice, and nothing to you overall", () => {
    show();
    const lines = runLines();
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line).toContain("by North");
      expect(line).toContain("N/S −50");
    }
    expect(lines[0]).toContain("North you · South Computer");
    expect(lines[1]).toContain("North Computer · South you");
    // What the board came to for you, beside the title — the one figure in your terms.
    expect(screen.getByRole("heading", { name: "Board 1" }).parentElement?.textContent).toContain(
      "you 0",
    );
  });

  it("keeps North's cards on top in both runs, whoever held them", () => {
    show();
    // The top hand row: its caption, and the cards drawn beside it.
    const top = (): { cards: string; name: string } => {
      // Within the hands block: the auction's column headings carry the same names.
      const hands = [...document.querySelectorAll("p")].find(
        (p) => p.textContent === "The hands",
      )?.parentElement;
      const caption = [...(hands?.querySelectorAll("p") ?? [])].find((p) =>
        /^(North|South) · /.test(p.textContent ?? ""),
      );
      return {
        cards: caption?.nextElementSibling?.textContent ?? "",
        name: caption?.textContent ?? "",
      };
    };

    const first = top();
    expect(first.name).toBe("North · you");
    // Anti-vacuity: the row really draws a card, so an equal one below means the same.
    expect(first.cards).not.toBe("");

    act(() => {
      screen.getByRole("button", { name: "Replay" }).click();
    });
    const second = top();
    expect(second.name).toBe("North · Computer");
    // The same cards in the same place: what changed is who held them.
    expect(second.cards).toBe(first.cards);
  });

  it("heads the auction North then South, and names the declarer by position", () => {
    show();
    const record = document.querySelector(".scorecard");
    const heads = [...(record?.querySelectorAll("p.pb-1") ?? [])].map((p) => p.textContent);
    expect(heads).toEqual(["North · you", "South · Computer"]);

    act(() => {
      screen.getByRole("button", { name: "Replay" }).click();
    });
    const after = [...(document.querySelector(".scorecard")?.querySelectorAll("p.pb-1") ?? [])].map(
      (p) => p.textContent,
    );
    expect(after).toEqual(["North · Computer", "South · you"]);
  });
});
