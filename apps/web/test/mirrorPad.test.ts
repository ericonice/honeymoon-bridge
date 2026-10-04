// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { newRubber } from "@hb/engine";
import type { Contract, DealRecord, Pair, PlayerId, PlayerView, RubberState } from "@hb/engine";
import { afterEach, describe, expect, it } from "vitest";
import { Scorepad } from "../src/ui/Scorepad.js";
import { said } from "./support/said.js";

afterEach(() => {
  cleanup();
});

const ME: PlayerId = 0;
const THEM: PlayerId = 1;

function contract(declarer: PlayerId): Contract {
  return { declarer, doubling: "none", level: 2, strain: "H" };
}

/** A deal that paid `below` under the line to its declarer and nothing else. */
function deal(declarer: PlayerId, below: number, over: Partial<DealRecord> = {}): DealRecord {
  const belowLine: Pair<number> = declarer === 0 ? [below, 0] : [0, below];
  return {
    contract: contract(declarer),
    score: {
      aboveLine: [0, 0],
      belowLine,
      detail: {
        contractTricks: 8,
        honors: [0, 0],
        insult: 0,
        made: true,
        overtricks: 0,
        slamBonus: 0,
        undertricks: 0,
      },
    },
    starter: ME,
    tricksWon: declarer === 0 ? [8, 5] : [5, 8],
    wonGameBy: null,
    ...over,
  };
}

/** A half's rubber after its deals, with an optional game bonus to whoever won it. */
function rubber(deals: readonly DealRecord[], bonus: Pair<number> = [0, 0], complete = false): RubberState {
  const below: Pair<number> = [0, 0];
  for (const one of deals) {
    below[0] += one.score?.belowLine[0] ?? 0;
    below[1] += one.score?.belowLine[1] ?? 0;
  }
  return {
    ...newRubber("game"),
    aboveLine: bonus,
    belowLineTotal: below,
    complete,
    matchBonus: bonus,
  };
}

function show(options: {
  readonly history: readonly DealRecord[];
  readonly previous?: readonly DealRecord[];
  readonly previousPoints?: Pair<number> | null;
  readonly rubber: RubberState;
  readonly phase?: PlayerView["phase"];
}): void {
  render(
    createElement(Scorepad, {
      format: "mirror",
      history: options.history,
      opponentName: "Computer",
      previous: options.previous ?? [],
      previousPoints: options.previousPoints ?? null,
      rubber: options.rubber,
      view: { me: ME, opponent: THEM, phase: options.phase ?? "auction" } as PlayerView,
    }),
  );
}

function verdicts(): string[] {
  return [...document.querySelectorAll("li")].map(
    (row) => row.querySelector("[data-verdict]")?.textContent ?? "",
  );
}

function lines(): string[] {
  return [...document.querySelectorAll("[data-run]")].map(said);
}

const text = (): string => said(document.body);

describe("a mirror's scorepad", () => {
  /**
   * In the first half a board has one run and its second game is still to come, so it
   * has no verdict yet — `—`, the same open mark a Replay board carries.
   */
  it("shows a first-half board with its second game still to come", () => {
    const first = [deal(ME, 60)];
    show({ history: first, rubber: rubber(first) });

    expect(lines()).toEqual(["first us 2♥ = +60", "second to come"]);
    expect(verdicts()).toEqual(["—"]);
  });

  /**
   * Once both games have played a board, its verdict is the two nets summed — what you
   * made of that stock holding it once each way. 60 to you, then 110 to them: −50.
   */
  it("ends a board both games have played on the sum of its two runs", () => {
    const first = [deal(ME, 60), deal(THEM, 90)];
    const second = [deal(THEM, 110)];
    show({ history: second, previous: first, previousPoints: [60, 90], rubber: rubber(second) });

    expect(verdicts()).toEqual(["−50", "—"]);
    expect(lines()[1]).toBe("second them 2♥ = −110");
  });

  /**
   * The boards' verdicts sum short of the match by exactly the game bonuses, which land
   * on a half rather than on any deal — so each is ruled under the board that won its
   * half, and the halves' real totals sit under the match total.
   */
  it("rules a won game under the board that won it, and foots each game's real total", () => {
    const first = [deal(ME, 60), deal(ME, 40, { wonGameBy: ME })];
    const second = [deal(THEM, 30)];
    show({
      history: second,
      previous: first,
      previousPoints: [400, 0],
      rubber: rubber(second),
    });

    expect(text()).toContain("First game won · game +300");
    // Under board 2, the one that won it, and not under board 1.
    const rows = [...document.querySelectorAll("li")].map(said);
    expect(rows[1]).toContain("game +300");
    expect(rows[0]).not.toContain("game +300");

    expect(text()).toContain("Both games +370");
    expect(text()).toContain("First game +400 · Second game −30");
  });

  /**
   * Two kinds of board have one run once the match is over, and neither has a verdict:
   * a first-half board the second half never reached, and a fresh board dealt past the
   * first half's length.
   */
  it("says why a board was played only once when the match ends", () => {
    const first = [deal(ME, 60), deal(ME, 40)];
    const second = [deal(THEM, 110)];
    show({
      history: second,
      previous: first,
      previousPoints: [100, 0],
      rubber: rubber(second, [0, 0], true),
    });
    expect(lines()[3]).toBe("second not reached");
    expect(verdicts()[1]).toBe("");
  });

  it("names a fresh board past the first half's length", () => {
    const first = [deal(ME, 60)];
    const second = [deal(THEM, 30), deal(THEM, 30)];
    show({ history: second, previous: first, previousPoints: [60, 0], rubber: rubber(second) });
    expect(lines()[2]).toBe("first not dealt — a fresh board");
    expect(verdicts()[1]).toBe("");
  });

  /** The deal just finished is marked, and only once it has finished. */
  it("marks the deal just played once it is complete", () => {
    const first = [deal(ME, 60), deal(THEM, 90)];
    show({ history: first, phase: "complete", rubber: rubber(first) });
    const marked = [...document.querySelectorAll('[class*="bg-amber-300/10"]')].map(said);
    expect(marked).toEqual(["first them 2♥ = −90"]);
  });
});
