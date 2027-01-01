// The kinds of boat: how each looks from above, bow to the right, and how it sails. The big ones are ships, and keep to the
// lanes. Lengths are in pixels at the size of the
// drawing and to scale with each other as far as eyes allow: a tanker is not thirty times a dinghy here. The colours are those
// that MarineTraffic gives to each class.

const hull = (d, more = '') => `<path class="hull" d="${d}"${more}/>`;
/** A ship's hull: pointed at the bow, square at the stern. */
const ship = (long, wide, bow = 9) => { const [l, w] = [long / 2, wide / 2]; return hull(`M${l} 0Q${l - bow * 0.35} ${-w * 0.8} ${l - bow} ${-w}H${-l + 2}Q${-l} ${-w} ${-l} ${-w + 2}V${w - 2}Q${-l} ${w} ${-l + 2} ${w}H${l - bow}Q${l - bow * 0.35} ${w * 0.8} ${l} 0Z`); };
const box = (x, y, w, h, kind, round = 0.4) => `<rect class="${kind}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}"/>`;

const stacks = () => {
  const kinds = ['deck', 'dark', 'light', 'deck', 'warm', 'light', 'dark', 'cool', 'deck', 'light', 'warm']; let out = '';
  for (let bay = 0; bay < 7; bay++) for (let row = 0; row < 3; row++) out += box(-18.2 + bay * 6.1, -4.55 + row * 3.1, 5.4, 2.7, kinds[(bay * 5 + row * 3 + ((bay * row) % 4)) % kinds.length], 0.2);
  return out;
};

export const kinds = {
  container: { long: 66, wide: 12.5, pace: 13, turn: 0.35, ship: true, colour: 'cargo', art: ship(66, 12.5, 11) + box(-29.5, -5, 6.6, 10, 'light') + box(-27.4, -6.6, 2, 13.2, 'light') + box(-31.6, -1.4, 1.8, 2.8, 'dark') + stacks() },
  optimist: { long: 11, wide: 7, pace: 8, turn: 2, colour: 'sail', art: hull('M5 -1.7V1.7Q1 3 -5 2.4V-2.4Q1 -3 5 -1.7Z', ' data-pale') + '<path class="canvas" d="M3.4 -0.8L-6.2 4.8Q-1.6 5.8 3.4 -0.8Z"/>' },
  cruise: { long: 60, wide: 12, pace: 16, turn: 0.38, ship: true, colour: 'people', art: ship(60, 12, 15) + '<path class="light" d="M20 0Q17 -3.8 11 -3.9H-25V3.9H11Q17 3.8 20 0Z"/>' + box(-6, -1.9, 9, 3.8, 'cool', 1.6) + box(-19, -1.7, 5, 3.4, 'deck', 0.8) + box(8, -2.6, 2, 5.2, 'dark') + Array.from({ length: 7 }, (_, k) => box(-22 + k * 5, -5.5, 3, 1.1, 'warm', 0.5) + box(-22 + k * 5, 4.4, 3, 1.1, 'warm', 0.5)).join('') },
  tug: { long: 18, wide: 9.5, pace: 12, turn: 1, colour: 'work', art: hull('M9 0Q8.6 -4.6 3.5 -4.7H-6.5Q-9 -4.6 -9 -2.4V2.4Q-9 4.6 -6.5 4.7H3.5Q8.6 4.6 9 0Z') + '<path class="rim" d="M7.4 0Q7 -3.3 3 -3.4H-6"/><path class="rim" d="M7.4 0Q7 3.3 3 3.4H-6"/>' + box(-0.6, -2.4, 5, 4.8, 'light', 1) + box(-3.6, -1.9, 1.7, 1.5, 'dark') + box(-3.6, 0.4, 1.7, 1.5, 'dark') },
  yacht: { long: 27, wide: 8.4, pace: 27, turn: 0.95, colour: 'fun', art: hull('M13.5 0Q7 -4.2 -2 -4.2H-12.6L-13.5 -3V3L-12.6 4.2H-2Q7 4.2 13.5 0Z') + '<path class="light" d="M6.4 0Q2.4 -2.9 -3 -2.9H-9V2.9H-3Q2.4 2.9 6.4 0Z"/><path class="dark" d="M4.2 0Q1.6 -2 -1.2 -2V2Q1.6 2 4.2 0Z"/>' + box(-12, -2.6, 1.8, 5.2, 'deck', 0.6) },
  tanker: { long: 64, wide: 13.5, pace: 10, turn: 0.3, ship: true, colour: 'tanker', art: ship(64, 13.5, 9) + box(-29.5, -5.4, 7, 10.8, 'light') + box(-31, -1.5, 1.6, 3, 'dark') + '<path class="rim" d="M-21 0H27M-21 -1.7H22M-21 1.7H22M3 -5.4V5.4M5 -5.4V5.4"/>' + [-16.5, -9, -1.5, 10, 17.5].map((x) => `<circle class="deck" cx="${x}" cy="-4" r="1.35"/><circle class="deck" cx="${x}" cy="4" r="1.35"/>`).join('') },
  fishing: { long: 22, wide: 8, pace: 12, turn: 0.95, colour: 'fish', art: '<path class="pole" d="M0.5 -3L-6 -11.5M0.5 3L-6 11.5"/>' + hull('M11 0Q7 -4 1 -4H-10.2V4H1Q7 4 11 0Z') + box(1.2, -2.5, 4.6, 5, 'light', 0.8) + box(-8.6, -2.5, 6.6, 5, 'deck', 0.5) + '<path class="rim" d="M-7.2 -2.3V2.3M-5.4 -2.3V2.3M-3.6 -2.3V2.3"/>' },
  pilot: { long: 16, wide: 6.6, pace: 24, turn: 1.5, colour: 'work', art: hull('M8 0Q4.6 -3.3 0 -3.3H-7.4V3.3H0Q4.6 3.3 8 0Z', ' data-pale') + box(-3.4, -2.2, 5.2, 4.4, 'full', 0.8) + '<path class="full" d="M8 0Q6 -1.9 3.6 -2.7V2.7Q6 1.9 8 0Z"/>' + box(-7.4, -3.3, 1.8, 6.6, 'full', 0.2) },
  // The five of a regatta: the sail is a part of its own, and swings.
  racer: { long: 20, wide: 11, turn: 6.5, colour: 'race', art: hull('M9.5 0Q5 3.8 0.5 3.8H-7L-5 0L-7 -3.8H0.5Q5 -3.8 9.5 0Z') + '<rect class="cockpit" x="-4" y="-2.4" width="9" height="4.8"/>', rig: '<path d="M2 0Q-5 8 -14 0L-10 -7Z"/>' },
  sail: { long: 17, wide: 7.6, pace: 10, turn: 1.1, colour: 'sail', art: hull('M9.5 0Q5 3.8 0.5 3.8H-7L-5 0L-7 -3.8H0.5Q5 -3.8 9.5 0Z') },
};

