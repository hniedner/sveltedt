import { untrack } from "svelte";
import { SEARCH_DELAY_MS } from "./search.svelte.js";

// A focus by script on a region that is no Tab stop: tabindex -1 for that focus, gone when the region loses it, unless
// A11Y-12 has made it a stop (0) meanwhile. Once per focus: a region that already holds -1 has its blur listener
function holdFocus(box: HTMLElement): void {
  // A second hold would set -1 again and add a second one-shot listener; both run on the same blur and act the same.
  // The `true` mutant is not equivalent (no hold at all): FILT-50's rows kill it
  // Stryker disable next-line ConditionalExpression,StringLiteral: equivalent, see above
  if (box.getAttribute("tabindex") === "-1") return;
  box.tabIndex = -1;
  box.addEventListener(
    "blur",
    () => {
      if (box.getAttribute("tabindex") === "-1")
        box.removeAttribute("tabindex");
    },
    // A listener left in place removes only a -1, which only a hold for the current focus sets, so it acts as that
    // hold's own listener would
    // Stryker disable next-line ObjectLiteral,BooleanLiteral: equivalent, see above
    { once: true },
  );
}

// Whether the user can scroll the region: on an axis whose overflow is auto or scroll (hidden scrolls by script only,
// visible, as without the package stylesheet, not at all) and whose content is larger than the region
function scrolls(box: HTMLElement): boolean {
  const style = getComputedStyle(box);
  const user = (overflow: string) =>
    overflow === "auto" || overflow === "scroll";
  return (
    (user(style.overflowX) && box.scrollWidth > box.clientWidth) ||
    (user(style.overflowY) && box.scrollHeight > box.clientHeight)
  );
}

// The slow-load state of PRD-B2, one per table: `shown` is the progress indicator being in the component, `held` its
// 500 ms minimum still running, `still` the still-loading text being shown, `started` whether a load or refetch has
// started since mount. Read as `view.still`, never destructured, so the reads stay reactive. The class also keeps the
// region's Tab stop (A11Y-12), which only the browser reads, so it has no field
export class TableView {
  shown = $state(false);
  // Stryker disable next-line BooleanLiteral: equivalent, a wrongly true start only skips a reset of shown and still, which are false then
  held = $state(false);
  still = $state(false);
  // Set by the first load or refetch with valid input and never cleared: from then on the status line keeps its room
  // until unmount (STATE-15); before it, none (STATE-29). The table's markup also reads `pending`, because this field
  // is set by an effect, which does not run on the server, where a loading table must already have its room
  started = $state(false);
  readonly #region: () => HTMLElement | null;

