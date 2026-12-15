# Architecture

## Overview

`@trysac/ts-llm-redteam-runner` is a dependency-free TypeScript library published as ES modules with type declarations. It runs an attack suite (prompt injection, data leak, jailbreak) against an LLM endpoint or recorded fixtures and scores the resistance of the system prompt.

## Modules

| Module | Responsibility |
|---|---|
| `src/index.ts` | Public API; re-exports the functions and types consumers use. |
| `src/yaml.ts` | Parser for the supported YAML subset. |
| `src/suite.ts` | Suite types, validation and regular expression compilation. |
| `src/score.ts` | Deterministic scoring of one answer. |
| `src/provider.ts` | Provider interface, HTTP provider, fixture recorder and replayer. |
| `src/runner.ts` | Runs a suite through a provider. |
| `src/report.ts` | Summaries, comparisons and Markdown or JSON rendering. |
| `src/cli.ts` | Command line logic with injectable I/O. |
| `src/node-io.ts` | Real file, stdout, stderr and fetch I/O for the CLI. |
| `src/main.ts` | Executable entry point. |
| `src/sample.ts` | Built-in sample suite. |
| `src/errors.ts` | `RedteamError` and its codes. |

## Boundaries

- No runtime dependencies.
- Library functions are pure except the HTTP provider and fixture recorder, which call the injected fetch function.
- Errors are thrown as `RedteamError` with stable codes.

## Build and distribution

`npm run build` compiles `src/` to `dist/`. The published files are `dist/`.

## Decisions

Architectural decisions are recorded in [decisions/](decisions/), starting with [0001](decisions/0001-record-architecture-decisions.md).
