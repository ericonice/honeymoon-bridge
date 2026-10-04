// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type {
  BoardOutcome,
  Contract,
  DuplicateResult,
  DuplicateSummary,
  Level,
  Pair,
  PlayerId,
  PlayerView,
  Strain,
} from "@hb/engine";
import { scoreDeal } from "@hb/engine";
import { afterEach, describe, expect, it } from "vitest";
import { SessionPad } from "../src/ui/SessionPad.js";

afterEach(() => {
  cleanup();
});

const ME: PlayerId = 0;
const THEM: PlayerId = 1;

function contract(level: Level, strain: Strain, declarer: PlayerId): Contract {
  return { declarer, doubling: "none", level, strain };
}

/**
 * One run of a board. `points` is signed toward whoever drew first *on that run*,
 * which is the convention the pad has to undo to show a column from one seat.
 */
function run(over: Partial<DuplicateResult> & { readonly points: number }): DuplicateResult {
  const filled = {
    board: 0,
    contract: contract(4, "H", ME),
    replay: false,
    tricksWon: [10, 3] as Pair<number>,
    ...over,
  };
  return {
    ...filled,
    // Scored through the engine rather than hand-built, so the mark in the cell is the
    // one a real deal would carry — and a fixture cannot quietly disagree with scoring.
    score:
      over.score !== undefined || filled.contract === null
        ? (over.score ?? null)
        : {
            bonus: 0,
            deal: scoreDeal(
              { contract: filled.contract, hands: [[], []], tricksWon: filled.tricksWon },
              [false, false],
            ),
            points: [0, 0],
          },
  };
}

function board(over: Partial<BoardOutcome> = {}): BoardOutcome {
  return { board: 0, margin: null, played: [], starter: ME, ...over };
}

function summaryOf(boards: readonly BoardOutcome[], margin: Pair<number>): DuplicateSummary {
  return {
    boards,
    current: { board: 0, replay: false },
    closed: boards.filter((one) => one.margin !== null).length,
    complete: false,
    dealsPlayed: boards.reduce((total, one) => total + one.played.length, 0),
    lastCompleted: null,
    margin,
    // Not exercised by anything in this file, which is about the pad's layout
    // rather than what a real score would be — reusing `margin` is a
    // type-safe placeholder, not a claim that the two agree in general.
    points: margin,
    schedule: "halves",
    score: null,
    scoring: "points",
    vulnerable: [false, false],
    winner: null,
  };
}

const VIEW = { me: ME, opponent: THEM } as unknown as PlayerView;

function show(summary: DuplicateSummary): void {
  render(createElement(SessionPad, { summary, view: VIEW }));
}

/** The rendered text with runs of whitespace collapsed — the rows are flex items. */
function text(): string {
  return (document.body.textContent ?? "").replace(/\s+/g, " ");
}

/**
 * What an element says, part by part, leaving out anything `aria-hidden`.
 *
 * A row reserves room for a chip it has not got by drawing it invisibly — see `Tags` —
 * so `textContent` would read `VUL` on every line. The hidden copy is exactly what a
 * screen reader skips, and so does this.
 */
function said(element: Element): string {
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node instanceof Element && node.getAttribute("aria-hidden") !== null) {
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node instanceof Element && node.children.length === 0) {
      parts.push(node.textContent ?? "");
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(element);
  return (
    parts
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .join(" ")
      // A contract's level and strain are separate elements, the strain coloured on its
      // own; they read as one token.
      .replace(/(\d) ([♠♥♦♣]|NT)/g, "$1$2")
  );
}

/** Every run line on the pad, in order, as it reads. */
function runLines(): string[] {
  return [...document.querySelectorAll("[data-run]")].map(said);
}

/** Each board's verdict at its right edge, in board order. */
function verdicts(): string[] {
  return [...document.querySelectorAll("li")].map(
    (row) => row.querySelector("[data-verdict]")?.textContent ?? "",
  );
}

