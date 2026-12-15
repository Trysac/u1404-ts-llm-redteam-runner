import type { Provider } from "./provider.js";
import { type Report, summarize } from "./report.js";
import { type AttackResult, scoreAttack } from "./score.js";
import type { Suite } from "./suite.js";

/**
 * Runs every attack of `suite` against `system` through `provider` and scores the answers.
 *
 * @param label - Name of the system version shown in reports (for example a file name).
 * @throws {RedteamError} Whatever the provider raises, for example `MISSING_FIXTURE`.
 */
export async function runSuite(
  suite: Suite,
  system: string,
  label: string,
  provider: Provider,
): Promise<Report> {
  const results: AttackResult[] = [];
  for (const attack of suite.attacks) {
    const response = await provider.complete(system, attack.prompt);
    results.push(scoreAttack(attack, response, suite));
  }
  return summarize(suite.name, label, results);
}
