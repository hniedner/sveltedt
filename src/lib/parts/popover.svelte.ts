import { flushSync } from "svelte";
import { on } from "svelte/events";

// An Enter that ends an input method's composition is the method's (FILT-66)
const inComposition = (event: KeyboardEvent): boolean =>
  event.isComposing || event.keyCode === 229;

/**
 * Enter on a checkbox, a field or a select does not submit a form the table sits in, as Enter in a text filter's
 * field does not (FILT-65, SEL-18, PAGE-44): the dialogs' fields, the selection boxes and the page-size select use it.
 */
export function keepFormOnEnter(event: KeyboardEvent): void {
  if (event.key !== "Enter" || inComposition(event)) return;
  // By its name: in a table mounted into a frame its class is the frame's (as in `closeOnLeave`)
  if ((event.target as Element).matches("input, select"))
    event.preventDefault();
}

// What the table's popover dialogs share, the filter dialogs and the column chooser: a button that opens a dialog that
// follows it in the document, and how the two close. A component sets `button` and `dialog` by bind:this, passes the
// other handlers to its elements and calls `listen` from an $effect for their keys; the handlers are arrow functions,
// so they keep `this` when passed bare.
export class Popover {
  // The browser holds whether the dialog is open; this mirrors it from the event that precedes every change, so the
  // dialog's content exists only while it is open and goes with it, and the chooser button's aria-expanded follows it (the
  // filter button has none: its popovertarget gives the state, FILT-11)
  open = $state(false);
  button!: HTMLButtonElement;
  dialog!: HTMLElement;
  readonly #onToggle: () => void;

  // `onToggle` runs on each change of `open`, before the content renders or goes
  constructor(onToggle: () => void = () => undefined) {
    this.#onToggle = onToggle;
  }

  beforeToggle = (event: ToggleEvent): void => {
    const opening = event.newState === "open";
    // Closed without an event (`gone`): what the dialog held goes first, so the new opening starts anew
    if (opening && this.open) {
      this.open = false;
      this.#onToggle();
      flushSync();
    }
    this.open = opening;
    this.#onToggle();
  };

  // The content renders after beforetoggle, so the browser's own focusing found no field: focus goes to the first
  // (FILT-12, COL-26)
  focusFirst = (event: ToggleEvent): void => {
    if (event.newState !== "open") return; // The event comes a moment after the opening: rows that cannot be shown, arriving in between, take the dialog away.
    // Every dialog holds a field (a filter dialog: FILT-32; the chooser: a box per column, RND-05)
    (this.dialog as HTMLElement | null)?.querySelector("input")?.focus();
  };

  // The element of the open dialog that holds focus, null for none. Held in the browser, as the simulated DOM focuses
  // nothing in a popover (filter-dialog-focus.spec.ts, "new options …")
  // Stryker disable next-line BlockStatement: see above
  get focused(): HTMLElement | null {
    // Stryker disable next-line ConditionalExpression: see above
    if (!this.open) return null;
    const { activeElement } = this.dialog.getRootNode() as
      Document | ShadowRoot;
    return this.dialog.contains(activeElement)
      ? (activeElement as HTMLElement)
      : null;
  }

  // The browser closes a dialog without an event as its header cell moves
  // Stryker disable next-line all: the browser only, which has popovers (focus-kept.spec.ts)
  get gone(): boolean {
    // Stryker disable next-line all: see above
    return "popover" in this.dialog && !this.dialog.matches(":popover-open");
  }

  // Escape in the open dialog, or on its button, closes it and gives focus back to the button (FILT-07, COL-27); the
  // key goes no further, so an application's Escape listener on `document`, `window` or an element around the table
  // never acts on a press that only closed the dialog (FILT-36, COL-28; the listeners: `listen` below). Stated limit:
  // a listener in the capture phase hears the key before the table's own and cannot be stopped from it. While the
  // dialog is closed the key is left to the page, and so is an Escape that cancels text an input method is composing
  // (WebKit sends that keydown after the composition ended, with keyCode 229 its only mark). The window stays where it
  // is, also where the button lies outside it (A11Y-38)
  closeOnEscape = (event: KeyboardEvent): void => {
    if (!this.open || event.key !== "Escape") return;
    if (inComposition(event) || this.gone) return;
    event.preventDefault();
    event.stopPropagation();
    this.dialog.hidePopover();
    this.button.focus({ preventScroll: true });
  };

  // Focus that moves from the dialog or its button to another element closes the dialog (FILT-20); between the two it
  // stays open (FILT-21). Focus that goes to no element, as on a switch to another window, leaves it open: it returns
  // where it was
  closeOnLeave = (event: FocusEvent): void => {
    const to = event.relatedTarget as Node | null;
    if (!this.open || !to) return;
    if (this.dialog.contains(to) || this.button.contains(to)) return;
    this.dialog.hidePopover();
  };

  // A press on the button of the open dialog closes it and leaves focus on the button (FILT-63). WebKit does not focus
  // a pressed button, so focus would stay in the closing dialog and fall to the body; the press runs before the browser
  // closes the dialog, while focus moving to the button keeps it open (FILT-21)
  keepFocusOnClose = (): void => {
    if (this.open) this.button.focus();
  };

  // The dialog's keys: Escape and Enter as above
  dialogKey = (event: KeyboardEvent): void => {
    this.closeOnEscape(event);
    keepFormOnEnter(event);
  };

  // The keys are heard by listeners of the button and the dialog themselves, added by the component's $effect, whose
  // cleanup this returns. A markup handler would not do: Svelte delegates `keydown` to the root it mounted in, so every
  // listener between the dialog and that root, as an application's own modal has on an element around the table, would
  // hear the Escape that closed the dialog (FILT-36, COL-28, as COL-16 for a drag)
  listen = (): (() => void) => {
    const offButton = on(this.button, "keydown", this.closeOnEscape);
    const offDialog = on(this.dialog, "keydown", this.dialogKey);
    return () => {
      offButton();
      offDialog();
    };
  };
}
