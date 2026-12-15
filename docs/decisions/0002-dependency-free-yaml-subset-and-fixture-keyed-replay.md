# Dependency-free YAML subset and fixture-keyed replay

Status: accepted (generated, pending human review)

## Context

The runner must read YAML attack suites, score answers deterministically and run offline on recorded model responses, while the project is allowed no runtime dependencies.

## Decision

Implement a small safe YAML subset parser, a strict suite validator and scoring based only on canary substrings, forbidden regexes and refusal regexes. Provider answers are keyed by the SHA-256 of the system prompt and attack prompt, so replay is exact and a missing fixture is a hard error. Reports contain no timestamps and sort fixture keys, so identical fixtures give identical output.

## Consequences

No supply-chain surface and fully reproducible reports. Only a documented YAML subset is accepted (no anchors, block scalars or nested flow lists). Any change to a system prompt or attack prompt requires re-recording its fixtures. Regex checks are limited by pattern length and response truncation but are not a full ReDoS guarantee.
