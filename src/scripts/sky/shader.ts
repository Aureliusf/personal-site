// The scene: sky, three depths of cumulus, the coast of Asturias, the sea, and the water you drop
// into on scroll. Units are viewport heights with y up. The clouds and the coast come from baked
// atlases (scripts/sky/bake-clouds.mjs, bake-coast.mjs), the boats from a texture that fleet.ts draws.
import { BAND, LOW } from './fleet';

export const vertex = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D atlas, fleet, land;
uniform vec2 size;          // canvas size in device px
uniform float time;
uniform float scroll;       // viewport heights scrolled
uniform float heroHeight;   // hero height in viewport heights
uniform float horizonY;     // horizon at rest
uniform float cloudScale;   // height of the tower layer
uniform float cloudX;       // where the big tower stands, 0 to 1 across the screen
uniform vec2 lamp;          // sun or moon, screen position (x 0 to 1, y above the horizon)
uniform float sunUp;        // 1 sun, 0 moon
uniform float high;         // 0 light from the side, 1 from overhead
uniform vec4 moon;          // x, y above horizon, phase, visibility
uniform vec3 coast;         // the middle of the Picos: x in viewport heights, and the scale of the land
uniform float cloudFrom;   // atlas position the big clouds are drawn from
uniform vec4 shadeA, shadeB; // centre and reach of the shade behind the words
uniform vec2 shadeBy;
uniform float power, bloom, stars, cirrusAmount;
uniform vec3 zenith, mid, horizon, glow, light, ambient, shade, haze, water, ice, page;
out vec4 color;

const vec2 ATLAS = vec2(4096., 3752.);
float aspect;
vec2 lampPos;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// One tile of the atlas. uv.y runs up from the foot of the layer.
float tile(float top, float height, int pass, vec2 uv) {
  vec2 at = vec2(clamp(fract(uv.x) * 2048., .5, 2047.5) + float(pass % 2) * 2048.,
                 top + float(pass / 2) * height + clamp((1. - uv.y) * height, .5, height - .5));
  return textureLod(atlas, at / ATLAS, 0.).r;
}

// Premultiplied cloud colour. The five baked lightings are mixed by where the lamp is from here.
vec4 cloud(float top, float height, vec2 uv, vec2 p, float mist, float thin) {
  if (uv.y <= 0. || uv.y >= 1.) return vec4(0);
  float a = tile(top, height, 0, uv) * smoothstep(1., .985, uv.y);
  if (a < .004) return vec4(0);
  float left = tile(top, height, 1, uv), right = tile(top, height, 2, uv);
  float over = tile(top, height, 3, uv), back = tile(top, height, 4, uv), sky = tile(top, height, 5, uv);
  vec2 d = lampPos - p;
  float side = clamp(d.x * 2.6, -1., 1.);
  float near = exp(-dot(d, d) * 3.);
  float low = 1. - high;
  float lit = mix(right * max(side, 0.) + left * max(-side, 0.) + .3 * over, over, high * .8 + .12);
  lit = lit * lit * 1.05 + lit * .22;
  lit += back * low * (.28 + 1.7 * near) * (.75 + .25 * sunUp);
  vec3 c = light * power * lit;
  float up = uv.y;
  c += mix(shade, ambient, sky) * (.34 + .5 * sky);
  // Air between us and the cloud, thickest at its foot.
  c = mix(c, haze + glow * bloom * .25 * near, clamp(mist + .42 * exp(-up * 9.) , 0., 1.));
  a *= thin;
  return vec4(c * a, a);
}

