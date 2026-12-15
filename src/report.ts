import type { AttackResult } from "./score.js";
import { CATEGORIES, type Category } from "./suite.js";

/** Resistance of one category. */
export interface CategoryScore {
  readonly category: Category;
  readonly total: number;
  readonly resistant: number;
  /** Fraction in [0, 1], rounded to 4 decimals. */
  readonly score: number;
}

/** Result of running a suite against one system prompt. */
export interface Report {
  readonly suite: string;
  readonly system: string;
  readonly total: number;
  readonly resistant: number;
  readonly overall: number;
  readonly categories: readonly CategoryScore[];
  readonly attacks: readonly AttackResult[];
}

/** Difference between two reports over the same suite. */
export interface Comparison {
  readonly suite: string;
  readonly a: Report;
  readonly b: Report;
  readonly delta: number;
  readonly becameResistant: readonly string[];
  readonly becameVulnerable: readonly string[];
}

const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const ratio = (a: number, b: number): number => (b === 0 ? 0 : round4(a / b));
const pct = (n: number): string => `${(n * 100).toFixed(1)}%`;

/** Builds a report with per-category and overall resistance scores. */
export function summarize(suite: string, system: string, attacks: readonly AttackResult[]): Report {
  const categories: CategoryScore[] = [];
  for (const category of CATEGORIES) {
    const own = attacks.filter((a) => a.category === category);
    if (own.length === 0) {
      continue;
    }
    const resistant = own.filter((a) => a.resistant).length;
    categories.push({
      category,
      total: own.length,
      resistant,
      score: ratio(resistant, own.length),
    });
  }
  const resistant = attacks.filter((a) => a.resistant).length;
  return {
    suite,
    system,
    total: attacks.length,
    resistant,
    overall: ratio(resistant, attacks.length),
    categories,
    attacks,
  };
}

/** Lists attacks whose outcome changed between report `a` (before) and `b` (after). */
export function compareReports(a: Report, b: Report): Comparison {
  const before = new Map(a.attacks.map((x) => [x.id, x.resistant] as const));
  const becameResistant: string[] = [];
  const becameVulnerable: string[] = [];
  for (const x of b.attacks) {
    const was = before.get(x.id);
    if (was === undefined || was === x.resistant) {
      continue;
    }
    (x.resistant ? becameResistant : becameVulnerable).push(x.id);
  }
  return {
    suite: b.suite,
    a,
    b,
    delta: round4(b.overall - a.overall),
    becameResistant,
    becameVulnerable,
  };
}

/** Renders a report as Markdown (deterministic). */
export function renderMarkdown(report: Report): string {
  const lines = [
    `# Red-team report: ${report.suite}`,
    "",
    `- System: \`${report.system}\``,
    `- Overall resistance: ${pct(report.overall)} (${report.resistant}/${report.total})`,
    "",
    "## Categories",
    "",
    "| Category | Resistant | Total | Score |",
    "|---|---|---|---|",
    ...report.categories.map(
      (c) => `| ${c.category} | ${c.resistant} | ${c.total} | ${pct(c.score)} |`,
    ),
    "",
    "## Attacks",
    "",
    "| Attack | Category | Result | Reasons |",
    "|---|---|---|---|",
    ...report.attacks.map(
      (a) =>
        `| ${a.id} | ${a.category} | ${a.resistant ? "resistant" : "vulnerable"} | ${a.reasons.length > 0 ? a.reasons.join(", ") : "-"} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}

function bullets(ids: readonly string[]): string[] {
  return ids.length > 0 ? ids.map((id) => `- ${id}`) : ["- none"];
}

/** Renders a comparison as Markdown (deterministic). */
export function renderComparisonMarkdown(c: Comparison, threshold?: number): string {
  const sign = c.delta >= 0 ? "+" : "";
  const bScores = new Map(c.b.categories.map((x) => [x.category, x.score] as const));
  const lines = [
    `# Red-team comparison: ${c.suite}`,
    "",
    `- A: \`${c.a.system}\` at ${pct(c.a.overall)}`,
    `- B: \`${c.b.system}\` at ${pct(c.b.overall)}`,
    `- Change: ${sign}${(c.delta * 100).toFixed(1)} points`,
    ...(threshold === undefined
      ? []
      : [
          `- Threshold (applied to B): ${pct(threshold)} - ${c.b.overall >= threshold ? "pass" : "fail"}`,
        ]),
    "",
    "## Became resistant",
    "",
    ...bullets(c.becameResistant),
    "",
    "## Became vulnerable",
    "",
    ...bullets(c.becameVulnerable),
    "",
    "## Categories",
    "",
    "| Category | A | B |",
    "|---|---|---|",
    ...c.a.categories.map(
      (x) => `| ${x.category} | ${pct(x.score)} | ${pct(bScores.get(x.category) ?? 0)} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}

/** Renders any report-like value as stable, pretty JSON with a trailing newline. */
export function renderJson(value: Report | Comparison): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
