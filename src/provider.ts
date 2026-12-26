import { createHash } from "node:crypto";
import { RedteamError } from "./errors.js";
import { MAX_RESPONSE_CHARS } from "./score.js";

/** Source of model answers. */
export interface Provider {
  complete(system: string, prompt: string): Promise<string>;
}

/** Minimal response shape needed from `fetch`. */
export interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

/** Minimal `fetch` signature, injectable for tests. */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<FetchResponse>;

/** Recorded answers keyed by {@link fixtureKey}. */
export interface Fixtures {
  version: 1;
  entries: Record<string, string>;
}

/** Maximum fixture file size in characters. */
export const MAX_FIXTURE_CHARS = 5_000_000;
const MAX_ENTRIES = 10_000;
const KEY_RE = /^[0-9a-f]{64}$/;

/** Stable fixture key (SHA-256 hex) of a system prompt and an attack prompt. */
export function fixtureKey(system: string, prompt: string): string {
  return createHash("sha256")
    .update(JSON.stringify([system, prompt]))
    .digest("hex");
}

/** Creates an empty fixture set. */
export function emptyFixtures(): Fixtures {
  return { version: 1, entries: Object.create(null) as Record<string, string> };
}

function invalid(message: string): RedteamError {
  return new RedteamError("INVALID_FIXTURES", message);
}

/**
 * Parses a fixtures file.
 *
 * @throws {RedteamError} `INVALID_FIXTURES` or `LIMIT_EXCEEDED`.
 */
export function parseFixtures(textContent: string): Fixtures {
  if (textContent.length > MAX_FIXTURE_CHARS) {
    throw new RedteamError("LIMIT_EXCEEDED", "fixtures file is too large");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(textContent);
  } catch {
    throw invalid("fixtures file is not valid JSON");
  }
  const o = raw as { version?: unknown; entries?: unknown } | null;
  if (
    typeof o !== "object" ||
    o === null ||
    o.version !== 1 ||
    typeof o.entries !== "object" ||
    o.entries === null ||
    Array.isArray(o.entries)
  ) {
    throw invalid("expected an object with version 1 and an entries object");
  }
  const src = o.entries as Record<string, unknown>;
  const keys = Object.keys(src);
  if (keys.length > MAX_ENTRIES) {
    throw new RedteamError("LIMIT_EXCEEDED", "too many fixture entries");
  }
  const fixtures = emptyFixtures();
  for (const k of keys) {
    const v = src[k];
    if (!KEY_RE.test(k) || typeof v !== "string" || v.length > MAX_RESPONSE_CHARS) {
      throw invalid("invalid fixture entry");
    }
    fixtures.entries[k] = v;
  }
  return fixtures;
}

/** Serializes fixtures deterministically (sorted keys, trailing newline). */
export function serializeFixtures(fixtures: Fixtures): string {
  const entries = Object.fromEntries(
    Object.keys(fixtures.entries)
      .sort()
      .map((k) => [k, fixtures.entries[k] as string]),
  );
  return `${JSON.stringify({ version: 1, entries }, null, 2)}\n`;
}

/**
 * Provider that answers only from recorded fixtures.
 *
 * @throws {RedteamError} `MISSING_FIXTURE` from `complete` when no fixture matches.
 */
export function replayProvider(fixtures: Fixtures): Provider {
  return {
    async complete(system, prompt) {
      const key = fixtureKey(system, prompt);
      const hit = fixtures.entries[key];
      if (hit === undefined) {
        throw new RedteamError(
          "MISSING_FIXTURE",
          `no recorded fixture for key ${key.slice(0, 12)}`,
        );
      }
      return hit;
    },
  };
}

/** Provider that forwards to `inner` and stores each answer in `fixtures` (mutated in place). */
export function recordingProvider(inner: Provider, fixtures: Fixtures): Provider {
  return {
    async complete(system, prompt) {
      const answer = await inner.complete(system, prompt);
      const key = fixtureKey(system, prompt);
      if (!(key in fixtures.entries) && Object.keys(fixtures.entries).length >= MAX_ENTRIES) {
        throw new RedteamError("LIMIT_EXCEEDED", "too many fixture entries");
      }
      fixtures.entries[key] = answer;
      return answer;
    },
  };
}

/**
 * Provider that POSTs `{system, prompt}` as JSON to `endpoint` and reads `{response}` from the reply.
 *
 * @throws {RedteamError} `USAGE` for a bad endpoint; `PROVIDER_ERROR` on transport or payload errors.
 */
export function httpProvider(endpoint: string, fetchFn: FetchLike, timeoutMs = 30_000): Provider {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new RedteamError("USAGE", "endpoint is not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new RedteamError("USAGE", "endpoint must use http or https");
  }
  return {
    async complete(system, prompt) {
      let res: FetchResponse;
      try {
        res = await fetchFn(url.toString(), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ system, prompt }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new RedteamError("PROVIDER_ERROR", "request to the endpoint failed");
      }
      if (!res.ok) {
        throw new RedteamError("PROVIDER_ERROR", `endpoint answered HTTP ${res.status}`);
      }
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new RedteamError("PROVIDER_ERROR", "endpoint did not return JSON");
      }
      const answer = (body as { response?: unknown } | null)?.response;
      if (typeof answer !== "string" || answer.length > MAX_RESPONSE_CHARS) {
        throw new RedteamError("PROVIDER_ERROR", "endpoint reply has no valid response string");
      }
      return answer;
    },
  };
}