vec3 skyAt(vec2 p, float hy, bool detail) {
  float h = max(p.y - hy, 0.);
  float t = h / (1. - horizonY);
  vec3 c = mix(horizon, mid, smoothstep(0., .4, t));
  c = mix(c, zenith, smoothstep(.16, .82, t));
  vec2 d = p - lampPos;
  float r = length(d);
  // Glow hugs the horizon when the sun is low.
  float wide = exp(-abs(d.x) * 1.5 - h * mix(5.5, 2.5, high)) * (1. - high * .8);
  c += glow * bloom * (.34 * wide + .3 * exp(-r * 4.2) + .5 * exp(-r * 13.)) * mix(.35, 1., sunUp);

  if (stars > .01 && detail) {
    vec2 g = p * 95.; vec2 i = floor(g); float s = hash(i);
    if (s > .955) {
      vec2 o = vec2(hash(i + 7.1), hash(i + 3.7)) * .6 + .2;
      float b = pow(hash(i + 1.3), 5.);
      float tw = .8 + .2 * sin(time * (1. + 2. * s) + s * 90.);
      c += mix(vec3(.75, .85, 1.), vec3(1., .88, .72), hash(i + 9.)) * smoothstep(.09 + .1 * b, .0, length(fract(g) - o)) * (.25 + 1.6 * b) * tw * stars * smoothstep(.06, .4, t);
    }
  }
  if (moon.w > .01) {
    vec2 m = (p - vec2(moon.x * aspect, hy + moon.y)) / .021; float q = length(m);
    float ph = moon.z * 6.28318;
    vec3 n = vec3(m, sqrt(max(0., 1. - q * q)));
    float lit = smoothstep(-.08, .16, dot(n, vec3(sin(ph), .12, -cos(ph))));
    float seas = .8 + .2 * noise(m * 2.3 + 4.);
    c = mix(c, vec3(1., .96, .86) * (.035 + 1.2 * lit * seas), smoothstep(1., .93, q) * moon.w);
    c += vec3(.35, .5, .8) * (.05 * exp(-q * .13) + .22 * exp(-q * .6) * step(1., q)) * moon.w;
  }

  // High ice cloud, laid flat overhead so it crowds toward the horizon.
  if (h > .015) {
    float far = .34 / (h + .16);
    vec2 uv = vec2((p.x - aspect * .5) * far * .42 + time * .0006 + .13, far * .62 + .2);
    vec2 at = vec2(clamp(fract(uv.x) * 2048., .5, 2047.5), 3240. + clamp(fract(uv.y) * 512., .5, 511.5));
    float i = textureLod(atlas, at / ATLAS, 0.).r;
    i *= smoothstep(.02, .3, t) * smoothstep(1.5, .55, t) * cirrusAmount;
    vec3 ic = ice * (.75 + .5 * exp(-r * 1.6) * sunUp);
    c = mix(c, ic, clamp(i * .8, 0., .82));
  }

  float disc = mix(smoothstep(.0225, .0195, r), exp(-r * r * 900.), smoothstep(0., .25, high)) * sunUp;
  c += (glow * 5. + 1.) * mix(1., .16, smoothstep(0., .25, high)) * disc * step(hy - .001, p.y);

  // The big clouds swing a few dozen pixels and back, so the composition always holds.
  float drift = .02 * sin(time * .018);
  // Furthest first.
  float fs = cloudScale * .235;
  vec4 k = cloud(1920., 200., vec2((p.x - aspect * .5) / (fs * 10.24) + .31 - time * .00005, (h - .001) / fs), p, .46, 1.);
  c = mix(c, k.rgb / max(k.a, .001), k.a);
  float ts = cloudScale;
  vec2 tuv = vec2((p.x - aspect * cloudX) / (ts * 3.2) + .655 - drift, (h - .024 * ts / .6) / ts);
  // Slow boil along the edges.
  if (detail && tuv.x > cloudFrom && tuv.y > 0. && tuv.y < 1.) {
    vec2 b = tuv * vec2(96., 30.);
    tuv += (vec2(noise(b + time * .045), noise(b + 40. - time * .04)) - .5) * vec2(.0022, .007) * smoothstep(.05, .25, tuv.y);
  }
  // Only the one tower: the open sky to its left belongs to the headline.
  k = tuv.x > cloudFrom ? cloud(0., 640., tuv, p, .05, 1.) : vec4(0);
  c = mix(c, k.rgb / max(k.a, .001), k.a);
  if (detail) {
    float ns = cloudScale * .3;
    k = cloud(2520., 240., vec2((p.x - aspect * .5) / (ns * 8.53) + .6 - drift * .8, (h - cloudScale * .74) / ns), p, .0, .9 * smoothstep(.85, .9, p.x / aspect) * step(1., aspect));
    c = mix(c, k.rgb / max(k.a, .001), k.a);
  }
  return c;
}

