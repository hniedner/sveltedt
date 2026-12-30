// Shift held at the Enter or Space keydown decides the next click with no pointer on the same control, whatever Shift
// that click carries or another key changes; the click or a blur clears it. The control is kept, as WebKit sends no blur
// for one that leaves the page. One per table, for its sort buttons and its row boxes
export class PressShift {
  // The control such a key is pending on, null for none, and whether Shift was held
  #on: EventTarget | null = null;
  #held = false;

  // A sort button's keydown
  readonly onkey = (event: KeyboardEvent): void => {
    if (event.key === "Enter" || event.key === " ") {
      this.#on = event.currentTarget;
      this.#held = event.shiftKey;
    }
  };
  // A row box records Space only (SEL-04): Enter presses no box, and a Shift+Enter left pending would make a later
  // click with no key, as a screen reader's, a range
  readonly onboxkey = (event: KeyboardEvent): void => {
    if (event.key === " ") this.onkey(event);
  };
  readonly clear = (): void => {
    this.#on = null;
  };
  // Whether the click `event` counts as one with Shift
  take(event: MouseEvent): boolean {
    const shift =
      event.detail === 0 && this.#on === event.currentTarget
        ? this.#held
        : event.shiftKey;
    this.clear();
    return shift;
  }
}
