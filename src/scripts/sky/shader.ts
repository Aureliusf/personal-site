// The scene is one long way down: the high sky over a sea of clouds, then the inside of the clouds, where
// the page's text is, then out under them to the coast of Asturias, the sea and the boats. Units are
// viewport heights with y up. The clouds and the coast come from baked atlases (scripts/sky/bake-clouds.mjs,
// bake-coast.mjs), the boats from a texture that fleet.ts draws.
import { BAND } from './fleet';

/** How many text boxes and clearings the page can hand over for one frame. */
export const BOXES = 10, GAPS = 3;

export const vertex = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D atlas, fleet, land, deck;
uniform vec2 size;          // canvas size in device px
uniform float time;
uniform int part;           // 0 over the clouds, 1 inside them, 2 under them
uniform float roll;         // viewport heights scrolled, for layers that move at their own pace
uniform float pace;         // 1 when they do, 0 when everything keeps to the page (less motion)
uniform float seam;         // where the opening ends and the cloud closes over
uniform float under;        // where the cloud ends and the coast begins
uniform float shift;        // how far this scene is from its resting place
uniform float hy;           // horizon now
uniform float horizonY;     // horizon at rest
uniform vec2 low;           // how far the pictures of the boats reach under the horizon, upright and mirrored
uniform float eye;          // height of the eye over the sea, 1 at rest
uniform float dim;          // height of the text on the water
uniform float cloudScale;   // height of the tower layer
uniform float cloudX;       // where the big tower stands, 0 to 1 across the screen
uniform vec2 lamp;          // sun or moon, screen position (x 0 to 1, y above the horizon)
uniform float sunUp;        // 1 sun, 0 moon
uniform float high;         // 0 light from the side, 1 from overhead
uniform vec4 moon;          // x, y above horizon, phase, visibility
uniform vec3 coast;         // the middle of the Picos: x in viewport heights, and the scale of the land
uniform float cloudFrom;    // atlas position the big clouds are drawn from
uniform vec4 shadeA, shadeB; // centre and reach of the shade behind the words
uniform vec2 shadeBy;
uniform vec4 boxes[${BOXES}];     // text inside the cloud: left, bottom, right, top
uniform int boxCount;
uniform vec2 gaps[${GAPS}];       // clearings: middle and half height
uniform vec2 band;          // darkest and lightest the cloud may be behind that text
uniform vec2 ledge;         // left and top edge of the text on the front clouds of the opening
uniform float fall;         // 0 at the top of the cloud, 1 at its base
uniform float power, bloom, stars, cirrusAmount;
uniform vec3 zenith, mid, horizon, glow, light, ambient, shade, haze, water, ice, page;
out vec4 color;

const vec2 ATLAS = vec2(4096., 3752.), DECK = vec2(4096., 1260.);
float aspect;
vec2 lampPos;
float bare = 0.;   // share of open sky in this pixel, over the clouds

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

// Colour of a cloud from its baked lightings, mixed by where the lamp is from here. up is the height in it, 0 to 1.
vec3 lit(vec4 l, float open, float up, vec2 p, float mist) {
  vec2 d = lampPos - p;
  float side = clamp(d.x * 2.6, -1., 1.);
  float near = exp(-dot(d, d) * 3.);
  float sun = mix(l.y * max(side, 0.) + l.x * max(-side, 0.) + .3 * l.z, l.z, high * .8 + .12);
  sun = sun * sun * 1.05 + sun * .22;
  sun += l.w * (1. - high) * (.28 + 1.7 * near) * (.75 + .25 * sunUp);
  vec3 c = light * power * sun;
  c += mix(shade, ambient, open) * (.34 + .5 * open);
  // Air between us and the cloud, thickest at its foot.
  return mix(c, haze + glow * bloom * .25 * near, clamp(mist + .42 * exp(-up * 9.), 0., 1.));
}

// Premultiplied cloud with a flat foot: towers, distant rows, scraps.
vec4 cloud(float top, float height, vec2 uv, vec2 p, float mist, float thin) {
  if (uv.y <= 0. || uv.y >= 1.) return vec4(0);
  float a = tile(top, height, 0, uv) * smoothstep(1., .985, uv.y);
  if (a < .004) return vec4(0);
  vec4 l = vec4(tile(top, height, 1, uv), tile(top, height, 2, uv), tile(top, height, 3, uv), tile(top, height, 4, uv));
  vec3 c = lit(l, tile(top, height, 5, uv), uv.y, p, mist);
  a *= thin;
  return vec4(c * a, a);
}

