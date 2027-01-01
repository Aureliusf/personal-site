// The working half of the miniatures in Mini.astro. Each function takes one figure and wires it up.
import { beat } from './page.mjs';
import { GATEWAY, pointOn } from '../data/mini-geometry';
import { SNAP, Spring, reducedMotion } from './spring';

const SVG = 'http://www.w3.org/2000/svg';
const wait = (ms: number) => new Promise((done) => setTimeout(done, reducedMotion() ? 0 : ms));
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Runs `frame` only while the figure is on screen and the tab is visible. */
function whileVisible(figure: Element, frame: (seconds: number) => void) {
  let visible = false;
  let running = false;
  let last = 0;
  const loop = (now: number) => {
    if (!visible || document.hidden) return void (running = false);
    frame(Math.min((now - last) / 1000, 0.1));
    last = now;
    // Thirty times a second is smooth for a dot, and every frame costs the browser a drawing of the whole figure.
    setTimeout(() => requestAnimationFrame(loop), beat(30));
  };
  const start = () => {
    if (running || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  }).observe(figure);
  document.addEventListener('visibilitychange', start);
}

/** Moves something along 0 to 1 and resolves on arrival. */
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const animate = (duration: number, draw: (t: number) => void, ease = inOut) =>
  new Promise<void>((done) => {
    if (reducedMotion()) return draw(1), done();
    const start = performance.now();
    const step = (now: number) => {
      const t = clamp((now - start) / duration);
      draw(ease(t));
      t < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });

function labels(figure: HTMLElement) {
  const table = figure.querySelector<HTMLElement>('table')!;
  const say = figure.querySelector('.say')!;
  const buttons = [...figure.querySelectorAll<HTMLElement>('[data-label]')];
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      const label = button.dataset.label!;
      buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      table.dataset.shown = label;
      say.textContent =
        label === '57'
          ? 'With the right label, all five pick the strict procedure.'
          : 'With the edit labeled article 69, three switch to the ordinary procedure without a warning.';
    }),
  );
}

