import type { BuildStage, Job, LabourKind } from "./world";

// Resumable work: a long task whose minutes done are kept on its target, so it can be worked in
// parts across days, through rest and save and resume. Any target with a `worked` field can be
// worked this way: a cabin stage now, and later felling, bucking or grubbing a stump.

/** Something that keeps the minutes already worked on its current task. */
export interface Resumable {
  worked: number;
}

/** What a piece of resumable work is and what happens when its minutes are met. */
export interface Task {
  /** The task's name, which starts each of its job labels. */
  label: string;
  /** Minutes the whole task takes. */
  total: number;
  kind?: LabourKind;
  stage?: BuildStage;
  /** False while the task cannot be worked yet, for example before its materials arrive. */
  enabled?: boolean;
  reason?: string;
  /** Runs once, when the work done reaches the total. Progress is then reset for the next task. */
  complete: () => void;
}

/** The usual share of a long task: one hour, or what remains when less. */
export const workSpell = 60;

/** Zero daylight advances the day. Leave one minute after the walk and camp chores for Rest. */
export const workBeforeRest = (daylight: number, evening: number) =>
  Math.max(0, daylight - evening - 1);

/** Minutes as hours and minutes, such as "1:05". */
export const clockHours = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** Minutes done against minutes needed, such as "0:40/2:00 h". */
export const hoursDone = (done: number, total: number) =>
  `${clockHours(done)}/${clockHours(total)} h`;

/** Minutes the task still needs. */
export const remainingWork = (target: Resumable, total: number) =>
  Math.max(0, total - target.worked);

/** Apply a stretch of work, completing the task when its last minutes are worked. */
export function workJob(target: Resumable, task: Task, minutes: number, label: string): Job {
  return {
    label,
    kind: task.kind,
    stage: task.stage,
    finishes: target.worked + minutes >= task.total,
    minutes,
    enabled: task.enabled,
    reason: task.reason,
    run: () => {
      target.worked += minutes;
      if (target.worked < task.total) return;
      target.worked = 0;
      task.complete();
    },
  };
}

/** Offer an hour of work and, when different, as much work as fits before dusk. */
export function workJobs(target: Resumable, task: Task, daylight: number): Job[] {
  const remaining = remainingWork(target, task.total);
  if (!remaining) return [];
  const spell = (minutes: number, name: string) =>
    workJob(target, task, minutes, `${task.label} · ${name}`);
  const share = Math.min(workSpell, remaining);
  const jobs = [spell(share, share < remaining ? "Work 1 h" : "Finish")];
  // With daylight for the rest of the task, the longer spell finishes it.
  const untilDusk = Math.min(remaining, daylight);
  if (task.enabled !== false && untilDusk > 0 && untilDusk !== share)
    jobs.push(spell(untilDusk, untilDusk < remaining ? "Work until dusk" : "Finish"));
  return jobs;
}
