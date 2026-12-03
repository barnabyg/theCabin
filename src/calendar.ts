/** Latitude of the clearing, near the French villages of the Illinois Country, in degrees. */
export const latitude = 38.6;

export interface CalendarDate {
  year: number;
  /** From 1 for January to 12 for December. */
  month: number;
  day: number;
}

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const date = (day: number, month: number, year = 1750): CalendarDate => ({ year, month, day });

/** Day of the year, from 1 on the first of January. */
export function dayOfYear({ year, month, day }: CalendarDate) {
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86_400_000;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Minutes from sunrise to sunset at the clearing. The sun's declination follows Cooper's
 * approximation and the day runs while the sun's centre is above a flat horizon.
 */
export function dayLength(on: CalendarDate) {
  const declination = radians(23.44 * Math.sin((2 * Math.PI * (284 + dayOfYear(on))) / 365));
  const cosine = -Math.tan(radians(latitude)) * Math.tan(declination);
  const hourAngle = Math.acos(Math.min(1, Math.max(-1, cosine)));
  return Math.round(((hourAngle * 180) / Math.PI / 15) * 2 * 60);
}

/** Minutes after midnight, in local solar time with noon at 12:00. */
export const sunrise = (on: CalendarDate) => 720 - Math.round(dayLength(on) / 2);
export const sunset = (on: CalendarDate) => sunrise(on) + dayLength(on);

/** The hour, such as "2:40 pm", for minutes after midnight. */
export function clockTime(minutes: number) {
  const whole = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(whole / 60);
  const suffix = hour < 12 ? "am" : "pm";
  return `${hour % 12 || 12}:${String(whole % 60).padStart(2, "0")} ${suffix}`;
}

/** The time of day with `daylight` minutes left before sunset. */
export const timeOfDay = (on: CalendarDate, daylight: number) => sunset(on) - daylight;

export const dateLabel = ({ year, month, day }: CalendarDate) =>
  `${day} ${months[month - 1]} ${year}`;

/** The date of each numbered campaign day. */
export interface Almanac {
  dates: readonly CalendarDate[];
}

/** The date of a campaign day. Days past the last keep the last date. */
export const dateOf = (almanac: Almanac, day: number) =>
  almanac.dates[Math.min(almanac.dates.length, Math.max(1, day)) - 1];

/** Daylight from sunrise to sunset on a campaign day. */
export const daylightOn = (almanac: Almanac, day: number) => dayLength(dateOf(almanac, day));

/** The date `days` after `from`. */
export function dateAfter(from: CalendarDate, days: number): CalendarDate {
  const moved = new Date(Date.UTC(from.year, from.month - 1, from.day + days));
  return date(moved.getUTCDate(), moved.getUTCMonth() + 1, moved.getUTCFullYear());
}

/**
 * First winter's key dates. The campaign runs from 11 October 1750 through seven weeks of autumn
 * to build and provision, then a three-week December winter. The 51 autumn days hold about 521 h
 * of daylight, about a quarter more than the 385 to 410 h either route to the thaw needs, so the
 * cabin is finished only with steady work. Winter is kept to three weeks so its 21 nights need a
 * real stockpile of food, water and firewood without turning it into a long run of idle nights;
 * the thaw comes after the solstice.
 */
export const firstWinterDates = {
  start: date(11, 10),
  rain: date(15, 11),
  winter: date(1, 12),
  coldSpell: date(19, 12),
  last: date(21, 12),
};

/** The First winter day, from 1 on 11 October, that falls on `on`. */
export const firstWinterDay = (on: CalendarDate) =>
  dayOfYear(on) - dayOfYear(firstWinterDates.start) + 1;

/** First winter: every day from 11 October to 21 December 1750. */
export const winterAlmanac: Almanac = {
  dates: Array.from({ length: firstWinterDay(firstWinterDates.last) }, (_, i) =>
    dateAfter(firstWinterDates.start, i),
  ),
};