function boundary(figure: HTMLElement) {
  const call = figure.querySelector<SVGCircleElement>('.call')!;
  const say = figure.querySelector('.say')!;
  const [AGENT, GATE, OPERATION, ERP] = [44, 146, 280, 436];
  let run = 0;
  const place = (x: number) => call.setAttribute('cx', x.toFixed(1));

  figure.addEventListener('click', async (event) => {
    const kind = (event.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (!kind) return;
    const id = ++run;
    const go = (from: number, to: number, ms: number) => animate(ms, (t) => id === run && place(from + (to - from) * t));
    figure.dataset.at = 'start';
    call.style.opacity = '1';
    if (kind === 'write') {
      await go(AGENT, GATE - 14, 420);
      if (id !== run) return;
      figure.dataset.at = 'stop';
      say.textContent = 'No endpoint writes, so the call has nowhere to go.';
      return;
    }
    await go(AGENT, GATE, 420);
    if (id !== run) return;
    figure.dataset.at = 'end';
    await go(GATE, OPERATION, 380);
    if (id !== run) return;
    figure.dataset.at = 'op';
    say.textContent = 'An endpoint picks an approved operation, which reads from the ERP.';
    await go(OPERATION, ERP, 420);
    if (id === run) call.style.opacity = '0';
  });
}

function match(figure: HTMLElement) {
  const button = figure.querySelector('button')!;
  const say = figure.querySelector('.say')!;
  button.addEventListener('click', () => {
    const off = figure.querySelector('.stages')!.toggleAttribute('data-off');
    button.setAttribute('aria-pressed', String(off));
    say.textContent = off
      ? 'One record differs, so there is no match and nothing moves on.'
      : 'When all three records agree, the invoice goes to a person for review.';
  });
}

function gateway(figure: HTMLElement) {
  const layer = figure.querySelector('.tokens')!;
  const timer = figure.querySelector('.timer')!;
  const fill = figure.querySelector<HTMLElement>('.fill')!;
  const say = figure.querySelector('.say')!;
  const calm = say.textContent!;
  const button = figure.querySelector<HTMLButtonElement>('[data-do=drill]')!;
  // From agent-profile.ts: SSH at 19 seconds, LiteLLM at 36, both after host boot.
  const SSH = 19;
  const LITELLM = 36;
  const SPEED = 6;

  interface Token {
    dot: SVGCircleElement;
    curve: (typeof GATEWAY.inputs)[number];
    t: number;
    speed: number;
    into: boolean;
    leaving?: boolean;
    seen: number;
  }
  let tokens: Token[] = [];
  let due = 0;
  /** Seconds shown on the drill's clock. It rests at the end, rewinds to 0, then plays. */
  let clock = LITELLM;
  let phase: 'rest' | 'rewind' | 'play' = 'rest';
  const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
  const add = (curve: Token['curve'], into: boolean, t = 0) => {
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.6');
    layer.append(dot);
    tokens.push({ dot, curve, t, speed: (into ? 0.62 : 0.5) * (0.85 + Math.random() * 0.3), into, seen: 0 });
  };

  const show = (seconds: number) => {
    timer.textContent = String(Math.floor(seconds));
    fill.style.transform = `scaleX(${seconds / LITELLM})`;
    const stage = seconds < SSH ? 'down' : seconds < LITELLM ? 'ssh' : 'up';
    if (figure.dataset.stage === stage) return;
    figure.dataset.stage = stage;
    say.textContent = {
      down: 'The host is booting. Nothing answers yet.',
      ssh: 'SSH answers at 19 seconds. LiteLLM is still starting.',
      up: 'LiteLLM is back at 36 seconds and the agents pick up again.',
    }[stage];
  };

  // Without motion the drill is three stills, and each press shows the next one.
  const next = () => (clock = clock === LITELLM ? 0 : clock === 0 ? SSH : LITELLM);
  button.addEventListener('click', () => {
    if (reducedMotion()) return show(next());
    phase = 'rewind';
    button.textContent = `Playing at ${SPEED}x`;
  });
  timer.textContent = String(LITELLM);
  if (reducedMotion()) {
    button.textContent = 'Step through the recovery drill';
    return;
  }

  layer.replaceChildren();
  GATEWAY.inputs.forEach((curve) => [0.2, 0.7].forEach((t) => add(curve, true, t + Math.random() * 0.2)));
  GATEWAY.outputs.forEach((curve) => [0.15, 0.5, 0.8].forEach((t) => add(curve, false, t + Math.random() * 0.15)));

  whileVisible(figure, (seconds) => {
    if (phase === 'rewind') {
      // Runs back from wherever it is, so pressing again halfway never jumps.
      clock = clock < 0.3 ? 0 : clock * Math.exp(-seconds * 12);
      if (!clock) phase = 'play';
      show(clock);
    } else if (phase === 'play') {
      clock = Math.min(LITELLM, clock + seconds * SPEED);
      show(clock);
      if (clock === LITELLM) {
        phase = 'rest';
        button.textContent = 'Replay the recovery drill';
        setTimeout(() => phase === 'rest' && (say.textContent = calm), 5000);
      }
    }
    const flowing = phase === 'rest';
    due -= seconds;
    if (flowing && due <= 0) {
      add(pick(GATEWAY.inputs), true);
      due = 0.1 + Math.random() * 0.08;
    }
    tokens = tokens.filter((token) => {
      token.t += token.speed * seconds;
      token.leaving ||= !flowing;
      token.seen = clamp(token.seen + (token.leaving ? -5 : 7) * seconds);
      if (token.t >= 1 || (token.leaving && !token.seen)) {
        token.dot.remove();
        // What goes into the gateway comes out towards one of the agents.
        if (token.into && flowing) setTimeout(() => phase === 'rest' && add(pick(GATEWAY.outputs), false), 90);
        return false;
      }
      const [x, y] = pointOn(token.curve, token.t);
      token.dot.setAttribute('cx', x.toFixed(1));
      token.dot.setAttribute('cy', y.toFixed(1));
      token.dot.style.opacity = token.seen.toFixed(2);
      return true;
    });
  });
}

function callback(figure: HTMLElement) {
  const [slow, fast] = figure.querySelectorAll<HTMLElement>('.lane');
  const say = figure.querySelector('.say')!;
  const slowTime = slow.querySelector('output')!;
  const slowFill = slow.querySelector<HTMLElement>('.fill')!;
  const fastFill = fast.querySelector<HTMLElement>('.fill')!;
  const WAIT = 300;
  let run = 0;
  let shown = WAIT;
  const show = (seconds: number) => {
    shown = seconds;
    slowTime.textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    slowFill.style.transform = `scaleX(${seconds / WAIT})`;
  };
  const stop = new Spring(1, (scale) => (fastFill.style.transform = `scaleX(${Math.max(0, scale)})`), { ...SNAP, rest: 0.01 });

  // Without motion the race is three stills, and each press shows the next one.
  const button = figure.querySelector('button')!;
  if (reducedMotion()) button.textContent = 'Step through a stale token';
  const step = () => {
    show(shown === WAIT ? 0 : shown === 0 ? WAIT / 2 : WAIT);
    stop.jump(shown ? 1 : 0);
    say.textContent =
      shown === 0
        ? 'The token is stale and both start at once.'
        : shown < WAIT
          ? 'One failed at once. The other is still waiting.'
          : 'One stale token held startup for five minutes.';
  };

  button.addEventListener('click', async () => {
    if (reducedMotion()) return step();
    const id = ++run;
    // Back to the start from wherever the bar is, then both lanes begin together.
    const from = shown;
    stop.to(0);
    await animate(260, (t) => id === run && show(from * (1 - t)));
    if (id !== run) return;
    stop.to(1);
    say.textContent = 'One failed at once. The other is still waiting. Shown at 60x.';
    await animate((WAIT / 60) * 1000, (t) => id === run && show(t * WAIT), (t) => t);
    if (id === run) say.textContent = 'One stale token held startup for five minutes.';
  });
}

function trace(figure: HTMLElement) {
  const spans = figure.querySelector('.spans')!;
  const button = figure.querySelector('button')!;
  const say = figure.querySelector('.say')!;
  button.addEventListener('click', () => {
    const joined = spans.toggleAttribute('data-joined');
    button.setAttribute('aria-pressed', String(joined));
    say.textContent = joined
      ? 'With a parent trace ID, subagents land inside the run that started them.'
      : 'Without it, one run shows up as three traces that nothing connects.';
  });
}

export const minis = { labels, boundary, match, gateway, callback, trace };