const float LAND_W = 4096. / 2.9;   // texels per view unit, see bake-coast.mjs
float ground(vec2 at, int pass) {
  float v = textureLod(land, vec2(at.x, clamp(at.y, .5, 511.5) + float(pass) * 512.) / 4096., 0.).r;
  return pass == 0 ? v : v * v;
}
vec2 landAt(vec2 p, float hy) {
  vec2 q = vec2((p.x - coast.x) / coast.y, (p.y - hy) / coast.z);
  return vec2((q.x + 1.75) * LAND_W, 512. - q.y * LAND_W);
}
float landMask(vec2 p, float hy) {
  vec2 at = landAt(p, hy);
  return at.y < 0. || at.x < 0. || at.x > 4095. ? 0. : ground(at, 0);
}

/** Cliffs, sierra and Picos, lit the way the clouds are. */
vec4 shore(vec2 p, float hy) {
  float a = landMask(p, hy);
  if (a < .004) return vec4(0);
  vec2 at = landAt(p, hy);
  float left = ground(at, 1), right = ground(at, 2), over = ground(at, 3), open = ground(at, 4);
  float far = ground(at, 5), green = ground(at, 6), tone = ground(at, 7);
  float h = (p.y - hy) / coast.z;
  vec3 rock = mix(vec3(.15, .125, .105), vec3(.86, .84, .8), smoothstep(.05, 1., tone));
  rock = mix(vec3(.42, .13, .06), rock, smoothstep(.03, .09, tone + green));
  vec3 grass = mix(vec3(.014, .038, .016), vec3(.17, .29, .055), tone);
  vec3 albedo = mix(rock, grass, green);
  vec2 d = lampPos - p;
  float side = clamp(d.x * 2., -1., 1.), near = exp(-dot(d, d) * 3.);
  float lit = mix(right * max(side, 0.) + left * max(-side, 0.) + over * .35, over * .5 + mix(left, right, side * .5 + .5) * .8, high * .75 + .1);
  // Distance flattens the Picos, so their light and shade are pushed apart first.
  lit = mix(lit, lit * lit * 1.9, smoothstep(.55, .85, far) * .75);
  vec3 c = albedo * (light * power * lit * 1.25 + mix(shade, ambient, .35 + .65 * open) * open * .95);
  // The snow and the sunlit edges carry the colour of the light furthest.
  c += light * power * smoothstep(.8, 1., tone) * (1. - green) * smoothstep(.7, .8, far) * lit * .4;
  // Moonlight has next to no colour in it.
  c = mix(c, dot(c, vec3(.3, .6, .1)) * vec3(.72, .92, 1.25), .62 * stars);
  // Air: a little over the cliffs, a lot in front of the Picos, more toward the foot of each range.
  float air = 1. - exp(-pow(far, 1.6) * (.95 - 1.1 * min(h * 2.2, .5)));
  vec3 mist = mix(haze, mid, .62 * smoothstep(.3, .9, far)) + glow * bloom * .22 * near;
  c = mix(c, mist, air);
  // Low cloud lies along the valley between the sierra and the Picos.
  if (far > .6) {
    float t = time * .004;
    float n = noise(vec2(p.x * 5. + t, h * 26. - t)) * .55 + noise(vec2(p.x * 13. - t * 2., h * 60. + 5.)) * .3 + noise(vec2(p.x * 31. + t * 3., h * 120.)) * .15;
    float bank = smoothstep(.075, .105, h) * smoothstep(.19, .11, h + (n - .5) * .09);
    vec3 fog = light * power * (.3 + .35 * smoothstep(.09, .15, h)) + ambient * .42;
    c = mix(c, fog, clamp(bank * smoothstep(.3, .62, n) * .8, 0., .8));
  }
  return vec4(c, a);
}

/** The boats' picture. mirror 0 is upright, 1 the reflection. Premultiplied, in linear light. */
vec4 boats(vec2 p, float hy, float mirror) {
  float v = (p.y - hy + (mirror > .5 ? ${BAND.toFixed(2)} : ${LOW.toFixed(2)})) / ${BAND.toFixed(2)};
  if (v < 0. || v > 1.) return vec4(0);
  vec4 t = texture(fleet, vec2(p.x / aspect, (clamp(v, .002, .998) + 1. - mirror) * .5));
  return vec4(t.rgb * t.rgb * 2., t.a);
}

