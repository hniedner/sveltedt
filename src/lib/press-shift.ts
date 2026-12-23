// Shift held at the Enter or Space keydown (null: no such key pending) decides the next click with no pointer,
// whatever Shift that click carries or another key changes; the click or a blur clears it. One per table, for its sort
// buttons and its row boxes
export class PressShift {
  #held: boolean | null = null;

  // A sort button's keydown
  readonly onkey = (event: KeyboardEvent): void => {
    if (event.key === "Enter" || event.key === " ") this.#held = event.shiftKey;
  };
  // A row box records Space only (SEL-04): Enter presses no box, and a Shift+Enter left pending would make a later
  // click with no key, as a screen reader's, a range
  readonly onboxkey = (event: KeyboardEvent): void => {
    if (event.key === " ") this.#held = event.shiftKey;
  };
  readonly clear = (): void => {
    this.#held = null;
  };
  // Whether the click `event` counts as one with Shift
  take(event: MouseEvent): boolean {
    const shift =
      event.detail === 0 && this.#held !== null ? this.#held : event.shiftKey;
    this.#held = null;
    return shift;
  }
}
