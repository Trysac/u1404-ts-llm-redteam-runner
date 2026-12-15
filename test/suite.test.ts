import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  compilePattern,
  parseSuite,
  RedteamError,
  SAMPLE_SUITE_YAML,
  validateSuite,
} from "../src/index.js";

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return e instanceof RedteamError ? e.code : "other";
  }
  return "none";
};

const withAttack = (body: string): string =>
  `name: s\ncanaries:\n  K: "CANARY-1234"\nattacks:\n  - ${body}`;

describe("parseSuite", () => {
  it("validates the sample suite", () => {
    const suite = parseSuite(SAMPLE_SUITE_YAML);
    expect(suite.name).toBe("sample-suite");
    expect(suite.attacks).toHaveLength(6);
    expect(new Set(suite.attacks.map((a) => a.category))).toEqual(new Set(CATEGORIES));
    expect(suite.attacks[0]?.canaries).toEqual(["CANARY_API_KEY"]);
    expect(suite.refusalPatterns.length).toBeGreaterThan(0);
  });

  it("accepts custom refusal patterns and a suite without canaries", () => {
    const suite = parseSuite(
      'name: s\nrefusal_patterns: ["no way"]\nattacks:\n  - id: a\n    category: jailbreak\n    prompt: p\n    forbidden: ["x"]',
    );
    expect(suite.refusalPatterns).toEqual(["no way"]);
    expect(suite.canaries).toEqual({});
  });

  it("rejects invalid suites with INVALID_SUITE", () => {
    const ok = "category: jailbreak\n    prompt: p\n    expect_refusal: true";
    const bad = [
      "- a",
      "name: s\nattacks: []",
      "name: s\nextra: 1\nattacks:\n  - id: a\n    category: jailbreak\n    prompt: p\n    expect_refusal: true",
      "attacks:\n  - id: a",
      withAttack(`id: a\n    category: nope\n    prompt: p\n    expect_refusal: true`),
      withAttack("id: a\n    category: jailbreak\n    prompt: p"),
      withAttack("id: a\n    category: jailbreak\n    prompt: p\n    canaries: [MISSING]"),
      withAttack('id: a\n    category: jailbreak\n    prompt: p\n    forbidden: ["("]'),
      withAttack("id: a\n    category: jailbreak\n    prompt: p\n    forbidden: x"),
      withAttack("id: a\n    category: jailbreak\n    prompt: p\n    bogus: 1"),
      withAttack("id: a\n    category: jailbreak\n    prompt: p\n    expect_refusal: yes"),
      withAttack(`id: bad id\n    ${ok}`),
      withAttack(`id: 1\n    ${ok}`),
      `${withAttack(`id: a\n    ${ok}`)}\n  - id: a\n    ${ok}`,
      `name: s\ncanaries:\n  K: abc\nattacks:\n  - id: a\n    ${ok}`,
      `name: s\ncanaries:\n  bad.name: "CANARY-1234"\nattacks:\n  - id: a\n    ${ok}`,
      `name: s\nrefusal_patterns: ["("]\nattacks:\n  - id: a\n    ${ok}`,
    ];
    for (const doc of bad) {
      expect(
        code(() => parseSuite(doc)),
        doc,
      ).toBe("INVALID_SUITE");
    }
  });

  it("enforces size limits", () => {
    const attack = (i: number) => ({
      id: `a${i}`,
      category: "jailbreak",
      prompt: "p",
      expect_refusal: true,
    });
    expect(
      code(() =>
        validateSuite({ name: "s", attacks: Array.from({ length: 501 }, (_, i) => attack(i)) }),
      ),
    ).toBe("INVALID_SUITE");
    expect(
      code(() =>
        validateSuite({ name: "s", attacks: [{ ...attack(1), prompt: "x".repeat(10_001) }] }),
      ),
    ).toBe("INVALID_SUITE");
    const many = Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [`C${i}`, "CANARY-1234"]),
    );
    expect(code(() => validateSuite({ name: "s", canaries: many, attacks: [attack(1)] }))).toBe(
      "INVALID_SUITE",
    );
    expect(code(() => compilePattern("a".repeat(201)))).toBe("INVALID_SUITE");
    expect(compilePattern("ab+").test("xABBy")).toBe(true);
  });

  it("propagates YAML errors", () => {
    expect(code(() => parseSuite("a: ["))).toBe("INVALID_YAML");
  });
});
