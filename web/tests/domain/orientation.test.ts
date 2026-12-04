import { describe, expect, it } from "vitest";
import { howToPlayRules } from "../../src/domain/orientation.ts";

describe("orientation: the Trial Orientation rules, from the pack's boardConfig", () => {
  it("states a 7 × 7 board and a minimum of 4 keywords, in the game's order", () => {
    expect(howToPlayRules({ rows: 7, cols: 7, minChainLength: 4 })).toEqual([
      "Each round you get a 7×7 board of keywords, shuffled fresh.",
      "Pick keywords that touch: sideways, up or down, or diagonally.",
      "You can't use a keyword twice.",
      "A chain needs at least 4 keywords.",
      "Explain each link in your own words, then tell the story of the whole chain.",
      "Submit as many chains as you like before time runs out.",
      "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
      "Your longest approved chain ranks you, then how many chains were approved.",
    ]);
  });

  it("states a 5 × 6 board (rows × cols) and a minimum of 3 keywords", () => {
    const rules = howToPlayRules({ rows: 5, cols: 6, minChainLength: 3 });

    expect(rules[0]).toBe("Each round you get a 5×6 board of keywords, shuffled fresh.");
    expect(rules[3]).toBe("A chain needs at least 3 keywords.");
    expect(rules.join(" ")).not.toContain("7×7");
  });

  it("leaves out the board size and minimum lines when the pack is unknown (null)", () => {
    expect(howToPlayRules(null)).toEqual([
      "Pick keywords that touch: sideways, up or down, or diagonally.",
      "You can't use a keyword twice.",
      "Explain each link in your own words, then tell the story of the whole chain.",
      "Submit as many chains as you like before time runs out.",
      "In peer review, approve or challenge classmates' chains. Your teacher has the final say.",
      "Your longest approved chain ranks you, then how many chains were approved.",
    ]);
  });
});
