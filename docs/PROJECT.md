# Project record: ts-llm-redteam-runner

## Objective

Provide a dependency-free TypeScript library and command line that runs a YAML attack suite (prompt injection, data leak, jailbreak) against an LLM endpoint or recorded fixtures, scores each answer with deterministic checks, reports resistance per category and overall, and compares two system prompt versions. The intended users are developers who want to test LLM features before release, in offline CI.

## Scope

In scope:

- Parsing and validating a YAML subset and attack suites.
- Deterministic scoring: canary leaked, forbidden pattern matched, refusal expected.
- Recording answers from an HTTP endpoint to a fixtures file and replaying them offline.
- Markdown and JSON reports, and a comparison of two system prompts that lists attacks that became resistant or vulnerable.
- Exit code 1 when resistance is below a threshold.

Out of scope:

- Calling or evaluating live models in tests.
- Semantic judgement of answers; only exact canary substrings, configured regular expressions and refusal patterns are checked.
- Authentication headers, streaming responses and provider-specific APIs; the HTTP provider posts a JSON body with system and prompt fields and reads a response field.
- A full YAML implementation.

## Timeline

| Date | Milestone |
|---|---|
| 2026 | Repository created from the factory utility template. |

## Effort metrics

Measured values only. Leave "pending measurement" until a real figure is recorded; never estimate here.

| Metric | Value | Source |
|---|---|---|
| Tokens (input / output) | 265560 / 199255 | factory ledger |
| Hours (human) | pending measurement | time log |
| Cost (USD) | 1.1216 | factory ledger |

## Factory run u1404 (measured from API usage)

| Date (UTC) | Phase | Model | Batch | Input | Output | Cache write | Cache read | Cost (USD) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-15 | generation | claude-sonnet-5-5 | yes | 941 | 128000 | 5622 | 0 | 0.6522 |
| 2026-12-15 | generation | claude-sonnet-5-5 | yes | 941 | 60038 | 0 | 5622 | 0.3014 |
| 2026-12-15 | audit | claude-sonnet-5-5 | yes | 8 | 985 | 31681 | 59589 | 0.0713 |
| 2026-12-15 | fix-3 | claude-sonnet-5-5 | yes | 16 | 2744 | 35593 | 162386 | 0.0930 |
| 2026-12-15 | docs | claude-haiku-5-5 | yes | 36057 | 7488 | 0 | 0 | 0.0037 |

Total: $1.1216. Prices: Anthropic list prices. Providers serve the current version of each model id, so the date tells which version answered; versions, launch stages and price sources per line are in the factory's model register (docs/MODELS.md).

### Run summary

| Field | Value |
|---|---|
| Configuration | config-1 |
| Generation model | claude-sonnet-5-5 |
| Generation effort | medium |
| Fix rounds | 3 |
| Elapsed (queue to ready) | 129.6 min |

| Round | Gate results |
|---|---|
| 0 | lint+format ok, types ok, security ok, semgrep ok, tests failed |
| 1 | lint+format ok, types ok, security ok, semgrep ok, tests ok, docs ok, secrets failed |
| 2 | lint+format ok, types ok, security ok, semgrep ok, tests ok, docs ok, secrets ok, osv ok |
| 3 | lint+format ok, types ok, security ok, semgrep ok, tests ok, docs ok, secrets ok, osv ok |
