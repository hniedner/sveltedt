import { untrack } from "svelte";

// Adapted from ontoprism, frontend/src/lib/components/data-table/DataTableFilterPopover.svelte (Apache License 2.0,
// the owner's own project): the pause timer with its cancel and teardown, and the apply step that compares the text
// with the applied one and emits.

// The default of `searchDelay`: the pause after the last keystroke before the text is applied (PRD-B2)
export const SEARCH_DELAY_MS = 400;

// Unicode category Cc: U+0000-U+001F and U+007F-U+009F; U+0085 is one, although `trim` does not remove it
const CONTROL = /\p{Cc}/u;

// The state of the global search field and of a text filter's field (FILT-01): the text as typed, the pause timer
// (PRD-B2) and the refusals of FILT-42, a control character or too many code points in the trimmed text. Built by the
// part that shows the field, once, while that part initialises
export class SearchText {
  // The field's text as typed; null: it shows the applied search, which is the one source of truth
  own = $state<string | null>(null);
  // Typed since the field last took the applied text or applied its own (cleared by an apply that is not refused); a
  // plain field, so the effect below does not rerun on it (`own` does, via `own?.trim()`)
  #newer = false;
  // The texts emitted that the applied search has not shown yet, oldest first
  #sent: string[] = [];
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #applied: () => string;
  readonly #settings: () => {
    delay: number;
    onEnter: boolean;
    maxLength: number;
  };
  readonly #emit: (text: string) => void;

  constructor(
    applied: () => string,
    settings: () => { delay: number; onEnter: boolean; maxLength: number },
    emit: (text: string) => void,
  ) {
    this.#applied = applied;
    this.#settings = settings;
    this.#emit = emit;
    // A changed applied search replaces the field's text, unless newer typing holds it (FILT-44, FILT-49) or it is the
    // field's own text trimmed (FILT-58), or one the field emitted before its last: an application that sets the
    // search as each answer comes, or whose props wait for an `await`, gives these back late, one by one
    $effect.pre(() => {
      const now = this.#applied();
      untrack(() => {
        // Those up to it are answered; a search from elsewhere ends the wait
        const answered = this.#sent.indexOf(now) + 1;
        this.#sent = this.#sent.slice(answered || this.#sent.length);
        const waits = this.#newer || this.#sent.length > 0;
        if (!waits && now !== this.trimmed) this.own = null;
      });
    });
    // A pause that is still running when the field goes emits nothing (FOOT-05, FILT-35: a dialog that closes removes
    // its field)
    $effect(() => () => clearTimeout(this.#timer));
  }

  get text(): string {
    return this.own ?? this.#applied();
  }

  // The text as emitted: without its leading and trailing white space (FILT-57)
  get trimmed(): string {
    return this.text.trim();
  }

  // The trimmed text holds a control character (FILT-42, FILT-48)
  get hidden(): boolean {
    return CONTROL.test(this.trimmed);
  }

  // The trimmed text is longer than `maxLength` code points (FILT-42, FILT-48)
  get tooLong(): boolean {
    return [...this.trimmed].length > this.#settings().maxLength;
  }

  // Every input event: the new text, then the pause. Under searchOnEnter only Enter applies (FILT-28); a delay of 0
  // applies at once (FILT-01)
  input(value: string): void {
    this.own = value;
    this.#newer = true;
    clearTimeout(this.#timer);
    const { delay, onEnter } = this.#settings();
    if (onEnter) return;
    // After the field's own text is drawn: under experimental.async a text set together with the search would wait with it
    // for the rows, and then be written over newer typing
    if (delay === 0) queueMicrotask(() => this.apply());
    else this.#timer = setTimeout(() => this.apply(), delay);
  }

  // "Reset table": the field shows the applied search again, and a pause that still runs ends with no search
  discard(): void {
    clearTimeout(this.#timer);
    this.#newer = false;
    this.own = null;
  }

  // The pause ending or Enter: emits the trimmed text unless it is refused (FILT-42) or equals the applied one
  // (FILT-27, FILT-57); the pause then emits nothing more
  apply(): void {
    clearTimeout(this.#timer);
    if (this.hidden || this.tooLong) return;
    const text = this.trimmed;
    // Cleared before the equality return: a field that holds the applied text has taken it (FILT-44)
    this.#newer = false;
    if (text === this.#applied()) return;
    this.#sent.push(text);
    this.#emit(text);
  }
}
