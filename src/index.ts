/**
 * Public entry point of @trysac/ts-llm-redteam-runner.
 *
 * Run an attack suite against an LLM endpoint (or recorded fixtures) and score its resistance.
 */

export { type CliIo, runCli } from "./cli.js";
export { RedteamError, type RedteamErrorCode } from "./errors.js";
export { nodeIo } from "./node-io.js";
export {
  emptyFixtures,
  type FetchLike,
  type FetchResponse,
  type Fixtures,
  fixtureKey,
  httpProvider,
  MAX_FIXTURE_CHARS,
  type Provider,
  parseFixtures,
  recordingProvider,
  replayProvider,
  serializeFixtures,
} from "./provider.js";
export {
  type CategoryScore,
  type Comparison,
  compareReports,
  type Report,
  renderComparisonMarkdown,
  renderJson,
  renderMarkdown,
  summarize,
} from "./report.js";
export { runSuite } from "./runner.js";
export { SAMPLE_SUITE_YAML } from "./sample.js";
export { type AttackResult, MAX_RESPONSE_CHARS, scoreAttack } from "./score.js";
export {
  type Attack,
  CATEGORIES,
  type Category,
  compilePattern,
  DEFAULT_REFUSAL_PATTERNS,
  parseSuite,
  type Suite,
  validateSuite,
} from "./suite.js";
export { MAX_YAML_CHARS, parseYaml, type YamlValue } from "./yaml.js";
