import { readFileSync, writeFileSync } from "node:fs";
import type { CliIo } from "./cli.js";
import type { FetchLike } from "./provider.js";

/** Real I/O for the CLI: local files, stdout/stderr and the global `fetch`. */
export function nodeIo(): CliIo {
  return {
    readText: (path) => readFileSync(path, "utf8"),
    writeText: (path, content) => writeFileSync(path, content, "utf8"),
    out: (text) => {
      process.stdout.write(text);
    },
    err: (text) => {
      process.stderr.write(text);
    },
    fetch: globalThis.fetch as unknown as FetchLike,
  };
}
