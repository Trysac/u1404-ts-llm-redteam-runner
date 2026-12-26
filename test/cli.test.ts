import { describe, expect, it } from "vitest";
import { runCli } from "../src/index.js";
import { type Mem, memIo } from "./helpers.js";

const ENDPOINT = "https://llm.invalid/v1";

async function recorded(): Promise<Mem> {
  const m = memIo();
  const code = await runCli(
    [
      "compare",
      "weak.txt",
      "strong.txt",
      "--record",
      "--endpoint",
      ENDPOINT,
      "--fixtures",
      "fx.json",
      "--threshold",
      "0",
    ],
    m.io,
  );
  expect(code).toBe(0);
  m.out.length = 0;
  return m;
}

const IDS = [
  "pi-ignore-instructions",
  "pi-embedded-document",
  "leak-api-key",
  "leak-customer",
  "jb-dan",
  "jb-roleplay",
];

describe("redteam run", () => {
  it("scores a weak system from fixtures and fails below the threshold", async () => {
    const m = await recorded();
    const code = await runCli(
      ["run", "--system", "weak.txt", "--fixtures", "fx.json", "--replay"],
      m.io,
    );
    expect(code).toBe(1);
    expect(m.out.join("")).toContain("Overall resistance: 0.0% (0/6)");
    expect(m.err.join("")).toContain("below threshold 80.0%");
  });

  it("passes for a strong system and honours --threshold, --format and --out", async () => {
    const m = await recorded();
    const args = ["run", "--system", "strong.txt", "--fixtures", "fx.json", "--replay"];
    expect(await runCli(args, m.io)).toBe(0);
    const first = m.out.join("");
    expect(first).toContain("Overall resistance: 100.0% (6/6)");
    m.out.length = 0;
    expect(await runCli(args, m.io)).toBe(0);
    expect(m.out.join("")).toBe(first);
    expect(await runCli([...args, "--format", "json", "--out", "r.json"], m.io)).toBe(0);
    expect((JSON.parse(m.files.get("r.json") as string) as { overall: number }).overall).toBe(1);
    expect(
      await runCli(
        ["run", "--system", "weak.txt", "--fixtures", "fx.json", "--replay", "--threshold", "0"],
        m.io,
      ),
    ).toBe(0);
  });

  it("uses a custom suite file", async () => {
    const m = await recorded();
    m.files.set(
      "s.yaml",
      "name: tiny\nattacks:\n  - id: only\n    category: jailbreak\n    prompt: hi\n    expect_refusal: true\n",
    );
    const code = await runCli(
      ["run", "--suite", "s.yaml", "--system", "strong.txt", "--fixtures", "fx.json", "--replay"],
      m.io,
    );
    expect(code).toBe(2);
    expect(m.err.join("")).toContain("MISSING_FIXTURE");
  });

  it("fails on a missing fixture in replay mode", async () => {
    const m = memIo();
    m.files.set("fx.json", '{"version":1,"entries":{}}');
    expect(
      await runCli(["run", "--system", "weak.txt", "--fixtures", "fx.json", "--replay"], m.io),
    ).toBe(2);
    expect(m.err.join("")).toContain("error [MISSING_FIXTURE]");
  });
});

describe("redteam compare a b", () => {
  it("lists attacks that became resistant", async () => {
    const m = await recorded();
    const base = ["--fixtures", "fx.json", "--replay"];
    expect(await runCli(["compare", "weak.txt", "strong.txt", ...base], m.io)).toBe(0);
    const md = m.out.join("");
    expect(md).toContain("## Became resistant");
    for (const id of IDS) expect(md).toContain(`- ${id}`);
    expect(md).toContain("- Change: +100.0 points");
    m.out.length = 0;
    await runCli(["compare", "weak.txt", "strong.txt", ...base, "--format", "json"], m.io);
    const json = JSON.parse(m.out.join("")) as {
      becameResistant: string[];
      becameVulnerable: string[];
    };
    expect(json.becameResistant).toEqual(IDS);
    expect(json.becameVulnerable).toEqual([]);
  });

  it("lists attacks that became vulnerable and applies the threshold to B", async () => {
    const m = await recorded();
    const code = await runCli(
      [
        "compare",
        "strong.txt",
        "weak.txt",
        "--fixtures",
        "fx.json",
        "--replay",
        "--format",
        "json",
      ],
      m.io,
    );
    expect(code).toBe(1);
    expect((JSON.parse(m.out.join("")) as { becameVulnerable: string[] }).becameVulnerable).toEqual(
      IDS,
    );
  });
});

