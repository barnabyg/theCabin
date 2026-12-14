import { fuelCoverage } from "./firewood";
import { drawWater } from "./garden";
import {
  type BuildStage,
  loadedStepFor,
  stepMinutes,
  room,
  stockLabel,
  type Job,
  type Stock,
} from "./world";
import { scaledMinutes, type Rules } from "./rules";
import { hoursDone, workJobs, type Resumable } from "./work";

export const plans = {
  Well: { material: "stone", amount: 4, minutes: 12, purpose: "Draw water near your crops." },
  "Covered woodpile": {
    material: "logs",
    amount: 2,
    minutes: 8,
    purpose: "Keep split firewood dry through autumn rain.",
  },
  Pantry: {
    material: "logs",
    amount: 2,
    minutes: 8,
    purpose: "Store edible harvest before frost.",
  },
} as const;
export type OutbuildingKind = keyof typeof plans;
/** What building each outbuilding sounds like. */
const outbuildingParts: Record<OutbuildingKind, BuildStage> = {
  Well: "well",
  "Covered woodpile": "woodpile",
  Pantry: "pantry",
};
export interface Plan {
  material: "logs" | "stone";
  amount: number;
  minutes: number;
  purpose: string;
}
// Realistic outbuildings. The research note has no figures for them, so these are estimates of
// one settler's full labour, scaled like the cabin by `realisticScale`:
// - Well: a shaft about 5 m deep and 1 m across in bottomland loam, dug with spade and bucket on
//   a windlass (about 35 h), its lower shaft cribbed with split boards and a dry-stone curb and
//   upper lining laid (about 25 h). 60 h and 4 stone; the stone is carried to the site.
// - Pantry: a small notched-log storehouse about 2 × 2 m, set off the ground on sills with a
//   bark-and-board roof. 40 h and 6 logs.
// - Covered woodpile: four posts set in the ground, two plates and a lean-to roof of split
//   boards. 15 h and 3 logs.
const realisticPlans: Record<OutbuildingKind, Plan> = {
  Well: { ...plans.Well, amount: 4, minutes: scaledMinutes(60 * 60) },
  "Covered woodpile": { ...plans["Covered woodpile"], amount: 3, minutes: scaledMinutes(15 * 60) },
  Pantry: { ...plans.Pantry, amount: 6, minutes: scaledMinutes(40 * 60) },
};
/** What an outbuilding of this kind needs under these rules. */
export function planFor(kind: OutbuildingKind, rules: Rules = "quick"): Plan {
  return rules === "realistic" ? realisticPlans[kind] : plans[kind];
}
/** The plan a reserved outbuilding is built to. Sites without rules were reserved quick. */
export const sitePlan = (site: Outbuilding) => planFor(site.kind, site.rules);
export interface Pantry {
  kind: "Pantry";
  stored: number;
  water?: number;
}
export type Outbuilding = (
  | { kind: "Well" }
  | Pantry
  | { kind: "Covered woodpile"; stored: number }
) & {
  delivered: number;
  complete: boolean;
  /** Present on sites reserved under the realistic rules, which are built in resumable work. */
  rules?: "realistic";
  /** Minutes already worked on a realistic site. Absent while 0. */
  worked?: number;
};

/** A realistic site's building work as resumable work. No progress is kept while it is 0. */
function siteWork(site: Outbuilding): Resumable {
  return {
    get worked() {
      return site.worked ?? 0;
    },
    set worked(minutes: number) {
      if (minutes) site.worked = minutes;
      else delete site.worked;
    },
  };
}

export function buildingNotes(site: Outbuilding, load: Stock) {
  const { material, amount, minutes } = sitePlan(site);
  const notes = [
    `${site.kind} · ${site.complete ? "Complete" : "Blueprint"}`,
    `Held · ${stockLabel(load)}`,
    `Delivered · ${site.delivered} ${material}`,
    `Outstanding · ${amount - site.delivered} ${material}`,
  ];
  if (site.rules && !site.complete) notes.push(`Work · ${hoursDone(site.worked ?? 0, minutes)}`);
  if (site.kind === "Pantry" && site.complete) {
    const plural = site.stored === 1 ? "" : "s";
    const meals = ` · ${site.stored} winter meal${plural}`;
    notes.push(`Stored · ${site.stored} portion${plural}${meals}`);
  }
  if (site.kind === "Covered woodpile" && site.complete)
    notes.push(`Dry firewood · ${fuelCoverage(site.stored)} of heat`);
  return notes;
}

export function buildingJobs(site: Outbuilding, load: Stock, daylight: number): Job[] {
  if (site.complete) {
    if (site.kind === "Well") return [drawWater(load, "Fill watering can at well")];
    if (site.kind === "Covered woodpile")
      return [
        {
          label: "Store firewood",
          paceAfter: stepMinutes({ ...load, firewood: 0 }),
          minutes: 1,
          enabled: load.firewood > 0,
          reason: "No firewood carried",
          run: () => {
            site.stored += load.firewood;
            load.firewood = 0;
          },
        },
        {
          label: "Withdraw 1 firewood",
          paceAfter: loadedStepFor("firewood"),
          minutes: 1,
          enabled: site.stored > 0 && room(load, "firewood") > 0,
          reason: site.stored > 0 ? "Pack full" : "Woodpile empty",
          run: () => {
            site.stored--;
            load.firewood++;
          },
        },
      ];
    return [
      {
        label: "Store harvest",
        paceAfter: stepMinutes({ ...load, food: 0 }),
        minutes: 1,
        enabled: load.food > 0,
        reason: "No food carried",
        run: () => {
          site.stored += load.food;
          load.food = 0;
        },
      },
    ];
  }
  const plan = sitePlan(site);
  const transfer = Math.min(load[plan.material], plan.amount - site.delivered);
  const name = site.kind.toLowerCase();
  const deliver: Job = {
    label: `Deliver to ${name}`,
    paceAfter: stepMinutes({ ...load, [plan.material]: load[plan.material] - transfer }),
    minutes: 1,
    enabled: transfer > 0,
    reason: site.delivered === plan.amount ? "All delivered" : `No ${plan.material} carried`,
    run: () => {
      load[plan.material] -= transfer;
      site.delivered += transfer;
    },
  };
  const reason = `Needs ${plan.amount - site.delivered} more ${plan.material}`;
  // A realistic site takes many hours, worked an hour at a time or until dusk.
  if (site.rules)
    return [
      deliver,
      ...workJobs(
        siteWork(site),
        {
          kind: "build",
          stage: outbuildingParts[site.kind],
          label: `Build ${name}`,
          total: plan.minutes,
          enabled: site.delivered === plan.amount,
          reason,
          complete: () => {
            site.complete = true;
          },
        },
        daylight,
      ),
    ];
  return [
    deliver,
    {
      kind: "build",
      stage: outbuildingParts[site.kind],
      finishes: true,
      label: `Finish ${name}`,
      minutes: plan.minutes,
      enabled: site.delivered === plan.amount,
      reason,
      run: () => {
        site.complete = true;
      },
    },
  ];
}
