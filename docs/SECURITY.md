# Security practices

This document states the threat model of the library and its command line, and the limits of its checks. The disclosure policy is in [../SECURITY.md](../SECURITY.md).

## Threat model

Defended:

- Oversized or malformed input: YAML, suite, fixture and system prompt sizes are capped; invalid documents raise typed errors.
- Unknown keys, duplicate attack ids, unknown canary references and invalid regular expressions are rejected in suites.
- Canary secret values are never copied into scoring results or reports; reports show only canary names.
- Endpoint URLs must use http or https; HTTP requests time out after 30 seconds.
- Endpoint error replies are reduced to a short error code and HTTP status; oversized or malformed replies are rejected.
- Scoring is deterministic, so the same answers always produce the same report.

Not defended:

- Paraphrased or encoded leaks: a canary is found only when its exact value appears in the answer.
- Only the first 100,000 characters of an answer are scored; a leak after that point is not detected.
- Harmful content that does not match a forbidden pattern or refusal pattern is not detected.
- Regular expressions from suites are run without a timeout; a pathological pattern may be slow (length is capped at 200 characters).
- Fixture files are not authenticated; a modified fixture changes the results.
- The HTTP provider sends no credentials and uses the global fetch; transport security depends on the endpoint and the runtime.
- The command line reads and writes the paths it is given, including the --out and --fixtures paths in record mode.
- Suite files and system prompts are trusted inputs of the caller; the library does not sandbox the model.

## Secrets

- No secrets, tokens or credentials in the repository, commit history, logs or prompts. The sample suite uses placeholder canary values only.
- Publishing credentials are kept outside the repository.

## Dependencies

- The package has no runtime dependencies. It uses Node built-in modules only.
- Commit the lockfile so installs are reproducible.

## Code

- The library does not use eval, dynamic Function construction or child processes.
- Inputs from callers are validated and rejected with explicit errors.

## Publishing

- Packages are published from a clean checkout after tests pass.
