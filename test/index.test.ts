import { describe, expect, it } from "vitest";
import * as api from "../src/index.js";

describe("public API", () => {
  it("exports the documented functions", () => {
    for (const name of [
      "parseYaml",
      "parseSuite",
      "validateSuite",
      "scoreAttack",
      "runSuite",
      "runCli",
      "replayProvider",
      "recordingProvider",
      "httpProvider",
      "compareReports",
      "renderMarkdown",
      "renderJson",
    ] as const) {
      expect(typeof (api as Record<string, unknown>)[name]).toBe("function");
    }
    expect(api.RedteamError.prototype).toBeInstanceOf(Error);
    expect(new api.RedteamError("USAGE", "x".repeat(500)).message.length).toBeLessThanOrEqual(200);
  });
});
