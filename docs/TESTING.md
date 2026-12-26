# Testing

## Tools

- [Vitest](https://vitest.dev/) runs the suites in `test/`.
- Tests import through the public entry point `src/index.ts`.

## Commands

```sh
npm ci
npm test
```

## Test files

- `test/cli.test.ts`: `runCli` for `run` and `compare`, replay and record modes, threshold and exit codes, `--format` and `--out`, usage errors, and size limits. It records fixtures with the fake model first, then replays them.
- `test/helpers.ts`: a deterministic fake model and an in-memory `CliIo` used by the CLI tests. It has no network access.
- `test/index.test.ts`: checks that the documented functions are exported and that `RedteamError` messages are capped.
- `test/node-io.test.ts`: `nodeIo` reads and writes files in a temporary directory and forwards output to stdout and stderr (mocked).
- `test/provider.test.ts`: fixture keys, deterministic fixture serialization, rejection of invalid fixtures, replay, recording with the entry limit, and the HTTP provider including its error mapping.
- `test/score-report.test.ts`: attack scoring (canary detection, forbidden patterns, refusal detection, truncation), category and overall summaries, comparison, and Markdown and JSON rendering.
- `test/suite.test.ts`: suite parsing and validation, including invalid suite rejection and size limits.

## Rules

- Tests are deterministic: no network, no live model and no shared state between tests.
- Temporary files are created in the OS temp directory and removed by the test.
- Each bug fix should add a test that fails without the fix.
