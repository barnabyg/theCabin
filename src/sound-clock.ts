// The scheduler for all wilderness sound timing: crossfades, level updates and timed calls.
// It reads only the page clock (timers and `performance.now`), never the audio clock, so a
// browser test's paused clock holds every fade and call until the test advances it.

/** Run `task` once after `ms` milliseconds. Returns a function that cancels it. */
export function after(ms: number, task: () => void) {
  const id = window.setTimeout(task, ms);
  return () => window.clearTimeout(id);
}

/** Run `task` every `ms` milliseconds. Returns a function that stops it. */
export function every(ms: number, task: () => void) {
  const id = window.setInterval(task, ms);
  return () => window.clearInterval(id);
}

/**
 * Run `task` again and again at random intervals between `min` and `max` milliseconds, so
 * repeated calls never fall into a rhythm. Returns a function that stops it.
 */
export function nowAndThen(min: number, max: number, task: () => void) {
  let cancel = () => {};
  const next = () => {
    cancel = after(min + Math.random() * (max - min), () => {
      next();
      task();
    });
  };
  next();
  return () => cancel();
}

/** Page-clock seconds, for signals such as the wind gust that vary smoothly with time. */
export const pageSeconds = () => performance.now() / 1000;
