// The colour rules of the palette tool. PaletteHead.astro writes this function into every page as text
// and runs it before anything is painted, so it may not use anything from outside itself.
//
// A palette is written as one code, the same in the address and in storage:
//   light-dark, each being background.text.accent.panel in six-digit hex, plus "-0" when the home tint is off.
export function engine() {
  const ORIGINAL = 'fbfcfd.11161b.006c8a.f2f5f8-0e1216.e8edf2.72cbe4.151a20';
  const SHAPE = /^([0-9a-f]{6}\.){3}[0-9a-f]{6}-([0-9a-f]{6}\.){3}[0-9a-f]{6}(-0)?$/;

  /** The code in small letters, or null when anything about it is wrong. */
  const parse = (value) => (typeof value === 'string' && SHAPE.test(value.toLowerCase()) ? value.toLowerCase() : null);
  /** { light, dark, tint }, each theme being [background, text, accent, panel] with a leading #. */
  const read = (code) => {
    const [light, dark, off] = code.split('-');
    const four = (part) => part.split('.').map((hex) => `#${hex}`);
    return { light: four(light), dark: four(dark), tint: !off };
  };
  const write = ({ light, dark, tint }) => [light, dark].map((four) => four.join('.').replaceAll('#', '')).join('-') + (tint ? '' : '-0');

  // OKLab, where equal steps look equal.
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lab = (hex) => {
    const [r, g, b] = channels(hex).map(linear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const rgb = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  /** A colour by lightness, strength and hue. One the screen can't show loses strength, not its hue. */
  const hex = (L, C, h) => {
    const at = Math.min(1, Math.max(0, L));
    let out;
    for (let c = C; ; c -= 0.004) {
      const strength = Math.max(0, c);
      out = rgb([at, strength * Math.cos((h * Math.PI) / 180), strength * Math.sin((h * Math.PI) / 180)]);
      if (strength === 0 || out.every((v) => v > -0.001 && v < 1.001)) break;
    }
    return `#${out.map((v) => Math.min(1, Math.max(0, v))).map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')}`;
  };
  const polar = (value) => {
    const [L, a, b] = lab(value);
    return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
  };
  const mix = (from, to, share) => {
    const [a, b] = [lab(from), lab(to)];
    const [L, x, y] = a.map((v, i) => v + (b[i] - v) * share);
    return hex(L, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI);
  };

  const light = (value) => channels(value).map(linear).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const least = (value, grounds) => Math.min(...grounds.map((ground) => contrast(value, ground)));

  /** Every token of one theme, from its four colours. The shares are the ones the original palette has. */
  const tokens = ([bg, text, accent, panel]) => {
    const pale = light(bg) > light(text);
    const pick = (onLight, onDark) => (pale ? onLight : onDark);
    const [L, C, own] = polar(accent);
    // A grey accent has no hue to speak of, so its companions take a quiet warm set.
    const grey = C < 0.03;
    const hue = grey ? 225 : own;
    const force = grey ? 0.55 : Math.min(1.25, Math.max(0.7, C / 0.094));
    const tertiary = mix(panel, text, pick(0.045, 0.085));
    const grounds = [bg, panel, tertiary];
    /** Moves a colour towards the text colour until it can be read, or until it is the text colour. */
    const readable = (value) => {
      for (let share = 0; share < 1; share += 0.04) {
        const next = mix(value, text, share);
        if (least(next, grounds) >= 4.6) return next;
      }
      return text;
    };
    // The companions of the accent keep their distance from it around the colour wheel.
    const beside = (turn, strength, lift) => hex(L + lift, strength * force, hue + turn);
    // Its opposite also has to stand apart from the text, so it never gets as pale or as dark as that.
    const opposite = (strength, lift) => hex(pick(Math.max(0.5, L + lift), Math.min(0.77, L + lift)), strength * force, hue + 178);
    const surface = pick(mix(bg, '#ffffff', 0.75), mix(bg, text, 0.085));
    return {
      'bg-primary': bg,
      'bg-secondary': panel,
      'bg-tertiary': tertiary,
      surface,
      pill: pick(surface, mix(bg, text, 0.27)),
      'text-primary': text,
      'text-secondary': readable(mix(bg, text, pick(0.724, 0.804))),
      'text-muted': readable(mix(bg, text, pick(0.621, 0.681))),
      border: mix(bg, text, pick(0.085, 0.127)),
      'border-strong': mix(bg, text, pick(0.213, 0.321)),
      accent,
      'accent-hover': mix(accent, text, pick(0.28, 0.5)),
      'accent-soft': mix(bg, accent, pick(0.15, 0.24)),
      'accent-amber': readable(opposite(0.15, 0)),
      'chart-warm': opposite(0.155, pick(0.07, 0)),
      'chart-cool': hex(L + pick(0.08, -0.075), C * 1.15, own),
      'chart-rest': mix(bg, text, pick(0.355, 0.443)),
      'astro-code-token-constant': readable(beside(-168, 0.117, 0)),
      'astro-code-token-string': readable(beside(-68, 0.1, 0)),
      'astro-code-token-string-expression': readable(beside(-68, 0.1, 0)),
      'astro-code-token-function': readable(beside(40, 0.13, 0)),
    };
  };

  /** The lowest contrast of body text, muted text and accent links over everything they are set on. */
  const check = (four) => {
    const t = tokens(four);
    const grounds = [t['bg-primary'], t['bg-secondary'], t['bg-tertiary']];
    return { text: least(four[1], [...grounds, t['accent-soft']]), muted: least(t['text-muted'], grounds), accent: least(four[2], grounds) };
  };

  /** The style sheet for a palette. The original needs none, apart from its tint being off. */
  const css = (code) => {
    const { light: day, dark: night, tint } = read(code);
    const plain = write({ light: day, dark: night, tint: true }) === ORIGINAL;
    const wash = !tint
      ? '--wash:transparent;'
      : plain
        ? ''
        : '--wash:color-mix(in srgb,color-mix(in oklab,var(--hour,var(--accent)) 35%,var(--accent)) var(--much,15%),transparent);';
    // Shadows on a pale page are the text colour, thinned.
    const shade = (text) => `--raised:0 1px 2px ${text}24;--shadow:0 1px 2px ${text}0f,0 12px 32px -8px ${text}2e;--scrim:${text}47;`;
    const pale = (four) => light(four[0]) > light(four[1]);
    const theme = (four) => `color-scheme:${pale(four) ? 'light' : 'dark'};${pale(four) ? shade(four[1]) : '--raised:0 1px 2px #00000040;--shadow:0 1px 2px #00000066,0 16px 40px -8px #00000099;--scrim:#0000008c;'}${Object.entries(tokens(four)).map(([name, value]) => `--${name}:${value};`).join('')}`;
    if (plain) return wash && `:root:root{${wash}}`;
    return `:root:root{${theme(day)}${wash}}:root:root[data-theme=dark]{${theme(night)}}`;
  };

  return { ORIGINAL, parse, read, write, hex, polar, mix, contrast, tokens, check, css };
}
