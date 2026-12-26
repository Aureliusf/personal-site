import { fragment, vertex } from './shader';
import { lookAt } from './palette';
import { createFleet, openingMoment } from './fleet';
import { compose, smooth, type Box, type Composition } from './compose';

export interface Frame {
  alt: number;
  rising: boolean;
  /** Share of daylight gone, 0 at sunrise and 1 at sunset. */
  day: number;
  time: number;
  scroll: number;
  heroHeight: number;
  /** Linear rgb of the page below the water. */
  page: number[];
  moonPhase: number;
  /** Where the page's words stand over the sky. */
  words?: Box[];
  /** A wide, shallow crop for the header of inner pages. */
  strip?: boolean;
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
export function sunAcross({ alt, rising, day, strip }: Pick<Frame, 'alt' | 'rising' | 'day' | 'strip'>, aspect: number) {
  const across = 0.105 + 0.86 * Math.min(1.03, Math.max(-0.03, day));
  if (strip) return across;
  const out = OUTSIDE / aspect, below = 1 - smooth(17, 30, alt);
  return rising
    ? across + (-out - across) * below
    : across + (1 + out - across) * below * smooth(5.2, 9, alt) * (1 - smooth(0.9, 1.15, aspect));
}

/** The second of the race a window of this shape opens on. */
export const openingTime = (aspect: number, strip = false) => openingMoment({ aspect, wide: strip ? 1 : smooth(0.6, 1.35, aspect), strip });

export function createSky(canvas: HTMLCanvasElement, clouds: TexImageSource, coast: TexImageSource) {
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
  for (const [unit, image] of [[gl.TEXTURE0, clouds], [gl.TEXTURE2, coast]] as const) {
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

  let fit: Composition, fitted = '';

  return {
    /** Wait for the first picture. */
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    software: () => /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(gl.RENDERER))),
    draw(frame: Frame) {
      const { width, height } = canvas;
      const aspect = width / height;
      const wide = frame.strip ? 1 : smooth(0.6, 1.35, aspect);
      const look = lookAt(frame.alt, frame.rising);
      const sun = smooth(-9, -5, frame.alt);
      const words = frame.words ?? [], key = JSON.stringify([aspect, words, frame.heroHeight, frame.strip]);
      if (key !== fitted) [fit, fitted] = [compose(aspect, words, frame.heroHeight, frame.strip), key];
      const { horizon: horizonY, moon, coast, cloud, shades } = fit;
      const sunX = sunAcross(frame, aspect);
      const usesSun = frame.alt > -9;

      const lamp = [usesSun ? sunX : moon[0], usesSun ? 0.012 + frame.alt * 0.0165 + 0.008 * Math.max(0, frame.alt - 7) ** 1.9 : moon[1]];
      // Boats are under water with the page long before they leave the picture.
      const hy = horizonY + frame.scroll * 0.8;
      if (hy < 1.2) {
        // The sun stands behind this coast. Some of its light is brought round so the boats have form.
        const height = Math.tan((Math.min(70, Math.max(usesSun ? frame.alt : 35, 2)) * Math.PI) / 180);
        const across = (lamp[0] - 0.5) * 2.6, long = Math.hypot(across, height, 0.55);
        drawFleet({
          aspect, hy, wide, strip: !!frame.strip, time: frame.time, look, coast,
          lamp: [across / long, height / long, 0.55 / long], dark: 1 - smooth(-6.5, -2, frame.alt),
        }, width, canvas.height);
      }

      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindVertexArray(blank);
      gl.uniform1i(at('atlas'), 0);
      gl.uniform1i(at('fleet'), 1);
      gl.uniform1i(at('land'), 2);
      gl.uniform3f(at('coast'), ...coast);
      gl.uniform2f(at('size'), width, height);
      gl.uniform1f(at('time'), frame.time);
      gl.uniform1f(at('scroll'), frame.scroll);
      gl.uniform1f(at('heroHeight'), frame.heroHeight);
      gl.uniform1f(at('horizonY'), horizonY);
      gl.uniform1f(at('cloudScale'), cloud[0]);
      gl.uniform1f(at('cloudX'), cloud[1]);
      gl.uniform1f(at('cloudFrom'), cloud[2] ? (frame.strip ? -9 : -0.53) : 0.2);
      gl.uniform4fv(at('shadeA'), shades[0]);
      gl.uniform4fv(at('shadeB'), shades[1]);
      gl.uniform2fv(at('shadeBy'), shades[2]);
      gl.uniform2f(at('lamp'), lamp[0], lamp[1]);
      gl.uniform1f(at('sunUp'), usesSun ? Math.max(sun, 0.001) : 0);
      gl.uniform1f(at('high'), usesSun ? smooth(6, 34, frame.alt) : 0.35);
      gl.uniform4f(at('moon'), moon[0], moon[1], frame.moonPhase, moon[2] * (1 - smooth(-12, -8, frame.alt)));
      gl.uniform1f(at('cirrusAmount'), look.cirrus);
      for (const k of ['power', 'bloom', 'stars'] as const) gl.uniform1f(at(k), look[k]);
      for (const k of ['zenith', 'mid', 'horizon', 'glow', 'light', 'ambient', 'shade', 'haze', 'water', 'ice'] as const) gl.uniform3fv(at(k), look[k]);
      gl.uniform3fv(at('page'), frame.page);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
export type Sky = NonNullable<ReturnType<typeof createSky>>;
