import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nodeIo } from "../src/index.js";

describe("nodeIo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads and writes files", () => {
    const dir = mkdtempSync(join(tmpdir(), "redteam-"));
    try {
      const io = nodeIo();
      const file = join(dir, "a.txt");
      io.writeText(file, "hello");
      expect(io.readText(file)).toBe("hello");
      expect(() => io.readText(join(dir, "missing.txt"))).toThrow();
      expect(typeof io.fetch).toBe("function");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("writes to stdout and stderr", () => {
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const io = nodeIo();
    io.out("o");
    io.err("e");
    expect(out).toHaveBeenCalledWith("o");
    expect(err).toHaveBeenCalledWith("e");
  });
});
