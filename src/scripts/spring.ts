// The site has two movements: MOVE for things that travel or resize, SNAP for small things under the hand.
// Both land without a visible bounce. global.css has the same two as --move and --snap.
// A damped spring you can grab mid-flight: calling to() again keeps the current velocity,
// so an interrupted animation bends instead of restarting.

const still = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => still.matches;

const STEP = 1 / 240;
const moving = new Set<Spring>();
let last = 0;

function tick(now: number) {
  // A hidden tab stops requestAnimationFrame; the cap keeps its return from exploding.
  const elapsed = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  for (const spring of moving) spring.advance(elapsed);
  if (moving.size) requestAnimationFrame(tick);
}

interface Options {
  stiffness?: number;
  damping?: number;
  /** Distance and speed under which the spring counts as settled. */
  rest?: number;
}

export const MOVE: Options = { stiffness: 210, damping: 27 };
export const SNAP: Options = { stiffness: 640, damping: 47 };

export class Spring {
  velocity = 0;
  target: number;
  private done?: () => void;
  private stiffness: number;
  private damping: number;
  private rest: number;

  constructor(
    public value: number,
    private draw: (value: number) => void,
    { stiffness = 210, damping = 27, rest = 0.1 }: Options = MOVE,
  ) {
    this.target = value;
    this.stiffness = stiffness;
    this.damping = damping;
    this.rest = rest;
  }

  to(target: number, done?: () => void) {
    this.target = target;
    this.done = done;
    if (reducedMotion()) return this.settle();
    if (!moving.size) {
      last = performance.now();
      requestAnimationFrame(tick);
    }
    moving.add(this);
  }

  jump(value: number) {
    this.target = value;
    this.done = undefined;
    this.settle();
  }

  advance(elapsed: number) {
    for (let t = 0; t < elapsed; t += STEP) {
      this.velocity += (this.stiffness * (this.target - this.value) - this.damping * this.velocity) * STEP;
      this.value += this.velocity * STEP;
    }
    if (Math.abs(this.target - this.value) < this.rest && Math.abs(this.velocity) < this.rest * 10) this.settle();
    else this.draw(this.value);
  }

  private settle() {
    moving.delete(this);
    this.value = this.target;
    this.velocity = 0;
    this.draw(this.value);
    const done = this.done;
    this.done = undefined;
    done?.();
  }
}
