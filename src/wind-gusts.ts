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
