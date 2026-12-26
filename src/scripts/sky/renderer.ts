import { BOXES, GAPS, fragment, vertex } from './shader';
import { lookAt } from './palette';
import { BAND, EYE, createFleet, openingMoment, reach } from './fleet';
import { compose, smooth, type Box, type Composition, type Place } from './compose';

export interface Frame {
  alt: number;
  rising: boolean;
  /** Share of daylight gone, 0 at sunrise and 1 at sunset. */
  day: number;
  time: number;
  /** Which part of the way down is on screen. Without one, only the inside of the clouds is drawn. */
  place: Place | null;
  /** Screens scrolled, and how far this scene still is from its resting place. */
  roll: number;
  shift: number;
  /** Lower edge of the opening and upper edge of the coast, from the bottom of the screen. */
  seam: number;
  under: number;
  /** 0 at the top of the clouds, 1 at their base. */
  fall: number;
  /** Everything keeps to the page, for less motion. */
  still?: boolean;
  /** Linear rgb of the page, and the darkest and lightest the cloud behind its text may be. */
  page: number[];
  band: [number, number];
  moonPhase: number;
  /** Words over the sky, at rest, and how much of the bottom of the coast has text on it. */
  words?: Box[];
  foot?: number;
  /** Text inside the clouds as [left, bottom, right, top], and clearings as [middle, half height]. */
  boxes?: number[][];
  gaps?: number[][];
  /** Left and top edge, from the bottom of the screen at rest, of the text on the front clouds of the opening. */
  ledge?: [number, number];
}

/** How far past the edge the sun stands, in screen heights. Clears the disc and the bright part of its glow. */
const OUTSIDE = 0.17;
/**
 * Where the sun stands across the picture, 0 to 1 inside it. Looking south, it comes up on the left
 * and goes down on the right. The hero text hangs in the sky between the mountains and the top edge,
 * so the sun never climbs or sinks through that band where there is text. It rises just outside the
 * left edge and only moves in once it is far above the top. In the afternoon a wide picture has open
 * sky on the right and keeps its sun; a narrow one lets it down past the right edge, and it comes in
 * low, behind the cloud.
 */
export function sunAcross({ alt, rising, day, place }: Pick<Frame, 'alt' | 'rising' | 'day' | 'place'>, aspect: number) {
  const across = 0.105 + 0.86 * Math.min(1.03, Math.max(-0.03, day));
  if (place === 'strip') return across;
  const out = OUTSIDE / aspect, below = 1 - smooth(17, 30, alt);
  return rising
    ? across + (-out - across) * below
    : across + (1 + out - across) * below * smooth(5.2, 9, alt) * (1 - smooth(0.9, 1.15, aspect));
}

/** The second of the race a window of this shape opens on. */
export const openingTime = (aspect: number) => openingMoment({ aspect, wide: smooth(0.6, 1.35, aspect) });

