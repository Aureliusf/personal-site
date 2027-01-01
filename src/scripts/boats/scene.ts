// Draws one moment of the scene into a canvas. The look comes from the height of the sun, everything
// else from the time and the shape of the picture.
import { fragment, vertex } from './shader';
import { lookAt } from './palette';
import { createFleet } from './fleet';
import type { Frame } from './frame';

export interface Moment {
  /** Height of the sun in degrees, and whether it is still climbing. */
  alt: number;
  rising: boolean;
  /** Share of daylight gone, 0 at sunrise and 1 at sunset. */
  day: number;
  /** Seconds into the race. */
  time: number;
  /** 0 new, 0.5 full. */
  moonPhase: number;
}

const FIELDS = ['zenith', 'mid', 'horizon', 'glow', 'light', 'ambient', 'shade', 'haze', 'water', 'ice'] as const;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The second of the race that both the still and the live picture open on. */
export const OPENING = 0;

export function createScene(canvas: HTMLCanvasElement, clouds: TexImageSource, coast: TexImageSource) {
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
    return gl!.getProgramParameter(program, gl!.LINK_STATUS) ? program : null;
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

  return {
    /** Wait for the picture. */
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    /** Chrome names the renderer only through the extension, Firefox only without it. */
    software: () => /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))),
    draw({ alt, rising, day, time, moonPhase }: Moment, frame: Frame) {
      const { width, height } = canvas;
      const unit = width / frame.width, look = lookAt(alt, rising), usesSun = alt > -9;
      const { coast, horizon, moon, sun } = frame;
      // Looking south, the sun comes up on the left and goes down on the right.
      const lamp = usesSun
        ? [sun[0] + (sun[1] - sun[0]) * Math.min(1.03, Math.max(-0.03, day)), 0.012 + alt * 0.0165 + 0.008 * Math.max(0, alt - 7) ** 1.9]
        : moon;
      // The sun stands behind this coast. Some of its light is brought round so the boats have form.
      const rise = Math.tan((Math.min(70, Math.max(usesSun ? alt : 35, 2)) * Math.PI) / 180);
      const across = ((lamp[0] - sun[0]) / (sun[1] - sun[0]) - 0.46) * 2.24, long = Math.hypot(across, rise, 0.55);
      drawFleet({
        frame, time, look,
        lamp: [across / long, rise / long, 0.55 / long], dark: 1 - smooth(-6.5, -2, alt),
      }, width, unit);

      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindVertexArray(blank);
      gl.uniform1i(at('atlas'), 0);
      gl.uniform1i(at('fleet'), 1);
      gl.uniform1i(at('land'), 2);
      gl.uniform2f(at('coast'), ...coast);
      gl.uniform2f(at('size'), width, height);
      gl.uniform1f(at('time'), time);
      gl.uniform1f(at('unit'), unit);
      gl.uniform1f(at('horizonY'), horizon);
      gl.uniform1f(at('sky'), frame.sky);
      gl.uniform1f(at('cloudX'), frame.cloud[0]);
      gl.uniform1f(at('cloudScale'), frame.cloud[1]);
      gl.uniform4f(at('deep'), ...frame.deep);
      gl.uniform2f(at('lamp'), lamp[0], lamp[1]);
      gl.uniform1f(at('sunUp'), usesSun ? Math.max(smooth(-9, -5, alt), 0.001) : 0);
      gl.uniform1f(at('high'), usesSun ? smooth(6, 34, alt) : 0.35);
      gl.uniform4f(at('moon'), moon[0], moon[1], moonPhase, 1 - smooth(-12, -8, alt));
      gl.uniform1f(at('cirrusAmount'), look.cirrus);
      for (const k of ['power', 'bloom', 'stars'] as const) gl.uniform1f(at(k), look[k]);
      for (const k of FIELDS) gl.uniform3fv(at(k), look[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

export type Scene = NonNullable<ReturnType<typeof createScene>>;
