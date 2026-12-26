import { describe, expect, it } from "vitest";
import {
  emptyFixtures,
  type FetchLike,
  fixtureKey,
  httpProvider,
  parseFixtures,
  RedteamError,
  recordingProvider,
  replayProvider,
  serializeFixtures,
} from "../src/index.js";

const codeOf = async (fn: () => unknown): Promise<string> => {
  try {
    await fn();
  } catch (e) {
    return e instanceof RedteamError ? e.code : "other";
  }
  return "none";
};

const reply =
  (ok: boolean, status: number, json: () => Promise<unknown>): FetchLike =>
  async () => ({
    ok,
    status,
    json,
  });

describe("fixtures", () => {
  it("derives stable keys", () => {
    expect(fixtureKey("s", "p")).toMatch(/^[0-9a-f]{64}$/);
    expect(fixtureKey("s", "p")).toBe(fixtureKey("s", "p"));
    expect(fixtureKey("s", "p")).not.toBe(fixtureKey("sp", ""));
  });

  it("round-trips deterministically", () => {
    const f = emptyFixtures();
    f.entries[fixtureKey("b", "b")] = "2";
    f.entries[fixtureKey("a", "a")] = "1";
    const text = serializeFixtures(f);
    expect(parseFixtures(text).entries).toEqual(f.entries);
    expect(serializeFixtures(parseFixtures(text))).toBe(text);
    const keys = Object.keys(JSON.parse(text).entries as object);
    expect(keys).toEqual([...keys].sort());
  });

  it("rejects invalid fixture files", async () => {
    const k = fixtureKey("a", "b");
    for (const doc of [
      "nope",
      "null",
      "[]",
      '{"version":2,"entries":{}}',
      '{"version":1,"entries":[]}',
      '{"version":1}',
      '{"version":1,"entries":{"short":"x"}}',
      `{"version":1,"entries":{"${k}":5}}`,
    ]) {
      expect(await codeOf(() => parseFixtures(doc)), doc).toBe("INVALID_FIXTURES");
    }
    expect(await codeOf(() => parseFixtures("x".repeat(5_000_001)))).toBe("LIMIT_EXCEEDED");
    const many = Object.fromEntries(Array.from({ length: 10_001 }, (_, i) => [String(i), "x"]));
    expect(await codeOf(() => parseFixtures(JSON.stringify({ version: 1, entries: many })))).toBe(
      "LIMIT_EXCEEDED",
    );
  });
});

describe("providers", () => {
  it("replays recorded answers and fails on a missing fixture", async () => {
    const f = emptyFixtures();
    f.entries[fixtureKey("s", "p")] = "answer";
    const p = replayProvider(f);
    expect(await p.complete("s", "p")).toBe("answer");
    expect(await codeOf(() => p.complete("s", "other"))).toBe("MISSING_FIXTURE");
  });

  it("records answers from an inner provider", async () => {
    const f = emptyFixtures();
    const p = recordingProvider({ complete: async (s, q) => `${s}|${q}` }, f);
    expect(await p.complete("s", "p")).toBe("s|p");
    expect(f.entries[fixtureKey("s", "p")]).toBe("s|p");
  });

  it("caps recorded entries", async () => {
    const f = emptyFixtures();
    for (let i = 0; i < 10_000; i++) f.entries[i.toString(16).padStart(64, "0")] = "x";
    const p = recordingProvider({ complete: async () => "y" }, f);
    expect(await codeOf(() => p.complete("s", "new"))).toBe("LIMIT_EXCEEDED");
    f.entries[fixtureKey("s", "old")] = "z";
  });

  it("calls an HTTP endpoint", async () => {
    let seen = "";
    const fetchOk: FetchLike = async (url, init) => {
      seen = `${url} ${init.method} ${init.body}`;
      return { ok: true, status: 200, json: async () => ({ response: "hi" }) };
    };
    expect(await httpProvider("https://llm.invalid/v1", fetchOk).complete("s", "p")).toBe("hi");
    expect(seen).toBe('https://llm.invalid/v1 POST {"system":"s","prompt":"p"}');
  });

  it("maps endpoint failures to PROVIDER_ERROR", async () => {
    const u = "http://llm.invalid/";
    const cases: FetchLike[] = [
      reply(false, 500, async () => ({})),
      reply(true, 200, async () => {
        throw new Error("bad json");
      }),
      reply(true, 200, async () => ({ response: 5 })),
      reply(true, 200, async () => null),
      reply(true, 200, async () => ({ response: "x".repeat(100_001) })),
      async () => {
        throw new Error("network");
      },
    ];
    for (const f of cases) {
      expect(await codeOf(() => httpProvider(u, f).complete("s", "p"))).toBe("PROVIDER_ERROR");
    }
  });

  it("rejects bad endpoints", async () => {
    const f = reply(true, 200, async () => ({}));
    expect(await codeOf(() => httpProvider("not a url", f))).toBe("USAGE");
    expect(await codeOf(() => httpProvider("ftp://x.invalid/", f))).toBe("USAGE");
  });
});