export function createSky(canvas: HTMLCanvasElement, clouds: TexImageSource, coast: TexImageSource, deck: TexImageSource) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  function build(vertex: string, fragment: string) {
    const program = gl!.createProgram()!;
    for (const [type, source] of [[gl!.VERTEX_SHADER, vertex], [gl!.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(program, shader);
    }
    gl!.linkProgram(program);
    if (gl!.getProgramParameter(program, gl!.LINK_STATUS)) return program;
    console.warn('Sky shader failed:', gl!.getProgramInfoLog(program), ...gl!.getAttachedShaders(program)!.map((s) => gl!.getShaderInfoLog(s)));
    return null;
  }
  const program = build(vertex, fragment), drawFleet = createFleet(gl, build);
  if (!program || !drawFleet) return null;
  const blank = gl.createVertexArray();
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  for (const [unit, image] of [[gl.TEXTURE0, clouds], [gl.TEXTURE2, coast], [gl.TEXTURE3, deck]] as const) {
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
  }

  const found = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
    return found.get(name)!;
  };

  const fits = new Map<Place, { key: string; fit: Composition }>();
  function fitted({ place, words = [], foot = 0 }: Frame, aspect: number) {
    const where = place ?? 'top', key = JSON.stringify([aspect, words, foot]);
    let known = fits.get(where);
    if (!known || (place && known.key !== key)) fits.set(where, (known = { key, fit: compose(aspect, words, where, foot) }));
    return known.fit;
  }

  return {
    /** Wait for the first picture. */
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    software: () => /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(gl.RENDERER))),
    draw(frame: Frame) {
      const { width, height } = canvas;
      const aspect = width / height;
      const look = lookAt(frame.alt, frame.rising);
      const { horizon: horizonY, moon, coast, cloud, shades } = fitted(frame, aspect);
      const usesSun = frame.alt > -9;
      const lamp = [usesSun ? sunAcross(frame, aspect) : moon[0], usesSun ? 0.012 + frame.alt * 0.0165 + 0.008 * Math.max(0, frame.alt - 7) ** 1.9 : moon[1]];
      // Over the clouds the horizon hangs back while the page leaves. The coast keeps to the page, so nothing
      // slides behind its words, and what moves there is the eye: it comes down and the boats rise to meet it.
      const hy = horizonY + (frame.place === 'coast' || frame.still ? frame.shift : frame.shift * 0.3);
      const eye = EYE + (frame.still ? 0 : 5 * smooth(0, -0.75, frame.shift));
      const low = reach(eye);
      if (frame.place === 'coast' && hy > -BAND && hy - low[1] < 1) {
        // The sun stands behind this coast. Some of its light is brought round so the boats have form.
        const high = Math.tan((Math.min(70, Math.max(usesSun ? frame.alt : 35, 2)) * Math.PI) / 180);
        const across = (lamp[0] - 0.5) * 2.6, long = Math.hypot(across, high, 0.55);
        drawFleet({
          aspect, hy, wide: smooth(0.6, 1.35, aspect), time: frame.time, look, coast, eye,
          lamp: [across / long, high / long, 0.55 / long], dark: 1 - smooth(-6.5, -2, frame.alt),
        }, width, height);
      }

      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindVertexArray(blank);
      ['atlas', 'fleet', 'land', 'deck'].forEach((name, unit) => gl.uniform1i(at(name), unit));
      gl.uniform1i(at('part'), frame.place === 'coast' ? 2 : frame.place ? 0 : 1);
      gl.uniform3f(at('coast'), ...coast);
      gl.uniform2f(at('size'), width, height);
      gl.uniform2f(at('low'), ...low);
      gl.uniform2f(at('band'), ...frame.band);
      gl.uniform2f(at('ledge'), ...(frame.ledge ?? [0.12, 0.11]));
      const boxes = frame.boxes ?? [], gaps = frame.gaps ?? [];
      gl.uniform1i(at('boxCount'), Math.min(boxes.length, BOXES));
      if (boxes.length) gl.uniform4fv(at('boxes'), boxes.slice(0, BOXES).flat());
      gl.uniform2fv(at('gaps'), Array.from({ length: GAPS }, (_, i) => gaps[i] ?? [-9, 0.1]).flat());
      for (const [name, value] of Object.entries({
        time: frame.time, roll: frame.roll, pace: frame.still ? 0 : 1, seam: frame.seam, under: frame.under, shift: frame.shift,
        hy, horizonY, eye: eye / EYE, dim: frame.foot ?? 0, fall: frame.fall, cloudScale: cloud[0], cloudX: cloud[1],
        cloudFrom: cloud[2] ? -0.53 : 0.2,
        sunUp: usesSun ? Math.max(smooth(-9, -5, frame.alt), 0.001) : 0, high: usesSun ? smooth(6, 34, frame.alt) : 0.35,
        cirrusAmount: look.cirrus, power: look.power, bloom: look.bloom, stars: look.stars,
      })) gl.uniform1f(at(name), value);
      gl.uniform4fv(at('shadeA'), shades[0]);
      gl.uniform4fv(at('shadeB'), shades[1]);
      gl.uniform2fv(at('shadeBy'), shades[2]);
      gl.uniform2f(at('lamp'), lamp[0], lamp[1]);
      gl.uniform4f(at('moon'), moon[0], moon[1], frame.moonPhase, moon[2] * (1 - smooth(-12, -8, frame.alt)));
      for (const k of ['zenith', 'mid', 'horizon', 'glow', 'light', 'ambient', 'shade', 'haze', 'water', 'ice'] as const) gl.uniform3fv(at(k), look[k]);
      gl.uniform3fv(at('page'), frame.page);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
export type Sky = NonNullable<ReturnType<typeof createSky>>;