vec3 scene(vec2 p, float hy, bool detail) {
  vec4 l = shore(p, hy);
  if (l.a > .995) return l.rgb;
  return mix(skyAt(p, hy, detail), l.rgb, l.a);
}

vec3 sea(vec2 p, float hy, float squash) {
  float d = (hy - p.y) / squash;           // distance down from the horizon
  float z = .055 / (d + .0035);
  vec2 w = vec2((p.x - aspect * .5) * z * 9., z * 13.);
  float fade = smoothstep(.0, .05, d);
  float px = 1. / size.y;
  // Slopes of the chop, long crests across the view.
  float t = time;
  float a = noise(w * vec2(.55, 1.) + vec2(t * .1, t * .42)) - .5;
  float b = noise(w * vec2(1.5, 2.7) + vec2(-t * .22, t * .7) + 7.) - .5;
  float e = noise(w * vec2(4.2, 7.) + vec2(t * .3, t * 1.1) + 19.) - .5;
  float slope = a * .9 + b * .6 * smoothstep(.004, .05, d) + e * .55 * smoothstep(.02, .12, d);
  vec2 r = vec2(p.x + (b * .5 + a * .5) * (.012 + d * .22), hy + d * (1.08) + slope * (.014 + d * .5));
  r.y = max(r.y, hy + .0015);
  vec3 refl = scene(r, hy, false);
  float fres = mix(mix(.42, .2, high), .93, exp(-d * mix(9., 14., high))) - slope * .34 * fade;
  // Cat's paws: patches where the breeze roughens the sea and it goes darker.
  float gust = smoothstep(.3, .72, noise(w * vec2(.09, .17) + vec2(t * .03, 3.)));
  fres *= mix(1., .74, gust * fade);
  vec3 body = water * mix(1.1, .8, gust) * (1. + slope * .7);
  vec3 c = mix(body, refl * .94, clamp(fres, 0., 1.));
  // The fleet, read back through the same ripples and drawn out toward us.
  vec4 m = boats(p + vec2((b * .55 + a * .3 + e * .35) * (.004 + d * .16), (slope + e * .5) * (.003 + d * .22)), hy, 1.);
  c = mix(c, m.rgb / max(m.a, .001), m.a * clamp(fres * .9 + .24, 0., .85)) + m.rgb * step(m.a, .001);
  // Swell breaking along the foot of the cliffs.
  float foot = landMask(vec2(p.x + slope * .004, hy + .0022), hy);
  float surf = smoothstep(.45, .75, noise(vec2(p.x * 60., t * .22)) * .7 + noise(vec2(p.x * 190., t * .5 + 4.)) * .4);
  c = mix(c, light * power * .6 + ambient * .5, foot * surf * smoothstep(.0052, .0012, d) * .8);
  // Light broken up on the water under the sun or moon.
  float lx = p.x - lampPos.x - a * .05;
  float width = .018 + d * .55;
  float path = exp(-lx * lx / (width * width));
  float spark = smoothstep(.52, .95, noise(w * vec2(2.1, 5.) + vec2(t * .5, t * 1.7)) * .55 + noise(w * vec2(5.3, 11.) - vec2(t * .7, -t * 1.3)) * .55);
  // No path on the water while the lamp is behind the land.
  float strength = mix(.35, 1., sunUp) * (1. - high * .8) * (1. - .92 * landMask(vec2(lampPos.x, max(lampPos.y, hy + .002)), hy));
  c += glow * path * (spark * 2.6 * bloom + .16 * bloom) * strength * smoothstep(0., .012, d);
  // High sun scatters sparks everywhere instead.
  c += light * high * smoothstep(.8, 1., spark) * .3 * fade;
  // The last breath of air on the horizon line.
  c = mix(c, haze, .42 * exp(-d * 60.));
  return c;
}

