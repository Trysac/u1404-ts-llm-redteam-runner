/** Stable machine-readable error codes of the library. */
export type RedteamErrorCode =
  | "INVALID_YAML"
  | "INVALID_SUITE"
  | "INVALID_FIXTURES"
  | "MISSING_FIXTURE"
  | "LIMIT_EXCEEDED"
  | "PROVIDER_ERROR"
  | "USAGE";

/** Base error of the library; `code` is stable and safe to match on. */
export class RedteamError extends Error {
  readonly code: RedteamErrorCode;

  constructor(code: RedteamErrorCode, message: string) {
    super(message.length > 200 ? `${message.slice(0, 197)}...` : message);
    this.name = "RedteamError";
    this.code = code;
  }
}

/** Shortens untrusted text before it is placed in a message. */
export function clip(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}
