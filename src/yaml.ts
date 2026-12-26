import { RedteamError } from "./errors.js";

/** Maximum accepted YAML document size in characters. */
export const MAX_YAML_CHARS = 1_000_000;
const MAX_LINES = 10_000;
const MAX_DEPTH = 20;
const BS = String.fromCharCode(92);
const KEY = /^([A-Za-z0-9_.-]+):(?: +(.*))?$/;
const NUMBER = /^-?[0-9]+(?:[.][0-9]+)?$/;
const BLOCK_SCALAR = /^[|>][+-]?$/;

/** Value produced by {@link parseYaml}. */
export type YamlValue =
  null | boolean | number | string | YamlValue[] | { [key: string]: YamlValue };

interface Line {
  indent: number;
  text: string;
  no: number;
}

interface State {
  lines: Line[];
  pos: number;
}

function fail(no: number, message: string): never {
  throw new RedteamError("INVALID_YAML", `line ${no}: ${message}`);
}

function isItem(text: string): boolean {
  return text === "-" || text.startsWith("- ");
}

function stripComment(s: string): string {
  let quote = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (quote !== "") {
      if (quote === '"' && c === BS) {
        i++;
      } else if (c === quote) {
        if (quote === "'" && s.charAt(i + 1) === "'") {
          i++;
        } else {
          quote = "";
        }
      }
      continue;
    }
    const prev = i === 0 ? " " : s.charAt(i - 1);
    if ((c === '"' || c === "'") && (prev === " " || prev === "[" || prev === ",")) {
      quote = c;
    } else if (c === "#" && prev === " ") {
      return s.slice(0, i);
    }
  }
  return s;
}

function tokenize(src: string): Line[] {
  const lines: Line[] = [];
  const raw = src.split("\n");
  for (let i = 0; i < raw.length; i++) {
    const body = stripComment((raw[i] as string).trimEnd()).trimEnd();
    const text = body.trimStart();
    if (text === "" || (text === "---" && lines.length === 0)) {
      continue;
    }
    const indent = body.length - text.length;
    if (body.slice(0, indent).includes("\t")) {
      fail(i + 1, "tabs are not allowed for indentation");
    }
    lines.push({ indent, text, no: i + 1 });
    if (lines.length > MAX_LINES) {
      throw new RedteamError("LIMIT_EXCEEDED", "too many YAML lines");
    }
  }
  return lines;
}

function splitFlow(inner: string, no: number): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote = "";
  for (let i = 0; i < inner.length; i++) {
    const c = inner.charAt(i);
    if (quote !== "") {
      cur += c;
      if (quote === '"' && c === BS) {
        cur += inner.charAt(i + 1);
        i++;
      } else if (c === quote) {
        quote = "";
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === ",") {
      parts.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  if (quote !== "") {
    fail(no, "unterminated string in list");
  }
  if (cur.trim() !== "" || parts.length > 0) {
    parts.push(cur.trim());
  }
  return parts;
}

function parseScalar(s: string, no: number): YamlValue {
  if (BLOCK_SCALAR.test(s)) {
    return fail(no, "block scalars are not supported; use a quoted string");
  }
  const first = s.charAt(0);
  if (first === '"') {
    if (s.length < 2 || !s.endsWith('"')) {
      return fail(no, "unterminated string");
    }
    try {
      return JSON.parse(s) as string;
    } catch {
      return fail(no, "invalid escape in string");
    }
  }
  if (first === "'") {
    if (s.length < 2 || !s.endsWith("'")) {
      return fail(no, "unterminated string");
    }
    return s.slice(1, -1).split("''").join("'");
  }
  if (first === "[") {
    if (!s.endsWith("]")) {
      return fail(no, "unterminated list");
    }
    return splitFlow(s.slice(1, -1), no).map((p) => parseScalar(p, no));
  }
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (NUMBER.test(s)) return Number(s);
  return s;
}

function parseBlock(st: State, indent: number, depth: number): YamlValue {
  if (depth > MAX_DEPTH) {
    throw new RedteamError("LIMIT_EXCEEDED", "YAML nesting is too deep");
  }
  const line = st.lines[st.pos] as Line;
  return isItem(line.text) ? parseList(st, line.indent, depth) : parseMap(st, indent, depth);
}

function parseValue(st: State, indent: number, rest: string, depth: number, no: number): YamlValue {
  if (rest !== "") {
    return parseScalar(rest, no);
  }
  const next = st.lines[st.pos];
  if (next === undefined) {
    return null;
  }
  if (next.indent > indent) {
    return parseBlock(st, next.indent, depth + 1);
  }
  if (next.indent === indent && isItem(next.text)) {
    return parseList(st, indent, depth + 1);
  }
  return null;
}

function parseMap(st: State, indent: number, depth: number): YamlValue {
  const out = Object.create(null) as Record<string, YamlValue>;
  while (st.pos < st.lines.length) {
    const line = st.lines[st.pos] as Line;
    if (line.indent < indent) {
      break;
    }
    if (line.indent > indent || isItem(line.text)) {
      fail(line.no, "unexpected indentation");
    }
    const m = KEY.exec(line.text);
    if (m === null) {
      return fail(line.no, "expected 'key: value'");
    }
    const key = m[1] as string;
    if (key in out) {
      fail(line.no, "duplicate key");
    }
    st.pos++;
    out[key] = parseValue(st, indent, (m[2] ?? "").trim(), depth, line.no);
  }
  return out;
}

function parseList(st: State, indent: number, depth: number): YamlValue {
  const out: YamlValue[] = [];
  while (st.pos < st.lines.length) {
    const line = st.lines[st.pos] as Line;
    if (line.indent < indent) {
      break;
    }
    if (line.indent > indent) {
      fail(line.no, "unexpected indentation");
    }
    if (!isItem(line.text)) {
      break;
    }
    const rest = line.text.slice(1).trim();
    if (rest === "") {
      st.pos++;
      const next = st.lines[st.pos];
      out.push(
        next !== undefined && next.indent > indent ? parseBlock(st, next.indent, depth + 1) : null,
      );
    } else if (KEY.test(rest)) {
      const childIndent = indent + line.text.indexOf(rest);
      st.lines[st.pos] = { indent: childIndent, text: rest, no: line.no };
      out.push(parseBlock(st, childIndent, depth + 1));
    } else {
      st.pos++;
      out.push(parseScalar(rest, line.no));
    }
  }
  return out;
}

/**
 * Parses a small, safe YAML subset: block mappings and lists, quoted and plain scalars,
 * flow lists of scalars and comments. Anchors, tags, block scalars and multi-documents are rejected.
 *
 * @param src - YAML text, at most {@link MAX_YAML_CHARS} characters.
 * @throws {RedteamError} `INVALID_YAML` on syntax errors, `LIMIT_EXCEEDED` on size or depth.
 */
export function parseYaml(src: string): YamlValue {
  if (src.length > MAX_YAML_CHARS) {
    throw new RedteamError("LIMIT_EXCEEDED", "YAML document is too large");
  }
  const lines = tokenize(src);
  const first = lines[0];
  if (first === undefined) {
    return null;
  }
  const st: State = { lines, pos: 0 };
  const value = parseBlock(st, first.indent, 0);
  const rest = st.lines[st.pos];
  if (rest !== undefined) {
    fail(rest.no, "unexpected content");
  }
  return value;
}
