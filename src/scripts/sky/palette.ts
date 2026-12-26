// The colours of the sky by sun altitude. Mornings and evenings have separate keys, because
// evenings are warmer and end in a long blue hour.

const FIELDS = ['zenith', 'mid', 'horizon', 'glow', 'light', 'ambient', 'shade', 'haze', 'water', 'ice'] as const;
type Field = (typeof FIELDS)[number];

interface Key extends Record<Field, string> {
  alt: number;
  /** Strength of the direct light on the clouds. */
  power: number;
  /** Strength of the glow round the sun. */
  bloom: number;
  stars: number;
  cirrus: number;
}

const night: Key = {
  alt: -16, zenith: '#040a1a', mid: '#0a1a36', horizon: '#24405f', glow: '#8fb0dc', light: '#9dbbe6', ambient: '#1b2f52',
  shade: '#0a1428', haze: '#1b3150', water: '#06131f', ice: '#33496b', power: 0.95, bloom: 0.34, stars: 1, cirrus: 0.25,
};
const noon: Key = {
  alt: 40, zenith: '#0b4796', mid: '#2f7fc6', horizon: '#b4dcea', glow: '#fff6dd', light: '#fffaf0', ambient: '#8db4de',
  shade: '#6c8bb5', haze: '#bcdbe8', water: '#0c4f58', ice: '#ffffff', power: 1.12, bloom: 0.5, stars: 0, cirrus: 0.4,
};

const morningKeys: Key[] = [
  night,
  { alt: -7, zenith: '#0e1a44', mid: '#3a4080', horizon: '#e08d78', glow: '#ff9468', light: '#f58f86', ambient: '#565d9c',
    shade: '#2f3364', haze: '#7f6a90', water: '#1a2648', ice: '#e08a92', power: 0.4, bloom: 0.55, stars: 0.35, cirrus: 0.75 },
  { alt: 1.5, zenith: '#264a90', mid: '#6c6dab', horizon: '#ffc39c', glow: '#ffd9a2', light: '#ffbd94', ambient: '#8f9acd',
    shade: '#6a6a9e', haze: '#e6b1a8', water: '#3a5470', ice: '#ffc2b4', power: 1.08, bloom: 1, stars: 0, cirrus: 0.9 },
  { alt: 16, zenith: '#0f4891', mid: '#3580c4', horizon: '#d5e8e6', glow: '#fff0c8', light: '#fff0d6', ambient: '#8fb2de',
    shade: '#6884b1', haze: '#c9dee4', water: '#14505f', ice: '#fffaf2', power: 1.12, bloom: 0.7, stars: 0, cirrus: 0.55 },
  noon,
];
const eveningKeys: Key[] = [
  { ...night },
  { alt: -7, zenith: '#122450', mid: '#33548c', horizon: '#c9b9b4', glow: '#f0b89c', light: '#a9b4e0', ambient: '#4a659c',
    shade: '#1c2c50', haze: '#6f86ac', water: '#14304a', ice: '#8d95bd', power: 0.5, bloom: 0.45, stars: 0.16, cirrus: 0.5 },
  { alt: -1.5, zenith: '#182a62', mid: '#75558e', horizon: '#ff7f52', glow: '#ff9a5c', light: '#ff7d62', ambient: '#6163a6',
    shade: '#3a356c', haze: '#c2707c', water: '#2a2f5c', ice: '#ff8a72', power: 0.95, bloom: 1, stars: 0, cirrus: 1 },
  { alt: 4.5, zenith: '#22488a', mid: '#7073a4', horizon: '#ffb866', glow: '#ffd07c', light: '#ffb06a', ambient: '#8388bd',
    shade: '#6b5b92', haze: '#f2ab7c', water: '#314f66', ice: '#ffc890', power: 1.3, bloom: 1.1, stars: 0, cirrus: 1 },
  { alt: 15, zenith: '#134c96', mid: '#5593c4', horizon: '#f0ddba', glow: '#ffedbf', light: '#ffe6bc', ambient: '#8eaddb',
    shade: '#6d7fae', haze: '#d8d5cc', water: '#17505c', ice: '#fff2da', power: 1.18, bloom: 0.8, stars: 0, cirrus: 0.6 },
  noon,
];

/** sRGB hex to linear light. */
export function linear(hex: string): number[] {
  return [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
}

export interface Look extends Record<Field, number[]> {
  power: number;
  bloom: number;
  stars: number;
  cirrus: number;
}

export function lookAt(alt: number, rising: boolean): Look {
  const keys = rising ? morningKeys : eveningKeys;
  let i = 0;
  while (i < keys.length - 2 && alt > keys[i + 1].alt) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const t = Math.min(1, Math.max(0, (alt - a.alt) / (b.alt - a.alt)));
  const mix = (x: number, y: number) => x + (y - x) * t;
  const look = {} as Look;
  for (const field of FIELDS) {
    const [p, q] = [linear(a[field]), linear(b[field])];
    look[field] = p.map((v, k) => mix(v, q[k]));
  }
  for (const field of ['power', 'bloom', 'stars', 'cirrus'] as const) look[field] = mix(a[field], b[field]);
  return look;
}
