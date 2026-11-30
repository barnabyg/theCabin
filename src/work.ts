import type { Job, LabourKind } from "./world";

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
  /** False while the task cannot be worked yet, for example before its materials arrive. */
  enabled?: boolean;
  reason?: string;
  /** Runs once, when the work done reaches the total. Progress is then reset for the next task. */
  complete: () => void;
}

/** The usual share of a long task: one hour, or what remains when less. */
export const workSpell = 60;

/** Minutes as hours and minutes, such as "1:05". */
export const clockHours = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** Minutes done against minutes needed, such as "0:40/2:00 h". */
export const hoursDone = (done: number, total: number) =>
  `${clockHours(done)}/${clockHours(total)} h`;

/** Minutes the task still needs. */
export const remainingWork = (target: Resumable, total: number) =>
  Math.max(0, total - target.worked);

/**
 * The jobs that work a task on `target`: "Work 1 h", or "Finish" when less than an hour remains,
 * and "Work until dusk" when daylight would allow a different amount, or "Finish" when it allows
 * the rest of a task longer than an hour. Neither runs past dusk:
 * work until dusk spends whichever is less of the remaining work and the daylight left.
 */
export function workJobs(target: Resumable, task: Task, daylight: number): Job[] {
  const remaining = remainingWork(target, task.total);
  if (!remaining) return [];
  const spell = (minutes: number, name: string): Job => ({
    label: `${task.label} · ${name}`,
    kind: task.kind,
    minutes,
    enabled: task.enabled,
    reason: task.reason,
    run: () => {
      target.worked += minutes;
      if (target.worked < task.total) return;
      target.worked = 0;
      task.complete();
    },
  });
  const share = Math.min(workSpell, remaining);
  const jobs = [spell(share, share < remaining ? "Work 1 h" : "Finish")];
  // With daylight for the rest of the task, the longer spell finishes it.
  const untilDusk = Math.min(remaining, daylight);
  if (task.enabled !== false && untilDusk > 0 && untilDusk !== share)
    jobs.push(spell(untilDusk, untilDusk < remaining ? "Work until dusk" : "Finish"));
  return jobs;
}
