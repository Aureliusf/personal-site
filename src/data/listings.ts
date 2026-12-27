// The code on the home page. Every line is copied from a public repo at the commit in `url`, with
// its real line number. `runs` lists the lines that execute in each case, in order.
// To change an excerpt, copy it again from the file. Do not edit the text here.

type Line = readonly [number: number, text: string] | null;

interface Case {
  id: string;
  name: string;
  runs: readonly number[];
  /** The line where this case parts from the others. It is shaded, and what runs after it follows. */
  decides: number;
  /** Not a step of the program: the theorem that proves the outcome. It gets a tick, not a dot. */
  proof?: number;
  say: string;
  /** The test in the same repo that covers this case. */
  test?: string;
}

export interface Listing {
  id: string;
  name: string;
  title: string;
  /** What to do with it, in one line. */
  hint: string;
  language: string;
  repo: string;
  file: string;
  url: string;
  /** The post about it, linked before the source. */
  post?: string;
  /** Spaces per level of indentation in the source. */
  unit: number;
  /** null marks lines left out. */
  lines: readonly Line[];
  cases: readonly Case[];
}

export const listings: readonly Listing[] = [
  {
    id: 'cua',
    name: 'Cua',
    title: 'Don’t take a screenshot to measure a window',
    hint: 'Cua merged this in their own PR. Pick a window, and the shaded line decides it.',
    language: 'Rust',
    repo: 'my PR to Cua',
    file: 'platform-macos/src/capture.rs',
    url: 'https://github.com/Aureliusf/cua/blob/899cb0d0eaec6354857d49287b9f38a36b66cf14/libs/cua-driver/rust/crates/platform-macos/src/capture.rs#L1707-L1753',
    post: '/posts/cua-window-size/',
    unit: 4,
    lines: [
      [1707, "let certain = crate::input::skylight::query_window_parent(window.window_id) == Some(None)"],
      null,
      [1709, "    && !crate::windows::is_open_save_panel(window)"],
      null,
      [1712, "certain.then_some(size)"],
      null,
      [1732, "let (index, _) = select_display_crop("],
      null,
      [1738, ")?;"],
      null,
      [1747, "let scale = f64::from(known_scale(displays[index].display_id)?);"],
      [1748, "if scale != 1.0 && scale != 2.0 {"],
      [1749, "    return None;"],
      [1750, "}"],
      [1751, "let width = rounded_pixel_dim(bounds.width * scale, \"width\").ok()?;"],
      [1752, "let height = rounded_pixel_dim(bounds.height * scale, \"height\").ok()?;"],
      [1753, "Some(((width, height), scale))"],
    ],
    cases: [
      {
        id: 'ordinary',
        name: 'Ordinary window',
        runs: [1732, 1738, 1747, 1748, 1751, 1752, 1753, 1707, 1709, 1712],
        decides: 1712,
        say: 'Bounds times the display’s scale gives its size. My median click went from 47.8 ms to 21.0 ms.',
        test: 'computed_frame_uses_the_scale_of_the_display_holding_the_window',
      },
      {
        id: 'across',
        name: 'Across two displays',
        runs: [1732, 1738],
        decides: 1732,
        say: 'No single display holds the whole window, so Cua takes the screenshot.',
        test: 'windows_whose_capture_size_is_uncertain_are_left_to_the_capture',
      },
      {
        id: 'dialog',
        name: 'Open dialog',
        runs: [1732, 1738, 1747, 1748, 1751, 1752, 1753, 1707, 1709, 1712],
        decides: 1709,
        say: 'A capture of a dialog may not match its bounds, so Cua takes the screenshot.',
        test: 'a_window_the_panel_service_shadows_is_an_open_save_panel',
      },
    ],
  },
  {
    id: 'agents',
    name: 'Agent tracing',
    title: 'Tracing should never take an agent down with it',
    hint: 'Pick a case. The shaded line decides it.',
    language: 'Python',
    repo: 'my hermes-agent fork',
    file: 'agent/observability.py',
    url: 'https://github.com/Aureliusf/hermes-agent/blob/d4f728440ee7d1ce2b71311f1e5b6d038c1fe669/agent/observability.py#L88-L115',
    unit: 4,
    lines: [
      [88, "if not _is_langfuse_enabled():"],
      [89, "    return func(*f_args, **f_kwargs)"],
      [90, ""],
      [91, "if decorate_failed:"],
      [92, "    return func(*f_args, **f_kwargs)"],
      [93, ""],
      [94, "if decorated_func is None:"],
      [95, "    with decorate_lock:"],
      [96, "        if decorated_func is None and not decorate_failed:"],
      [97, "            try:"],
      [98, "                decorated = langfuse_observe("],
      [99, "                    name=name,"],
      [100, "                    as_type=as_type,"],
      [101, "                    **kwargs,"],
      [102, "                )(func)"],
      [103, "                decorated_func = cast(Callable[P, R], decorated)"],
      [104, "            except Exception:"],
      [105, "                decorate_failed = True"],
      [106, "                logging.getLogger(__name__).warning("],
      [107, "                    \"Langfuse observe decorator failed to initialize; proceeding without observation.\","],
      [108, "                    exc_info=True,"],
      [109, "                )"],
      [110, "                return func(*f_args, **f_kwargs)"],
      [111, ""],
      [112, "if decorated_func is None:"],
      [113, "    return func(*f_args, **f_kwargs)"],
      [114, ""],
      [115, "return decorated_func(*f_args, **f_kwargs)"],
    ],
    cases: [
      {
        id: 'first',
        name: 'First call',
        runs: [88, 91, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 112, 115],
        decides: 96,
        say: 'Wraps the function once, under a lock, and keeps the wrapped version for every later call.',
        test: 'test_observe_decorates_once_and_preserves_call',
      },
      {
        id: 'threads',
        name: 'Two threads',
        runs: [88, 91, 94, 95, 96, 112, 115],
        decides: 96,
        say: 'The second thread waits for the lock, checks again, and finds the work already done.',
        test: 'test_observe_thread_safe_single_decoration',
      },
      {
        id: 'fails',
        name: 'Tracing fails',
        runs: [88, 91, 94, 95, 96, 97, 98, 99, 100, 101, 104, 105, 106, 107, 108, 110],
        decides: 104,
        say: 'Logs a warning, runs the agent’s function anyway, and doesn’t try to wrap it again.',
      },
      {
        id: 'off',
        name: 'Tracing off',
        runs: [88, 89],
        decides: 88,
        say: 'Calls the plain function and touches nothing else.',
        test: 'test_observe_noop_when_disabled',
      },
    ],
  },
  {
    id: 'proofs',
    name: 'Proof checker',
    title: 'Which procedure does a change to the constitution need?',
    hint: 'Follow the rule and its proof. The shaded line decides.',
    language: 'Lean 4',
    repo: 'leanformalization-constitution-78',
    file: 'CE78/Reforma.lean',
    url: 'https://github.com/Aureliusf/leanformalization-constitution-78/blob/a610c3e81cc48cae036d369dd42ae15a8f8b1502/CE78/Reforma.lean#L51-L114',
    unit: 2,
    lines: [
      [51, "def protegido (art : Nat) : Bool :="],
      [52, "  (1 ≤ art && art ≤ 9) || (15 ≤ art && art ≤ 29) || (56 ≤ art && art ≤ 65)"],
      null,
      [69, "/-- Art. 168.1: el procedimiento agravado se aplica a la revisión total o a una"],
      [70, "parcial que afecte a alguna parte protegida; si no, el art. 167. -/"],
      [71, "def procedimiento : Alcance → Procedimiento"],
      [72, "  | .total => .agravado"],
      [73, "  | .parcial arts => if arts.any protegido then .agravado else .ordinario"],
      null,
      [106, "/-- Toda reforma del Título preliminar va por el art. 168. -/"],
      [107, "theorem art1_agravado : procedimiento (.parcial [1]) = .agravado := by decide"],
      null,
      [109, "/-- Lectura literal: reformar solo el art. 14 va por el art. 167. -/"],
      [110, "theorem art14_ordinario : procedimiento (.parcial [14]) = .ordinario := by decide"],
      null,
      [112, "/-- El art. 168 no se protege a sí mismo: reformarlo va por el art. 167."],
      [113, "Es la base formal del debate sobre la \"doble reforma\". -/"],
      [114, "theorem art168_ordinario : procedimiento (.parcial [168]) = .ordinario := by decide"],
    ],
    cases: [
      {
        id: 'a168',
        name: 'Article 168',
        runs: [71, 73, 51, 52, 114],
        decides: 52,
        proof: 114,
        say: 'Article 168 sets the strict procedure but doesn’t list itself, so the ordinary one is enough to change it.',
        test: 'art168_ordinario',
      },
      {
        id: 'a1',
        name: 'Article 1',
        runs: [71, 73, 51, 52, 107],
        decides: 52,
        proof: 107,
        say: 'Article 1 is in a protected range, so it needs the strict procedure.',
        test: 'art1_agravado',
      },
      {
        id: 'all',
        name: 'Everything',
        runs: [71, 72],
        decides: 72,
        say: 'A total revision always takes the strict procedure. No article number is checked.',
      },
    ],
  },
  {
    id: 'editor',
    name: 'Editor plugin',
    title: 'Open a chess board only while the model is thinking',
    hint: 'Pick an event. The shaded line decides it.',
    language: 'JavaScript',
    repo: 'prompt-chess',
    file: 'opencode-plugin-prompt-chess-overlay/src/events.js',
    url: 'https://github.com/Aureliusf/prompt-chess/blob/8c466664f6782cfdd005c13ec1bf8da4d97f2295/opencode-plugin-prompt-chess-overlay/src/events.js#L39-L60',
    unit: 2,
    lines: [
      [39, "export function getOverlayAction(event) {"],
      [40, "  const type = String(event?.type || '').toLowerCase();"],
      [41, ""],
      [42, "  if (type === 'session.idle') {"],
      [43, "    return 'down';"],
      [44, "  }"],
      [45, ""],
      [46, "  if (type !== 'session.status') {"],
      [47, "    return null;"],
      [48, "  }"],
      [49, ""],
      [50, "  const strings = collectStrings(event?.properties || {});"],
      [51, "  if (strings.some((v) => ACTIVE_STATUSES.has(v))) {"],
      [52, "    return 'up';"],
      [53, "  }"],
      [54, ""],
      [55, "  if (strings.some((v) => IDLE_STATUSES.has(v))) {"],
      [56, "    return 'down';"],
      [57, "  }"],
      [58, ""],
      [59, "  return null;"],
      [60, "}"],
    ],
    cases: [
      {
        id: 'running',
        name: 'Model running',
        runs: [39, 40, 42, 46, 50, 51, 52],
        decides: 51,
        say: 'The session reports “running”, so the board comes up.',
        test: 'session.status running maps to up',
      },
      {
        id: 'idle',
        name: 'Session idle',
        runs: [39, 40, 42, 43],
        decides: 42,
        say: 'The model is done, so the board goes away.',
        test: 'session.idle always maps to down',
      },
      {
        id: 'unknown',
        name: 'Unknown status',
        runs: [39, 40, 42, 46, 50, 51, 55, 59],
        decides: 55,
        say: 'A status the plugin doesn’t know changes nothing on screen.',
        test: 'unknown status returns null',
      },
    ],
  },
];
