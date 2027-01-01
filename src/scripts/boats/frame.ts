// How the scene is composed for each width of window. Within a shape the picture only grows and shrinks with the
// window, so its still and the live scene always agree.
//
// Lengths are in units from the lower left corner. A boat close by has a sail a quarter of a unit high.

export interface Frame {
  /** Width of the window it is composed for, which also names its stills. */
  name: number;
  /** The narrowest window that gets it, in ems. */
  from: number;
  width: number;
  height: number;
  horizon: number;
  /** Height of the sky, from the horizon to where it is darkest. */
  sky: number;
  /** Left and right ends of the course, close to us and along the shore, and the middle of the view. */
  near: [number, number];
  far: [number, number];
  middle: number;
  /** Middle of the mountains, and the scale of the land. */
  coast: [number, number];
  /** Where the sun comes up and goes down. */
  sun: [number, number];
  /** Across, and up from the horizon. */
  moon: [number, number];
  /** Middle and height of the big cloud. */
  cloud: [number, number];
  /** The sky behind the words is deep and empty: up to x, gone by x, begins at y, full at y. */
  deep: [number, number, number, number];
}

/** The coast is baked from 1.75 units west of its middle, and has to reach the left edge. */
const REACH = 1.74;

/** The words stand over the boats. The picture is taller than the band, which shows as much of the sky as its words need. */
function under(name: number, from: number, width: number, height: number, sky: number): Frame {
  return {
    name, from, width, height, sky, horizon: 0.37,
    near: [0, width], far: [0, width], middle: width / 2,
    coast: [width * 0.62, 0.7], sun: [width * 0.14, width * 0.86], moon: [width * 0.2, 0.27], cloud: [width * 0.86, 0.27],
    deep: [width + 1, width + 2, 0.37, 0.71],
  };
}

/** The words stand to the left of the boats: they end at `right`, and `gap` above the horizon. */
function beside(name: number, from: number, width: number, right: number, gap: number): Frame {
  const left = right + 0.02, mountains = width * 0.66;
  return {
    name, from, width, height: 1, sky: 0.66, horizon: 0.34,
    // Along the shore the sails are low enough to pass under the words.
    near: [left, width], far: [left * 0.55, width], middle: (left + width) / 2,
    coast: [mountains, Math.max(0.82, mountains / REACH)],
    sun: [width * 0.56, width * 0.95], moon: [width * 0.62, 0.47], cloud: [width - 0.2, 0.5],
    deep: [right - 0.12, right + 0.85, 0.34, 0.34 + gap * 0.95],
  };
}

export const FRAMES = [
  under(390, 0, 1.25, 1.4, 0.779),
  under(768, 40.01, 1.569, 1.02, 0.59),
  beside(1024, 60, 2.252, 0.947, 0.267),
  beside(1440, 75, 3.045, 1.113, 0.271),
  beside(1920, 110, 3.392, 0.906, 0.287),
  beside(2560, 140, 3.765, 0.79, 0.33),
];