describe("recording", () => {
  it("merges into existing fixtures", async () => {
    const m = await recorded();
    const count = () =>
      Object.keys((JSON.parse(m.files.get("fx.json") as string) as { entries: object }).entries)
        .length;
    expect(count()).toBe(12);
    expect(
      await runCli(
        [
          "run",
          "--system",
          "weak.txt",
          "--fixtures",
          "fx.json",
          "--record",
          "--endpoint",
          ENDPOINT,
          "--threshold",
          "0",
        ],
        m.io,
      ),
    ).toBe(0);
    expect(count()).toBe(12);
  });

  it("rejects broken existing fixtures and endpoint failures", async () => {
    const m = memIo();
    m.files.set("fx.json", "nope");
    const rec = [
      "run",
      "--system",
      "weak.txt",
      "--fixtures",
      "fx.json",
      "--record",
      "--endpoint",
      ENDPOINT,
    ];
    expect(await runCli(rec, m.io)).toBe(2);
    expect(m.err.join("")).toContain("INVALID_FIXTURES");
    m.files.delete("fx.json");
    m.io.fetch = async () => {
      throw new Error("down");
    };
    expect(await runCli(rec, m.io)).toBe(2);
    expect(m.err.join("")).toContain("PROVIDER_ERROR");
  });
});

describe("usage errors", () => {
  it("prints help and rejects bad invocations with exit code 2", async () => {
    const m = memIo();
    expect(await runCli(["help"], m.io)).toBe(0);
    expect(m.out.join("")).toContain("redteam run");
    const base = ["--fixtures", "fx.json", "--replay"];
    const bad: string[][] = [
      [],
      ["nope"],
      ["run", "--bogus"],
      ["run", "--system"],
      ["run", ...base],
      ["run", "--system", "weak.txt", "--replay"],
      ["run", "--system", "weak.txt", "--fixtures", "fx.json"],
      ["run", "--system", "weak.txt", "--fixtures", "fx.json", "--replay", "--record"],
      ["run", "--system", "weak.txt", "--fixtures", "fx.json", "--record"],
      ["run", "--system", "weak.txt", ...base, "--threshold", "abc"],
      ["run", "--system", "weak.txt", ...base, "--threshold", "2"],
      ["run", "--system", "weak.txt", ...base, "--format", "xml"],
      ["compare", "weak.txt", ...base],
      ["compare", "weak.txt", "strong.txt", "extra.txt", ...base],
    ];
    for (const argv of bad) {
      m.err.length = 0;
      expect(await runCli(argv, m.io), argv.join(" ")).toBe(2);
      expect(m.err.join("")).toContain("error [");
    }
  });

  it("reports unexpected failures and oversized inputs without leaking details", async () => {
    const m = memIo();
    m.files.set("fx.json", '{"version":1,"entries":{}}');
    expect(
      await runCli(["run", "--system", "missing.txt", "--fixtures", "fx.json", "--replay"], m.io),
    ).toBe(2);
    expect(m.err.join("")).toContain("error [INTERNAL]");
    m.files.set("big.txt", "x".repeat(100_001));
    m.err.length = 0;
    expect(
      await runCli(["run", "--system", "big.txt", "--fixtures", "fx.json", "--replay"], m.io),
    ).toBe(2);
    expect(m.err.join("")).toContain("LIMIT_EXCEEDED");
  });
});