float deckTile(int pass, vec2 uv) {
  vec2 at = vec2(clamp(fract(uv.x) * 2048., .5, 2047.5) + float(pass % 2) * 2048., float(pass / 2) * 420. + clamp((1. - uv.y) * 420., .5, 419.5));
  return textureLod(deck, at / DECK, 0.).r;
}
vec3 billow(vec2 uv, vec2 p, float mist) {
  return lit(vec4(deckTile(1, uv), deckTile(2, uv), deckTile(3, uv), deckTile(4, uv)), deckTile(5, uv), 1., p, mist);
}

vec3 skyAt(vec2 p, bool detail) {
  float h = max(p.y - hy, 0.);
  float t = h / (1. - horizonY);
  vec3 c = mix(horizon, mid, smoothstep(0., .4, t));
  c = mix(c, zenith, smoothstep(.16, .82, t));
  // Thinner air up here: the blue goes deeper toward the top.
  if (part == 0) c *= mix(1., .72, smoothstep(.3, 1., t));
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

  return c;
}

float swing() { return .02 * sin(time * .018); }

/** The big cloud. It swings a few dozen pixels and back, so the composition always holds. */
vec4 tower(vec2 p, float foot, bool detail) {
  vec2 uv = vec2((p.x - aspect * cloudX) / (cloudScale * 3.2) + .655 - swing(), (p.y - foot) / cloudScale);
  if (uv.x < cloudFrom || uv.x > 1.22 || uv.y < 0. || uv.y > 1.) return vec4(0);
  // Slow boil along the edges.
  if (detail) {
    vec2 b = uv * vec2(96., 30.);
    uv += (vec2(noise(b + time * .045), noise(b + 40. - time * .04)) - .5) * vec2(.0022, .007) * smoothstep(.05, .25, uv.y);
  }
  return cloud(0., 640., uv, p, .05, 1.);
}

const float LAND_W = 4096. / 2.9;   // texels per view unit, see bake-coast.mjs
float ground(vec2 at, int pass) {
  float v = textureLod(land, vec2(at.x, clamp(at.y, .5, 511.5) + float(pass) * 512.) / 4096., 0.).r;
  return pass == 0 ? v : v * v;
}
// Over the clouds only the tops of the Picos show, so the land stands lower there.
float ground0() { return part == 0 ? hy - .085 * coast.z : hy; }
vec2 landAt(vec2 p) {
  vec2 q = vec2((p.x - coast.x) / coast.y, (p.y - ground0()) / coast.z);
  return vec2((q.x + 1.75) * LAND_W, 512. - q.y * LAND_W);
}
float landMask(vec2 p) {
  vec2 at = landAt(p);
  return at.y < 0. || at.x < 0. || at.x > 4095. ? 0. : ground(at, 0);
}

