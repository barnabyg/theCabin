// Building rules: which recipe a game builds its cabin and outbuildings to.
// "quick" is the short recipe the scenarios used first. "realistic" follows the lone-settler
// research (docs/research/lone-settler-labour.md): weeks of work for one settler. Scenarios
// switch to the realistic rules one by one (First harvest starts realistic); the quick rules
// then go.

export type Rules = "quick" | "realistic";

/**
 * The share of the research's full labour minutes the realistic rules ask for. At 0.55 the
 * cabin takes about 267 h instead of the researched 485 h; 1 restores the full figures.
 */
export const realisticScale = 0.55;

/** Researched labour minutes scaled for the realistic rules. */
export const scaledMinutes = (minutes: number) => Math.round(minutes * realisticScale);

/** The rules a page asks for with `?rules=realistic` or `?rules=quick`, if it asks for any. */
export function requestedRules(search: string): Rules | undefined {
  const rules = new URLSearchParams(search).get("rules");
  return rules === "realistic" || rules === "quick" ? rules : undefined;
}

/** Rules read from a save. Saves without the field were made under the quick rules. */
export function restoreRules(value: unknown): Rules {
  if (value === undefined || value === null) return "quick";
  if (value !== "realistic" && value !== "quick") throw Error("Invalid rules");
  return value;
}

/** Rules as saved: omitted for the quick rules, so quick saves stay as they were. */
export const savedRules = (rules: Rules) => (rules === "realistic" ? rules : undefined);
