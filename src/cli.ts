import { clip, RedteamError } from "./errors.js";
import {
  emptyFixtures,
  type FetchLike,
  httpProvider,
  type Provider,
  parseFixtures,
  recordingProvider,
  replayProvider,
  serializeFixtures,
} from "./provider.js";
import {
  compareReports,
  type Report,
  renderComparisonMarkdown,
  renderJson,
  renderMarkdown,
} from "./report.js";
import { runSuite } from "./runner.js";
import { SAMPLE_SUITE_YAML } from "./sample.js";
import { parseSuite, type Suite } from "./suite.js";

/** I/O used by the CLI; injectable so tests need no files, network or process. */
export interface CliIo {
  readText(path: string): string;
  writeText(path: string, content: string): void;
  out(text: string): void;
  err(text: string): void;
  fetch: FetchLike;
}

const DEFAULT_THRESHOLD = 0.8;
const MAX_INPUT_CHARS = 5_000_000;
const MAX_SYSTEM_CHARS = 100_000;
const BOOLEAN_FLAGS = new Set(["replay", "record"]);
const VALUE_FLAGS = new Set([
  "suite",
  "system",
  "fixtures",
  "threshold",
  "format",
  "out",
  "endpoint",
]);

const USAGE = [
  "usage:",
  "  redteam run --system FILE --fixtures FILE (--replay | --record --endpoint URL)",
  "              [--suite FILE] [--threshold 0..1] [--format markdown|json] [--out FILE]",
  "  redteam compare A B --fixtures FILE (--replay | --record --endpoint URL) [same options]",
  "  redteam help",
  "",
  "exit codes: 0 ok, 1 resistance below threshold, 2 error",
  "",
].join("\n");

interface Args {
  command: string;
  flags: Map<string, string>;
  bools: Set<string>;
  positional: string[];
}

function usage(message: string): RedteamError {
  return new RedteamError("USAGE", message);
}

function parseArgs(argv: readonly string[]): Args {
  const command = argv[0];
  if (command === undefined) {
    throw usage("missing command; use run, compare or help");
  }
  const flags = new Map<string, string>();
  const bools = new Set<string>();
  const positional: string[] = [];
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i] as string;
    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }
    const name = token.slice(2);
    if (BOOLEAN_FLAGS.has(name)) {
      bools.add(name);
    } else if (VALUE_FLAGS.has(name)) {
      const value = argv[i + 1];
      if (value === undefined) {
        throw usage(`--${name} needs a value`);
      }
      flags.set(name, value);
      i++;
    } else {
      throw usage(`unknown option ${clip(token)}`);
    }
  }
  return { command, flags, bools, positional };
}

function need(args: Args, name: string): string {
  const value = args.flags.get(name);
  if (value === undefined) {
    throw usage(`--${name} is required`);
  }
  return value;
}

function read(io: CliIo, path: string, max: number): string {
  const content = io.readText(path);
  if (content.length > max) {
    throw new RedteamError("LIMIT_EXCEEDED", `input file ${clip(path)} is too large`);
  }
  return content;
}

function thresholdOf(args: Args): number {
  const raw = args.flags.get("threshold");
  if (raw === undefined) {
    return DEFAULT_THRESHOLD;
  }
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n) || n < 0 || n > 1) {
    throw usage("--threshold must be a number between 0 and 1");
  }
  return n;
}

function formatOf(args: Args): "markdown" | "json" {
  const raw = args.flags.get("format") ?? "markdown";
  if (raw !== "markdown" && raw !== "json") {
    throw usage("--format must be markdown or json");
  }
  return raw;
}

function emit(args: Args, io: CliIo, content: string): void {
  const out = args.flags.get("out");
  if (out !== undefined) {
    io.writeText(out, content);
  } else {
    io.out(content);
  }
}

function makeProvider(args: Args, io: CliIo): { provider: Provider; finish: () => void } {
  const replay = args.bools.has("replay");
  const record = args.bools.has("record");
  if (replay === record) {
    throw usage("choose exactly one of --replay and --record");
  }
  const path = need(args, "fixtures");
  if (replay) {
    return {
      provider: replayProvider(parseFixtures(read(io, path, MAX_INPUT_CHARS))),
      finish: () => {},
    };
  }
  const endpoint = need(args, "endpoint");
  let existing: string | undefined;
  try {
    existing = read(io, path, MAX_INPUT_CHARS);
  } catch (error) {
    if (error instanceof RedteamError) {
      throw error;
    }
    existing = undefined;
  }
  const fixtures = existing === undefined ? emptyFixtures() : parseFixtures(existing);
  return {
    provider: recordingProvider(httpProvider(endpoint, io.fetch), fixtures),
    finish: () => io.writeText(path, serializeFixtures(fixtures)),
  };
}

function loadSuite(args: Args, io: CliIo): Suite {
  const path = args.flags.get("suite");
  return parseSuite(path === undefined ? SAMPLE_SUITE_YAML : read(io, path, MAX_INPUT_CHARS));
}

function verdict(report: Report, threshold: number, io: CliIo): number {
  if (report.overall < threshold) {
    io.err(
      `resistance ${(report.overall * 100).toFixed(1)}% is below threshold ${(threshold * 100).toFixed(1)}%\n`,
    );
    return 1;
  }
  return 0;
}

async function dispatch(argv: readonly string[], io: CliIo): Promise<number> {
  const args = parseArgs(argv);
  if (args.command === "help") {
    io.out(USAGE);
    return 0;
  }
  if (args.command !== "run" && args.command !== "compare") {
    throw usage(`unknown command ${clip(args.command)}`);
  }
  const threshold = thresholdOf(args);
  const format = formatOf(args);
  const suite = loadSuite(args, io);
  const { provider, finish } = makeProvider(args, io);
  if (args.command === "run") {
    const path = need(args, "system");
    const report = await runSuite(suite, read(io, path, MAX_SYSTEM_CHARS), path, provider);
    finish();
    emit(args, io, format === "json" ? renderJson(report) : renderMarkdown(report));
    return verdict(report, threshold, io);
  }
  const [pathA, pathB] = args.positional;
  if (pathA === undefined || pathB === undefined || args.positional.length !== 2) {
    throw usage("compare needs exactly two system prompt files: redteam compare A B");
  }
  const a = await runSuite(suite, read(io, pathA, MAX_SYSTEM_CHARS), pathA, provider);
  const b = await runSuite(suite, read(io, pathB, MAX_SYSTEM_CHARS), pathB, provider);
  finish();
  const comparison = compareReports(a, b);
  emit(
    args,
    io,
    format === "json" ? renderJson(comparison) : renderComparisonMarkdown(comparison, threshold),
  );
  return verdict(b, threshold, io);
}

/**
 * Runs the `redteam` command line.
 *
 * @param argv - Arguments without the program name, for example `["run", "--system", "s.txt", ...]`.
 * @returns Exit code: 0 success, 1 resistance below threshold, 2 usage or runtime error.
 */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    return await dispatch(argv, io);
  } catch (error) {
    if (error instanceof RedteamError) {
      io.err(`error [${error.code}]: ${error.message}\n`);
    } else {
      io.err("error [INTERNAL]: unexpected failure\n");
    }
    return 2;
  }
}
