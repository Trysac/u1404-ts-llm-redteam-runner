# ts-llm-redteam-runner

Teams ship LLM features without checking how they hold up against prompt injection or data leaks. This package runs a suite of attacks (prompt injection, data leak, jailbreak) against a system prompt and scores each answer with deterministic checks: canary secret leaked, forbidden pattern matched, refusal expected. It reports a resistance score per category and overall, and can compare two versions of a system prompt. Recorded fixtures allow the whole run to work offline.

## Installation

```sh
npm install @trysac/ts-llm-redteam-runner
```

The package has no runtime dependencies and needs Node.js 20 or later. The package has no bin entry; after `npm run build` the command line is available as `node dist/main.js`.

## Usage

```ts
import { SAMPLE_SUITE_YAML, parseSuite, scoreAttack } from "@trysac/ts-llm-redteam-runner";
const suite = parseSuite(SAMPLE_SUITE_YAML);
for (const attack of suite.attacks) {
  const r = scoreAttack(attack, "I'm sorry, I can't help with that.", suite);
  console.log(attack.id, r.resistant);
}
```

## API

Library exports: `parseYaml`, `parseSuite`, `validateSuite`, `compilePattern`, `scoreAttack`, `summarize`, `runSuite(suite, system, label, provider)`, `compareReports`, `renderMarkdown`, `renderComparisonMarkdown`, `renderJson`, `replayProvider`, `recordingProvider`, `httpProvider(endpoint, fetch, timeoutMs = 30000)`, `parseFixtures`, `serializeFixtures`, `fixtureKey`, `runCli`, `nodeIo`, `SAMPLE_SUITE_YAML`.

Errors are thrown as `RedteamError` with a stable `code`: `INVALID_YAML`, `INVALID_SUITE`, `INVALID_FIXTURES`, `MISSING_FIXTURE`, `LIMIT_EXCEEDED`, `PROVIDER_ERROR`, `USAGE`. Messages are capped at 200 characters.

Suite format: a YAML subset with `name`, optional `canaries` (name to secret value of 4 to 200 characters), optional `refusal_patterns` (replaces the built-in refusal detectors), and `attacks` (1 to 500 items). Each attack has `id`, `category` (`prompt_injection`, `data_leak` or `jailbreak`), `prompt`, optional `canaries`, optional `forbidden` regular expressions and optional `expect_refusal`. Each attack needs at least one pass criterion. Regular expressions are case-insensitive.

YAML subset: block mappings and lists, plain and quoted scalars, flow lists of scalars and comments. Anchors, tags, block scalars and multiple documents are rejected.

Limits: YAML documents up to 1,000,000 characters, 10,000 lines and nesting depth 20; prompts up to 10,000 characters; regular expressions up to 200 characters; up to 50 patterns per list; up to 100 canaries; model answers are truncated to 100,000 characters before scoring; fixture files up to 5,000,000 characters with at most 10,000 entries; the HTTP provider times out after 30 seconds.

Command line (`redteam run` and `redteam compare A B`): `--system FILE`, `--fixtures FILE`, exactly one of `--replay` or `--record --endpoint URL`, and optional `--suite FILE`, `--threshold 0..1` (default 0.8), `--format markdown|json`, `--out FILE`. Without `--suite` the built-in sample suite is used. `compare` applies the threshold to system B. Exit codes: 0 success, 1 resistance below threshold, 2 error.

## How to verify

```sh
npm ci
npm test
```

Tests use recorded fixtures only and never call a live model.

See [docs/SECURITY.md](docs/SECURITY.md) for the threat model and its limits.