const inks = { cargo: ['#3d8b37', '#8ed488'], people: ['#3a62c4', '#8fb0ff'], tanker: ['#c43d38', '#f58a80'], work: ['#0b9a94', '#5fe0d6'], fun: ['#7a4fd0', '#bba0ff'], fish: ['#c9695a', '#ffb3a0'], sail: ['#b8329a', '#ec85d3'], race: ['#943071', '#943071'] };
/** The sails of a regatta. */
export const sails = ['#e54b34', '#008473', '#4162d6', '#b33392', '#df8600'];
/** Goes into the page itself: a style sheet that comes later has the browser go over everything again. */
export const style = `.fleet{position:absolute;inset:0;pointer-events:none}.vessel,.vessel svg{position:absolute;left:0;top:0;overflow:visible;width:1px;height:1px;fill:none}.vessel,.rig{will-change:transform}
.vessel .hull{fill:var(--c);stroke:var(--bg-primary);stroke-width:2.6;paint-order:stroke}.vessel .hull[data-pale]{fill:color-mix(in srgb,var(--c) 14%,var(--bg-primary));stroke:var(--c);stroke-width:1.2;paint-order:normal}
.vessel .deck{fill:color-mix(in srgb,var(--c) 55%,var(--bg-primary))}.vessel .light{fill:color-mix(in srgb,var(--c) 12%,var(--bg-primary))}.vessel .dark{fill:color-mix(in srgb,var(--c) 62%,var(--text-primary))}.vessel .full,.vessel .canvas{fill:var(--c)}
.vessel .warm{fill:var(--chart-warm)}.vessel .cool{fill:var(--accent)}.vessel .rim{stroke:color-mix(in srgb,var(--c) 35%,var(--bg-primary));stroke-width:.8}.vessel .pole{stroke:var(--c);stroke-width:.9}
.vessel .cockpit{fill:#fff7ed}.vessel .rig{transform-origin:0 0;fill:var(--rig);stroke:#263951;stroke-width:.65}.vessel .mark{fill:#f97316;stroke:#c2410c;stroke-width:1.1}.vessel .edge{fill:var(--bg-primary)}.vessel .top{fill:#fff}
.vessel .ripple{stroke:var(--accent);stroke-width:1.5;animation:ripple .55s ease-out both}@keyframes ripple{from{transform:scale(.2);opacity:.9}to{opacity:0}}
${Object.entries(inks).map(([k, [light, dark]]) => `.vessel[data-of=${k}]{--c:${light}}[data-theme=dark] .vessel[data-of=${k}]{--c:${dark}}`).join('')}`;

/** A drawing as an element of its own, whose middle is at its top left corner. */
const drawing = (art, name = 'vessel') => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.classList.add(name); svg.innerHTML = art; return svg; };
/** Out of sight until its first frame says where it is. */
const unseen = (one) => { one.style.opacity = 0; return one; };
export const draw = (kind) => {
  const { art, rig, colour } = kinds[kind]; let one = drawing(art, rig ? 'hulk' : 'vessel');
  if (rig) { const both = document.createElement('span'); both.className = 'vessel'; both.append(one, drawing(rig, 'rig')); one = both; }
  one.dataset.of = colour; return unseen(one);
};
/** A round racing mark, and the ring that answers a click at once. */
export const buoy = () => unseen(drawing('<circle class="edge" r="6"/><circle class="mark" r="4.1"/><circle class="top" cx="-1" cy="-1" r="1.3"/>'));
export const ripple = () => drawing('<circle class="ripple" r="13"/>');
