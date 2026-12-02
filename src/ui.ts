export function element(id: string) {
  const el = document.getElementById(id);
  if (!el) throw Error(`Missing element ${id}`);
  return el;
}
/** Ask before spending the daylight set aside for the return to shelter. */
export function confirmDaylight(action: string, risk: string): Promise<boolean> {
  const dialog = element("dusk-dialog") as HTMLDialogElement;
  element("dusk-action").textContent = action;
  element("dusk-risk").textContent = risk;
  // Escape closes the form without setting a new return value.
  dialog.returnValue = "cancel";
  // Keep movement, placement and camera shortcuts out of the modal.
  dialog.onkeydown = (event) => event.stopPropagation();
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "continue"), {
      once: true,
    });
  });
}

export function paragraph(parent: HTMLElement, content: string) {
  const p = document.createElement("p");
  p.textContent = content;
  parent.append(p);
}
export function heading(parent: HTMLElement, content: string) {
  const h = document.createElement("h2");
  h.textContent = content;
  parent.append(h);
}

/** Visible layout of an action button. The full label always stays its accessible name. */
export interface ActionParts {
  /** Short visible verb phrase. Defaults to the label without its trailing cost. */
  verb?: string;
  /** Cost shown as a separate chip, such as "13 min". */
  chip?: string;
  /** Secondary detail shown on a second line. */
  detail?: string;
  /** Why the action is unavailable. Shown and described only while disabled. */
  reason?: string;
}

const trailingCost = /^\d+ (min|hours?|coins?)$/;
let reasonCount = 0;

function span(className: string, content: string, tag = "span") {
  const s = document.createElement(tag);
  s.className = className;
  s.textContent = content;
  return s;
}

/** Why an action that costs `minutes` cannot start with `daylight` minutes left. */
export function needsTime(minutes: number, daylight: number) {
  return minutes > daylight ? `Needs ${minutes} min, ${daylight} left` : undefined;
}

/**
 * Lays out an action button as a verb phrase, a cost chip, an optional detail
 * line and an optional disabled reason. Hidden separators keep the text content
 * equal to the label for simple actions, and aria-label keeps the full label as
 * the accessible name.
 */
export function setAction(b: HTMLButtonElement, label: string, parts: ActionParts = {}) {
  const segments = label.split(" · ");
  const last = segments.at(-1) ?? "";
  const derived =
    parts.chip === undefined && segments.length > 1 && trailingCost.test(last)
      ? { verb: segments.slice(0, -1).join(" · "), chip: last }
      : { verb: label, chip: parts.chip };
  const verb = parts.verb ?? derived.verb;
  const chip = derived.chip;
  const reason = b.disabled ? parts.reason : undefined;
  b.removeAttribute("aria-describedby");
  b.removeAttribute("title");
  if (!chip && !parts.detail && !reason && verb === label) {
    b.removeAttribute("aria-label");
    b.textContent = label;
    return b;
  }
  const line = span("action-line", "");
  line.append(span("action-verb", verb));
  if (chip) line.append(span("action-sep", " · "), span("action-chip", chip, "small"));
  b.replaceChildren(line);
  if (parts.detail)
    b.append(span("action-sep", " · "), span("action-detail", parts.detail, "small"));
  if (reason) {
    const note = span("action-reason", reason, "small");
    note.id = `action-reason-${++reasonCount}`;
    b.append(note);
    b.setAttribute("aria-describedby", note.id);
    b.title = reason;
  }
  b.setAttribute("aria-label", label);
  return b;
}

export function button(
  parent: HTMLElement,
  label: string,
  click: () => void,
  disabled = false,
  parts: ActionParts = {},
) {
  const b = document.createElement("button");
  b.type = "button";
  b.disabled = disabled;
  setAction(b, label, parts);
  b.onclick = click;
  parent.append(b);
  return b;
}

/** Why a job is unavailable, preferring its own reason over a short day. */
export function jobReason(
  job: { minutes: number; enabled?: boolean; reason?: string },
  daylight: number,
) {
  return job.enabled === false ? job.reason : needsTime(job.minutes, daylight);
}

/** Show a status toast over the map. The text stays in the live region for screen readers. */
export function showMessage(text: string) {
  const toast = element("message");
  if (toast.textContent === text) return;
  toast.textContent = text;
  toast.classList.remove("show");
  if (!text) return;
  // Restart the fade when the same toast shows a new message.
  void toast.offsetWidth;
  toast.classList.add("show");
}