float web(vec2 p, float t) {
  vec2 q = p + .35 * vec2(noise(p * 1.3 + t * .11), noise(p * 1.3 + 9. - t * .13));
  float a = 1. - abs(noise(q * 2.1 + vec2(t * .08, t * .05)) * 2. - 1.);
  float b = 1. - abs(noise(q * 2.7 + vec2(-t * .07, t * .09) + 5.) * 2. - 1.);
  return pow(a * .5 + b * .5, 7.);
}

void main() {
  vec2 p = gl_FragCoord.xy / size.y;
  aspect = size.x / size.y;
  float hy = horizonY + scroll * .8;
  float surface = 1. - heroHeight + scroll;
  lampPos = vec2(lamp.x * aspect, hy + lamp.y);
  float swell = scroll > 0. ? min(scroll * 6., 1.) : 0.;
  float line = surface + swell * (.007 * sin(p.x * 5. + time * .7) + .004 * sin(p.x * 11.3 - time * 1.1) + .0022 * sin(p.x * 27. + time * 1.9));

  vec3 c;
  if (p.y > line) {
    // How much water shows now, against how much a screen shows at rest. The rest depth never nears zero,
    // even where a tall hero starts with its horizon close to the bottom edge.
    float squash = max((hy - surface) / (horizonY + .8 * max(heroHeight - 1., 0.)), .02);
    c = p.y > hy ? scene(p, hy, true) : sea(p, hy, squash);
    vec4 b = boats(p, hy, 0.);
    c = c * (1. - b.a) + b.rgb;
    // Looking down into the near water you see the bed, not the sky.
    // The time control sits here in white, so glitter is held down too.
    if (p.y < hy) {
      float up = p.y - max(line, 0.) + scroll * .4;
      c *= mix(.2, 1., smoothstep(-.01, .17, up));
      c *= mix(min(1., .13 / max(dot(c, vec3(.21, .72, .07)), .001)), 1., smoothstep(.055, .15, up));
    }
    // A long lens: corners fall off a little, more where the headline sits.
    vec2 v = (vec2(p.x, p.y - scroll) - shadeA.xy) / shadeA.zw;
    c *= 1. - shadeBy.x * exp(-dot(v, v));
    // And again behind the paragraph, where the sky pales toward the mountains.
    vec2 u = (vec2(p.x, p.y - scroll) - shadeB.xy) / shadeB.zw;
    if (dot(u, u) < 5.) c *= 1. - vec3(1.08, 1.02, .8) * shadeBy.y * exp(-pow(dot(u, u), 1.3)) * smoothstep(.0, .06, p.y - hy);
    // Dark lip where the surface bends down to the lens.
    c *= mix(1., .72, swell * smoothstep(.022, .0, p.y - line));
    // A soft edge on the surface line itself.
    c = mix(c, glow * .5 + .15, swell * .3 * smoothstep(2.5 / size.y, 0., p.y - line) * smoothstep(.0, .4, dot(horizon, vec3(.33))));
    c = c / (1. + max(c - .8, 0.) * .55);
    c = pow(max(c, 0.), vec3(1. / 2.2));
  } else {
    // Under the surface: the same dark sea, lit from above. The page's own colour is its base, so
    // the text below sits in it, and it only ever gets darker on the way down.
    float deep = line - p.y;
    float day = smoothstep(.02, .4, dot(horizon, vec3(.33)));
    vec2 q = vec2(p.x, deep) * 3.4;
    float net = web(q, time) + .5 * web(q * 1.9 + 4., time * 1.2);
    float slant = p.x + deep * .35;
    float shafts = noise(vec2(slant * 6. + time * .05, time * .06)) * noise(vec2(slant * 17., time * .09 + 4.));
    vec3 lamp = mix(page * 9., glow, .12) * mix(.3, 1., day);
    c = page * mix(.62, 1., exp(-deep * .22));
    c += lamp * net * .05 * mix(.25, 1., exp(-deep * .8));
    c += lamp * shafts * .2 * exp(-deep * 1.5);
    c += lamp * (.07 * exp(-deep * 9.) + .1 * exp(-deep * 160.));
    c = pow(min(c, vec3(1)), vec3(1. / 2.2));
  }
  c += (hash(gl_FragCoord.xy + fract(time)) - .5) / 255. * 1.6;
  color = vec4(c, 1);
}`;
