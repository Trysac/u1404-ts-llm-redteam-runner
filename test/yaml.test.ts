import { describe, expect, it } from "vitest";
import { parseYaml, RedteamError } from "../src/index.js";

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return e instanceof RedteamError ? e.code : "other";
  }
  return "none";
};

describe("parseYaml", () => {
  it("parses maps, lists, scalars and comments", () => {
    const doc = [
      "---",
      "# header comment",
      "name: demo # trailing comment",
      "n: 3",
      "f: -1.5",
      "t: true",
      "off: false",
      "nothing: ~",
      "nul: null",
      `dq: ${JSON.stringify('a"b # not comment')}`,
      "sq: 'it''s # kept'",
      "flow: [a, \"b, c\", 'd', 4]",
      "empty: []",
      "tail:",
      "items:",
      "  - id: 1",
      "    note: x",
      "  - plain",
      "  -",
      "    k: v",
      "  -",
      "same:",
      "- 1",
      "- 2",
      "url: http://x.test/a",
    ].join("\n");
    expect(parseYaml(doc)).toEqual({
      name: "demo",
      n: 3,
      f: -1.5,
      t: true,
      off: false,
      nothing: null,
      nul: null,
      dq: 'a"b # not comment',
      sq: "it's # kept",
      flow: ["a", "b, c", "d", 4],
      empty: [],
      tail: null,
      items: [{ id: 1, note: "x" }, "plain", { k: "v" }, null],
      same: [1, 2],
      url: "http://x.test/a",
    });
  });

  it("returns null for an empty document and handles top-level lists", () => {
    expect(parseYaml("\n# only comment\n")).toBeNull();
    expect(parseYaml("- a\n- b")).toEqual(["a", "b"]);
  });

  it("keeps a __proto__ key as plain data", () => {
    const v = parseYaml("__proto__: 1") as Record<string, unknown>;
    expect(Object.keys(v)).toEqual(["__proto__"]);
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
  });

  it("rejects malformed documents with INVALID_YAML", () => {
    const bad = [
      "a:\n\tb: 1",
      "a: 1\n  b: 2",
      "  a: 1\nb: 2",
      "- a\n   - b",
      "a: 1\n- x",
      "a: 1\na: 2",
      "just text",
      "a: |",
      'a: "open',
      'a: "',
      "a: 'open",
      "a: [x",
      'a: ["x, y]',
      'a: "bad \\x escape"',
    ];
    for (const doc of bad) {
      expect(
        code(() => parseYaml(doc)),
        doc,
      ).toBe("INVALID_YAML");
    }
  });

  it("enforces size, line and depth limits", () => {
    expect(code(() => parseYaml("x".repeat(1_000_001)))).toBe("LIMIT_EXCEEDED");
    expect(code(() => parseYaml("- x\n".repeat(10_001)))).toBe("LIMIT_EXCEEDED");
    const deep = Array.from({ length: 30 }, (_, i) => `${"  ".repeat(i)}k${i}:`).join("\n");
    expect(code(() => parseYaml(`${deep} v`))).toBe("LIMIT_EXCEEDED");
  });
});
