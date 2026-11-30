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

/** A scenario's calendar: the date of each numbered day and the day lengths of older builds. */
export interface Almanac {
  dates: readonly CalendarDate[];
  /** The fixed daylight older builds gave the day, used to read their saves. */
  legacyMinutes(day: number): number;
}

/** The date of a scenario day. Days past the last keep the last date. */
export const dateOf = (almanac: Almanac, day: number) =>
  almanac.dates[Math.min(almanac.dates.length, Math.max(1, day)) - 1];

/** Daylight from sunrise to sunset on a scenario day. */
export const daylightOn = (almanac: Almanac, day: number) => dayLength(dateOf(almanac, day));

/** One cold night: a single late-autumn day before the first hard frost. */
export const nightAlmanac: Almanac = {
  dates: [date(1, 11)],
  legacyMinutes: () => 360,
};

/** First harvest: six spring days in early May. */
export const harvestAlmanac: Almanac = {
  dates: [1, 2, 3, 4, 5, 6].map((day) => date(day, 5)),
  legacyMinutes: () => 360,
};

/** Market day: a June day the year after the cabin went up. */
export const marketAlmanac: Almanac = {
  dates: [date(1, 6, 1751)],
  legacyMinutes: () => 240,
};

/**
 * First winter: ten days that leap from April to the winter solstice. Days one to three are
 * spring, four and five summer, six autumn and seven to ten winter.
 */
export const winterAlmanac: Almanac = {
  dates: [
    date(20, 4),
    date(10, 5),
    date(31, 5),
    date(21, 6),
    date(25, 7),
    date(1, 10),
    date(1, 12),
    date(8, 12),
    date(15, 12),
    date(21, 12),
  ],
  // Older builds halved the six-hour day from day seven, the first winter day.
  legacyMinutes: (day) => (day >= 7 ? 180 : 360),
};