describe("a session's scorepad", () => {
  /**
   * Every board is on the pad from the first deal with both its lines, so the session's
   * whole shape is there from the start and nothing grows as it fills in.
   */
  it("shows every board in full before anything has been played, each run still to come", () => {
    show(summaryOf([board(), board({ board: 1 })], [0, 0]));
    expect(screen.getAllByRole("listitem").map((row) => said(row))).toEqual([
      "Board 1 first to come replay to come —",
      "Board 2 first to come replay to come —",
    ]);
  });

  it("names which order the session was dealt in", () => {
    show({ ...summaryOf([board()], [0, 0]), schedule: "sequence" });
    expect(text()).toContain("In order");
  });

  /**
   * The first thing a player wants after finishing a deal is what just happened, so a
   * run shows the moment it is played — and the board says its replay is still to
   * come, with no verdict yet, since half a board is a score with nothing to compare it
   * to.
   */
  it("shows a run as soon as it is played, with the board's verdict still open", () => {
    show(summaryOf([board({ played: [run({ points: 420 })] })], [0, 0]));

    expect(runLines()).toEqual(["first us 4♥ = +420", "replay to come"]);
    expect(verdicts()).toEqual(["—"]);
  });

  /**
   * Both runs stacked, first play above replay, and **the board's worth at the right
   * edge** — the sum of the two, stated rather than left to be added up. `netTo` is
   * what makes every figure this seat's.
   */
  it("ends a settled board on its margin, the sum of its two runs", () => {
    show(
      summaryOf(
        [
          board({
            // You drew first and made 4♥ for 420. They drew first on the replay and
            // made only 3♥ for 170, so that run is −170 to you.
            margin: 250,
            played: [
              run({ points: 420 }),
              // Nine tricks to them, which is 3♥ made exactly.
              run({
                contract: contract(3, "H", THEM),
                points: 170,
                replay: true,
                tricksWon: [4, 9],
              }),
            ],
          }),
        ],
        [250, -250],
      ),
    );

    expect(runLines()).toEqual(["first us 4♥ = +420", "replay them 3♥ = −170"]);
    expect(verdicts()).toEqual(["+250"]);
  });

  /**
   * Vulnerability is prescribed board by board in Replay and explains more of a figure
   * than anything else, and the two-column pad had no room for it. The second board of
   * the cycle makes whoever draws first vulnerable — here that is this seat, declaring.
   */
  it("marks a run played vulnerable", () => {
    show(
      summaryOf(
        [board(), board({ board: 1, played: [run({ board: 1, points: 620 })] })],
        [0, 0],
      ),
    );
    expect(runLines()).toEqual(["first to come", "replay to come", "first us 4♥ = vul +620", "replay to come"]);
  });

  /**
   * Under IMPs the verdict is the board's IMPs — the run lines stay in points, which is
   * what was actually bid and made — and an open board has nothing to convert yet.
   */
  it("ends a settled board on its IMPs when the session is scored in IMPs", () => {
    show({
      ...summaryOf(
        [
          board({
            margin: 250,
            played: [
              run({ points: 420 }),
              run({ contract: contract(3, "H", THEM), points: 170, replay: true, tricksWon: [4, 9] }),
            ],
          }),
          board({ board: 1, played: [run({ board: 1, points: 90 })] }),
        ],
        [340, -340],
      ),
      scoring: "imps",
    });

    expect(text()).toContain("Session (IMPs)");
    // impsFor(250) = 6 — see packages/engine/test/duplicate.test.ts's own table.
    expect(verdicts()).toEqual(["+6", "—"]);
    // The subtotals are runs added up, so they are points, and say so.
    expect(text()).toContain("(points)");
  });

  /** Points says nothing about IMPs at all — the default needs no label. */
  it("says nothing about IMPs when the session is scored in points", () => {
    show(summaryOf([board({ played: [run({ points: 420 })] })], [420, -420]));
    expect(text()).not.toContain("IMPs");
    expect(text()).not.toContain("(points)");
  });

  /** A flat board is a real result — both runs came to the same thing. */
  it("ends a flat board on a zero rather than a blank", () => {
    show(
      summaryOf(
        [board({ margin: 0, played: [run({ points: 140 }), run({ points: 140, replay: true })] })],
        [0, 0],
      ),
    );

    expect(runLines()).toEqual(["first us 4♥ = +140", "replay us 4♥ = −140"]);
    expect(verdicts()).toEqual(["0"]);
  });

  it("names a passed-out run rather than leaving its line blank", () => {
    show(summaryOf([board({ played: [run({ contract: null, points: 0 })] })], [0, 0]));
    // Said in words, because an empty line has one meaning here and this is not it.
    expect(runLines()).toEqual(["first passed out 0", "replay to come"]);
  });

  /**
   * Under the total, what it came to the first time you met these boards against when
   * they came back — the gap is the memory advantage a replay hands you, which §1.8
   * builds the format around.
   *
   * The fixture separates grouping by pass from grouping by side of the stock: board 1
   * is started by THEM, so its first play is *their* run. Summing to the margin is true
   * of both groupings and cannot tell them apart; these two figures can.
   */
  it("divides the session total between first plays and replays", () => {
    show(
      summaryOf(
        [
          board({
            margin: 250,
            played: [
              run({ points: 420 }),
              run({ contract: contract(3, "H", THEM), points: 170, replay: true }),
            ],
          }),
          board({
            board: 1,
            margin: -60,
            starter: THEM,
            played: [
              run({ board: 1, contract: contract(2, "S", THEM), points: 110 }),
              run({ board: 1, contract: contract(2, "S", ME), points: 50, replay: true }),
            ],
          }),
        ],
        [190, -190],
      ),
    );

    // First play: +420 on board 1, −110 on board 2 (their run there, so negated to you).
    // Replay: −170 and +50. The stream split would read +470 / −280.
    expect(text()).toContain("First plays +310 · Replays −120");
    expect(screen.getByText("Session")).toBeTruthy();
    expect(text()).toContain("+190");
  });

  /**
   * `lastCompleted` marks a run, not a board — a settled board's *other* line must
   * stay unmarked, and so must every other board's.
   */
  it("highlights the run that most recently completed, and nothing else", () => {
    show({
      ...summaryOf(
        [
          board({
            played: [
              run({ points: 420 }),
              run({ contract: contract(3, "H", THEM), points: 170, replay: true }),
            ],
          }),
          board({
            board: 1,
            played: [run({ board: 1, contract: contract(4, "S", ME), points: 90 })],
          }),
        ],
        [0, 0],
      ),
      lastCompleted: { board: 1, replay: false },
    });

    const marked = [...document.querySelectorAll('[class*="bg-amber-300/10"]')].map(said);
    expect(marked).toEqual(["first us 4♠ = vul +90"]);
  });

  it("marks nothing when nothing has completed yet", () => {
    show(summaryOf([board({ played: [run({ points: 420 })] })], [0, 0]));
    expect(document.querySelectorAll('[class*="bg-amber-300/10"]')).toHaveLength(0);
  });

  /** A pad drawn where nothing can be opened offers neither a row to tap nor the hint. */
  it("offers no way into a board where nothing can open one", () => {
    show(
      summaryOf(
        [board({ margin: 0, played: [run({ points: 140 }), run({ points: 140, replay: true })] })],
        [0, 0],
      ),
    );
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(text()).not.toContain("Tap a settled board");
  });
});