  // Built only while a component initialises (its effects need that context), at the place the table's script gives
  // it. `pending` is read in the first effect, so a change of it reruns that one; `region` is the element the Tab stop
  // belongs to, null while there is none; `flow` is true while the region scrolls nothing (STK-09)
  constructor(
    pending: () => boolean,
    region: () => HTMLElement | null,
    flow: () => boolean,
  ) {
    this.#region = region;
    // 1 s of pending without a gap shows the indicator (STATE-09); a gap clears the delay. Once nothing is pending and
    // the minimum has passed, the indicator goes (STATE-10) and the still-loading text with it (STATE-12)
    $effect(() => {
      if (!pending()) {
        if (!this.held) {
          this.shown = false;
          this.still = false;
        }
        return;
      }
      this.started = true;
      if (this.shown) return;
      const delay = setTimeout(() => {
        this.shown = true;
        this.held = true;
      }, 1000);
      return () => clearTimeout(delay);
    });
    // While the indicator is shown: its 500 ms minimum (STATE-10) and the still-loading text 5 s after it appeared
    // (STATE-12), both ended when it goes or the table unmounts (FOOT-05)
    $effect(() => {
      if (!this.shown) return;
      const minimum = setTimeout(() => (this.held = false), 500);
      const long = setTimeout(() => (this.still = true), 5000);
      return () => {
        clearTimeout(minimum);
        clearTimeout(long);
      };
    });
    // The region is a Tab stop exactly while it is a scroll container whose content overflows (A11Y-12, PRD-A2): on
    // either axis, so a height cap the application sets on the region makes it a stop too (overflow-y computes to auto
    // beside the stylesheet's overflow-x). Watched on the region (the viewport's width) and on the region's children,
    // the table (its columns and rows). The attribute is written here, not in the markup, where
    // Svelte flags a dynamic tabindex on a region (a11y_no_noninteractive_tabindex). Without a ResizeObserver (an
    // adopter's jsdom test) there is no stop. With the sticky header the region scrolls nothing, so it is never a stop
    // (STK-09); `flow` is read here, so turning it on reruns the effect, whose observer reports at once
    $effect(() => {
      const box = region();
      const flowing = flow();
      if (!box || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        if (!flowing && scrolls(box)) box.tabIndex = 0;
        // A focused region keeps a stop for its focus (FILT-50): with none, the browser would move focus to the body.
        // :focus, not document.activeElement, which is the shadow host for a table inside a shadow root
        else if (box.matches(":focus")) holdFocus(box);
        else box.removeAttribute("tabindex");
      });
      for (const element of [box, ...box.children]) observer.observe(element);
      return () => observer.disconnect();
    });
  }

  // Moves focus to the region (FILT-50), also while it is no Tab stop, without scrolling the window (A11Y-38)
  focusRegion(): void {
    const box = this.#region();
    // Stryker disable next-line ConditionalExpression: unreachable, a badge shows only with valid input, so the region is there
    if (!box) return;
    if (!box.hasAttribute("tabindex")) holdFocus(box);
    box.focus({ preventScroll: true });
  }
}

// The live count's delay after a change (A11Y-05): the table's own `searchDelay` default, so an answer from a local
// source is spoken as late as one from a server at no latency
const SETTLE_MS = SEARCH_DELAY_MS;

// The live count's settle rule (A11Y-05), one per table: `quiet` empties the count. After mount, a new `asked` (the
// query props by value and whether the table is ready, see DataTable.svelte) empties it until SETTLE_MS pass with no
// newer one. A new `text` while no delay runs does the same, or, while `held` (the table is given its page, A11Y-53),
// empties it until the next `asked`; inside a delay the delay's end shows the newer text. "" is no value: after a
// fault, or the count's own empty states, the next value is no change; an `asked` of "" (a fault) ends any delay or
// hold, so a fault that clears restores the count at once
export class LiveCount {
  quiet = $state(false);
  #timer: ReturnType<typeof setTimeout> | undefined;

  // Built only while a component initialises (its effects need that context)
  constructor(asked: () => string, text: () => string, held: () => boolean) {
    onChange(asked, () => this.#hush());
    onChange(text, () => {
      if (this.#timer !== undefined) return;
      if (held()) this.quiet = true;
      else this.#hush();
    });
    $effect.pre(() => {
      if (asked() === "") untrack(() => this.#speak());
    });
    // An unmount inside the delay ends it
    $effect(() => () => clearTimeout(this.#timer));
  }

  #hush(): void {
    clearTimeout(this.#timer);
    this.quiet = true;
    this.#timer = setTimeout(() => this.#speak(), SETTLE_MS);
  }

  #speak(): void {
    clearTimeout(this.#timer);
    this.quiet = false;
    this.#timer = undefined;
  }
}

// Runs `act` each time `read` gives a value other than its last one; "" is no value and forgets the last one, so the
// first value, at mount or once a fault clears, is no change. Run before the markup updates, so a new count is never
// written to the region before `act` empties it
function onChange(read: () => string, act: () => void): void {
  let last: string | undefined;
  $effect.pre(() => {
    const now = read();
    const known = now !== "" && last !== undefined;
    // Equivalent for the table: both reads come from $deriveds, so a run with the text unchanged is only one between
    // two states that are not ready, where the count is empty, and the next ready starts the delay again
    // Stryker disable next-line ConditionalExpression: see above
    if (known && now !== last) untrack(act);
    last = now === "" ? undefined : now;
  });
}
