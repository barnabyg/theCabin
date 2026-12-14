// When the wind gusts are heard. The trees bend to a gust signal that rises every few
// seconds; a recorded gust plays on one of those rises, then a lull of several seconds
// passes with only the quiet base, so the wind comes and goes instead of roaring steadily.

export type WindKind = "leaves" | "bare";

/** Recorded gusts for each wind, as named sounds: gust-leaves-1 and so on. */
export const gustRecordings = 5;
/** The signal strength, from 0 to 1, a gust must rise through to be heard. */
const rise = 0.6;
/** Seconds a recorded gust lasts, at most, before its lull begins. */
const gustSeconds = 5.5;
/** Shortest and longest lull after a gust, in seconds. */
const lull = [3, 12] as const;

/**
 * A gust timer. Call it on every tick with the page-clock seconds, the gust signal where the
 * camera looks and the wind playing; it returns the gust to play now, or nothing. Gusts are
 * dealt from a shuffled hand of every recording, so none repeats soon or twice in a row.
 */
export function windGusts(random = Math.random) {
  let quietUntil = 0;
  let last = 1;
  const hands: Record<WindKind, string[]> = { leaves: [], bare: [] };
  let previous = "";
  function deal(kind: WindKind) {
    const hand = hands[kind];
    if (!hand.length) {
      for (let i = 1; i <= gustRecordings; i++) hand.push(`gust-${kind}-${i}`);
      for (let i = hand.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [hand[i], hand[j]] = [hand[j], hand[i]];
      }
      // A new hand never opens with the gust that closed the last one.
      if (hand[hand.length - 1] === previous) hand.unshift(hand.pop() as string);
    }
    previous = hand.pop() as string;
    return previous;
  }
  return (seconds: number, strength: number, kind: WindKind) => {
    const rising = last < rise && strength >= rise;
    last = strength;
    if (!rising || seconds < quietUntil) return undefined;
    quietUntil = seconds + gustSeconds + lull[0] + random() * (lull[1] - lull[0]);
    return deal(kind);
  };
}

/** The lowest and highest level the wind's steady base drifts between, from 0 to 1. */
export const windDriftRange = [0.35, 1] as const;
/** Shortest and longest time, in seconds, the base takes to drift to its next level. */
const driftSeconds = [8, 20] as const;

/**
 * The wind's steady level over time. It glides to a new level, picked at random, over 8 to
 * 20 s, then to another: a slow, irregular breathing. Call it with page-clock seconds. It
 * never follows the swaying plants, whose regular rhythm made the wind chug.
 */
export function windDrift(random = Math.random) {
  const [low, high] = windDriftRange;
  const pick = () => low + random() * (high - low);
  let from = pick();
  let to = pick();
  let start: number | undefined;
  let length = 0;
  const next = (seconds: number) => {
    start = seconds;
    length = driftSeconds[0] + random() * (driftSeconds[1] - driftSeconds[0]);
  };
  return (seconds: number) => {
    if (start === undefined) next(seconds);
    while (seconds - (start as number) >= length) {
      const ended = (start as number) + length;
      from = to;
      to = pick();
      next(ended);
    }
    // An eased glide, so each change of level starts and ends gently.
    const t = (seconds - (start as number)) / length;
    return from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * t));
  };
}