/** Cliffs, sierra and Picos, lit the way the clouds are. */
vec4 shore(vec2 p) {
  float a = landMask(p);
  if (a < .004) return vec4(0);
  vec2 at = landAt(p);
  float left = ground(at, 1), right = ground(at, 2), over = ground(at, 3), open = ground(at, 4);
  float far = ground(at, 5), green = ground(at, 6) * (part == 0 ? .3 : 1.), tone = ground(at, 7);
  float h = (p.y - ground0()) / coast.z;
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
vec4 boats(vec2 p, float mirror) {
  float v = (p.y - hy + (mirror > .5 ? low.y : low.x)) / ${BAND.toFixed(2)};
  if (v < 0. || v > 1.) return vec4(0);
  vec4 t = texture(fleet, vec2(p.x / aspect, (clamp(v, .002, .998) + 1. - mirror) * .5));
  // From high up a reflection can reach past its picture. It fades out before that.
  return vec4(t.rgb * t.rgb * 2., t.a) * mix(1., smoothstep(0., .1, v), mirror);
}

/** Everything over the sea, at the coast. */
vec3 scene(vec2 p, bool detail) {
  vec4 l = shore(p);
  if (l.a > .995) return l.rgb;
  vec3 c = skyAt(p, detail);
  float h = p.y - hy, fs = cloudScale * .235;
  vec4 k = cloud(1920., 200., vec2((p.x - aspect * .5) / (fs * 10.24) + .31 - time * .00005, (h - .001) / fs), p, .46, 1.);
  c = c * (1. - k.a) + k.rgb;
  k = tower(p, hy + .04 * cloudScale, detail);
  c = c * (1. - k.a) + k.rgb;
  if (detail) {
    float ns = cloudScale * .3;
    k = cloud(2520., 240., vec2((p.x - aspect * .5) / (ns * 8.53) + .6 - swing() * .8, (h - cloudScale * .74) / ns), p, .0, .9 * smoothstep(.85, .9, p.x / aspect) * step(1., aspect));
    c = c * (1. - k.a) + k.rgb;
  }
  return mix(c, l.rgb, l.a);
}

vec3 sea(vec2 p) {
  float d = hy - p.y;                      // distance down from the horizon
  float z = .055 * eye / (d + .0035 * eye);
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
  vec3 refl = scene(r, false);
  float fres = mix(mix(.42, .2, high), .93, exp(-d * mix(9., 14., high))) - slope * .34 * fade;
  // Cat's paws: patches where the breeze roughens the sea and it goes darker.
  float gust = smoothstep(.3, .72, noise(w * vec2(.09, .17) + vec2(t * .03, 3.)));
  fres *= mix(1., .74, gust * fade);
  vec3 body = water * mix(1.1, .8, gust) * (1. + slope * .7);
  vec3 c = mix(body, refl * .94, clamp(fres, 0., 1.));
  // The fleet, read back through the same ripples and drawn out toward us.
  vec4 m = boats(p + vec2((b * .55 + a * .3 + e * .35) * (.004 + d * .16), (slope + e * .5) * (.003 + d * .22)), 1.);
  c = mix(c, m.rgb / max(m.a, .001), m.a * clamp(fres * .9 + .24, 0., .85)) + m.rgb * step(m.a, .001);
  // Swell breaking along the foot of the cliffs.
  float foot = landMask(vec2(p.x + slope * .004, hy + .0022));
  float surf = smoothstep(.45, .75, noise(vec2(p.x * 60., t * .22)) * .7 + noise(vec2(p.x * 190., t * .5 + 4.)) * .4);
  c = mix(c, light * power * .6 + ambient * .5, foot * surf * smoothstep(.0052, .0012, d) * .8);
  // Light broken up on the water under the sun or moon.
  float lx = p.x - lampPos.x - a * .05;
  float width = .018 + d * .55;
  float path = exp(-lx * lx / (width * width));
  float spark = smoothstep(.52, .95, noise(w * vec2(2.1, 5.) + vec2(t * .5, t * 1.7)) * .55 + noise(w * vec2(5.3, 11.) - vec2(t * .7, -t * 1.3)) * .55);
  // No path on the water while the lamp is behind the land.
  float strength = mix(.35, 1., sunUp) * (1. - high * .8) * (1. - .92 * landMask(vec2(lampPos.x, max(lampPos.y, hy + .002))));
  c += glow * path * (spark * 2.6 * bloom + .16 * bloom) * strength * smoothstep(0., .012, d);
  // High sun scatters sparks everywhere instead.
  c += light * high * smoothstep(.8, 1., spark) * .3 * fade;
  // The last breath of air on the horizon line.
  c = mix(c, haze, .42 * exp(-d * 60.));
  return c;
}

// ---- Over the clouds ------------------------------------------------------------------------

/** Fog keeps the brightness of the page, so ink reads on it, and takes half its colour from the hour. */
vec3 fogAt(float bright) {
  const vec3 LUM = vec3(.2126, .7152, .0722);
  return mix(page, min(haze * dot(page, LUM) / dot(haze, LUM), 1.05), mix(.6, .25, high)) * bright;
}

/** One rank of the sea of clouds: where its foot is at rest from the horizon, its height, its pace and the air in front. */
vec4 rank(vec2 p, float foot, float tall, float speed, float mist, float along) {
  float y = p.y - (horizonY + foot + roll * mix(1., speed, pace));
  vec2 uv = vec2((p.x - aspect * .5) / (tall * 4.876) + along + time * .00006 / tall, y / tall);
  if (uv.y >= 1.) return vec4(0);
  float a = uv.y < .3 ? 1. : deckTile(0, uv);
  if (a < .004) return vec4(0);
  // The hollows between two ranks fill with bright mist.
  vec3 fog = fogAt(1.);
  float deep = smoothstep(.42, .02, uv.y);
  vec3 c = deep > .99 ? fog : mix(billow(uv, p, mist), fog, deep);
  return vec4(c * a, a);
}

vec3 above(vec2 p) {
  // Nearest first, and stop where nothing behind can show.
  vec3 c = vec3(0);
  float left = 1.;
  vec4 k;
  #define LAY(x) k = x; c += k.rgb * left; left *= 1. - k.a; if (left < .01) return c;
  // The text at the foot of the opening always has the tall end of the front rank under it.
  // Its lowest dip there is at .56 of its height, and that stays over the text.
  LAY(rank(p, -.6 + max(0., ledge.y + .05 + .6 - .56 * .6 - horizonY), .6, 1., .0, .932 - (ledge.x - aspect * .5) / 2.926))
  LAY(rank(p, -.4, .4, .82, .04, .62))
  LAY(rank(p, -.19, .235, .62, .13, .27))
  LAY(tower(p, hy - .11, true))
  LAY(rank(p, -.09, .13, .45, .3, .8))
  float fs = .075;
  LAY(cloud(1920., 200., vec2((p.x - aspect * .5) / (fs * 10.24) + .31 - time * .00005, (p.y - hy + .02) / fs), p, .5, 1.))
  k = shore(p);
  // The far peaks stand in more air than from the shore.
  k.rgb = mix(k.rgb, mix(haze, mid, .4), .08);
  k.rgb = mix(k.rgb, haze, smoothstep(.055, -.01, p.y - hy));
  c += k.rgb * k.a * left; left *= 1. - k.a;
  if (left < .01) return c;
  vec3 s = skyAt(p, true);
  // The far edge of the cloud melts into the horizon.
  s = mix(s, haze, .75 * exp(-max(p.y - hy, 0.) * 26.));
  bare = left;
  return c + s * left;
}

// ---- Inside the clouds ----------------------------------------------------------------------

/** Rows of cloud, one under the other, that never end. Each layer has a height and a pace of its own. */
vec4 wall(vec2 p, float tall, float speed, float mist, float seed) {
  float y = -(p.y - roll * mix(1., speed, pace)) / tall + seed;
  float row = floor(y), up = 1. - (y - row);
  float r = hash(vec2(row, seed * 7.3)), flip = r > .5 ? 1. : -1.;
  vec2 uv = vec2(flip * (p.x - aspect * .5) / (tall * 4.876) + r * 7. + time * .0001 / tall, up);
  float a = deckTile(0, uv);
  if (a < .004) return vec4(0);
  a *= smoothstep(.0, .42, up);
  return vec4(billow(uv, p, mist) * a, a);
}

vec3 inside(vec2 p) {
  float gap = 0., rise = 0.;
  for (int i = 0; i < ${GAPS}; i++) {
    float t = (p.y - gaps[i].x) / gaps[i].y, g = smoothstep(1., .35, abs(t));
    if (g > gap) { gap = g; rise = t; }
  }
  // The lamp is out of sight overhead. Low suns still colour one side.
  vec2 kept = lampPos;
  lampPos = vec2(lamp.x * aspect, 1.15);
  vec3 fog = fogAt(mix(1.02, .86, fall));
  // Between two layers the sky is deep above and pale along the tops of the next one.
  vec3 air = mix(mix(zenith, mid, .6), mix(mid, horizon, .6), smoothstep(.35, -.75, rise));
  float dull = mix(1.04, .8, fall), veil = (1. - gap) * .3, k = mix(.72, 1., smoothstep(.6, 1.35, aspect));
  // Nearest first. Scraps go by close to us, faster than the page.
  float ns = .5 * k, y = (p.y - roll * mix(1., 1.4, pace)) / (ns * 2.3) + .4, row = floor(y), r = hash(vec2(row, 3.1));
  vec4 w = cloud(2520., 240., vec2((p.x - aspect * .5) / (ns * 8.53) + r * 5. + time * .0006, (y - row) * 2.3), p, 0., .85);
  vec3 c = w.rgb * dull;
  float left = 1. - w.a;
  w = wall(p, .92 * k, .78, .08 + veil * .7, .8);
  c += w.rgb * dull * left;
  left *= 1. - w.a;
  // The far wall only where it shows.
  if (left > .01) {
    w = wall(p, .52 * k, .42, .34 + veil, .3);
    vec3 far = mix(fog, air, gap) * (1. - w.a) + w.rgb * dull;
    c += mix(far, fog, .12 + .1 * (1. - gap)) * left;
  }
  lampPos = kept;
  return c;
}

/** Behind text the cloud keeps its shape but stays inside the band where that text reads well. */
vec3 calm(vec3 c, vec2 p, float cloud) {
  if (boxCount == 0) return c;
  // Inside the cloud it lets go slowly and unevenly, the way cloud thins, so no edge of a box ever shows.
  float reach = mix(.17, .42, cloud), near = 0.;
  vec2 q = vec2(p.x, p.y - roll) * 3.1;
  float wander = (noise(q) * .65 + noise(q * 2.7 + 5.) * .35 - .3) * .22 * cloud;
  for (int i = 0; i < boxCount; i++) {
    vec2 d = max(vec2(0), max(boxes[i].xy - p, p - boxes[i].zw));
    float far = length(d);
    near = max(near, smoothstep(reach, .035, far + wander * smoothstep(.02, .14, far)));
  }
  // Text up here stands on cloud. The open sky beside it stays as it is.
  near *= 1. - bare;
  if (near <= 0.) return c;
  c = min(c, 1.);
  float l = max(dot(c, vec3(.2126, .7152, .0722)), .002);
  float to = band.y > .5 ? mix(band.x, band.y, smoothstep(.0, .95, l)) : band.y * l / (l + .11);
  // Its colour goes halfway to the page's, or lifting a deep blue sky this far would leave it lilac.
  vec3 k = to * mix(c / l, page / dot(page, vec3(.2126, .7152, .0722)), .6);
  return mix(c, mix(min(k, 1.), page, .15), near);
}

// ---- Under the clouds -----------------------------------------------------------------------

vec3 shorn(vec3 c, vec2 p) {
  // On a very wide screen the same cloud is drawn larger rather than twice.
  float big = max(1., aspect / 2.05);
  float down = under - p.y, gone = shift * pace;   // screens under the cloud's foot
  if (down > 1.1) return c;
  // The air right under a cloud is thick and pale. It clears before the first words.
  c = mix(c, mix(mid, haze, .5), .72 * smoothstep(.62, -.1, down));
  // Rags of the base, each rank flat footed and in its own shade: one further off, then the one we came through.
  float ragged = .09 * (noise(vec2(p.x * 2.3, 4.)) - .5) + .035 * (noise(vec2(p.x * 9., 7. + time * .02)) - .5);
  vec2 q = vec2((p.x - aspect * .5) / (1.5 * big) + .1 + time * .0001, (down + .1 * gone - .13 + ragged * .5) / (-.46 * big));
  vec4 k = cloud(0., 640., q, p, .42, 1.);
  c = c * (1. - k.a) + k.rgb * .92;
  k = cloud(2520., 240., vec2((p.x - aspect * .5) / 3.1 + .37 + time * .0003, (p.y - under - .12 * gone + .34) / .3), p, .0, .85);
  c = c * (1. - k.a) + k.rgb * .88;
  q = vec2((p.x - aspect * .5) / (2.05 * big) + .43 + time * .0002, (.02 + ragged - down) / (.64 * big));
  k = cloud(0., 640., q, p, .08, smoothstep(.02, .16, q.y));
  return c * (1. - k.a) + k.rgb * mix(.66, .95, smoothstep(.0, .5, q.y));
}

void main() {
  vec2 p = gl_FragCoord.xy / size.y;
  aspect = size.x / size.y;
  lampPos = vec2(lamp.x * aspect, hy + lamp.y);
  vec3 c;
  // How much cloud we are in here.
  float in_ = part == 1 ? 1. : part == 0 ? smoothstep(.02, -.3, p.y - seam)
    : smoothstep(.06, .34, p.y - under + (noise(vec2(p.x * 3.1, 2.)) - .5) * .22 + (noise(p * 9. + time * .03) - .5) * .08);
  if (in_ < .999) {
    if (part == 0) c = above(p);
    else {
      c = p.y > hy ? scene(p, true) : sea(p);
      vec4 b = boats(p, 0.);
      c = c * (1. - b.a) + b.rgb;
      // Looking down into the near water you see the bed, not the sky. White text sits here, so glitter is held down too.
      if (p.y < hy) {
        float up = p.y - shift - dim;
        c *= mix(.3, 1., smoothstep(-.1, .1, up));
        c *= mix(min(1., .13 / max(dot(c, vec3(.21, .72, .07)), .001)), 1., smoothstep(-.02, .07, up));
      }
      c = shorn(c, p);
    }
    // The sky falls off a little, more where the words sit.
    vec2 v = (vec2(p.x, p.y - shift) - shadeA.xy) / shadeA.zw;
    float keep = part == 0 ? smoothstep(-.3, .0, p.y - hy) : 1.;
    c *= 1. - shadeBy.x * exp(-dot(v, v)) * keep;
    // And again behind the paragraph, where the sky pales toward the mountains.
    vec2 u = (vec2(p.x, p.y - shift) - shadeB.xy) / shadeB.zw;
    if (dot(u, u) < 5.) c *= 1. - vec3(1.08, 1.02, .8) * shadeBy.y * exp(-pow(dot(u, u), 1.3)) * smoothstep(-.06, .06, p.y - hy) * keep;
  }
  if (in_ > .001) c = mix(c, inside(p), in_);
  bare *= 1. - in_;
  c = c / (1. + max(c - .8, 0.) * .55);
  c = calm(c, p, in_);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy + fract(time)) - .5) / 255. * 1.6;
  color = vec4(c, 1);
}`;
