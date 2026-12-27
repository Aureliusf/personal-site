// Where the sun is over Miami. Plain JavaScript with self-contained functions, because Hour.astro also
// prints them into an inline script that runs before first paint.

/** Miami's wall clock for a given instant: minutes since midnight, day of year, offset from UTC in minutes. */
export function miamiClock(now) {
  const parts = {};
  for (const { type, value } of new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(now)) parts[type] = Number(value);
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return {
    minutes: parts.hour * 60 + parts.minute + parts.second / 60,
    day: Math.floor((wall - Date.UTC(parts.year, 0, 0)) / 864e5),
    offset: Math.round((wall - now.getTime()) / 6e4),
  };
}

/** Sun altitude in degrees and whether it is still climbing. NOAA's short formulas, good to a fraction of a degree. */
export function sunAt(minutes, day, offset) {
  const rad = Math.PI / 180;
  const g = ((2 * Math.PI) / 365) * (day - 1 + (minutes / 60 - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const lat = 25.65 * rad, lon = -80.17;
  const hour = ((minutes + eq + 4 * lon - offset) / 4 - 180) * rad;
  const alt = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hour)) / rad;
  return { alt, rising: Math.sin(hour) < 0 };
}

/** The six times of day the page knows. The live scene blends between them. */
export function momentOf(alt, rising) {
  if (alt < (rising ? -9 : -11)) return 'night';
  if (rising) return alt < 7 ? 'dawn' : alt < 26 ? 'morning' : 'noon';
  return alt > 13 ? 'noon' : alt > -2 ? 'golden' : 'dusk';
}

/** How much of the moon is lit, 0 to 1 round the cycle: 0 new, 0.5 full. */
export function moonPhase(now) {
  return ((((now.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1) + 1) % 1;
}

/** Everything the light depends on at a given instant. `day` runs from 0 at sunrise to 1 at sunset. */
export function lightAt(now) {
  const { minutes, day, offset } = miamiClock(now);
  const up = Array.from({ length: 288 }, (_, i) => i * 5).filter((m) => sunAt(m, day, offset).alt > 0);
  return { ...sunAt(minutes, day, offset), day: (minutes - up[0]) / (up.at(-1) + 5 - up[0]), moonPhase: moonPhase(now) };
}
