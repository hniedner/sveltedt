// The drawn detail rows of one table, by their row's id key, for the focus move of a closing detail row (CHILD-13).
// A detail row's bind:this keeps it: added once the row is drawn, removed once it has gone. So before an update the
// record holds the detail rows the DOM still shows, whatever the application did to `rows` in place. Plain, not
// reactive: only an untracked read uses it
export function detailRows() {
  const drawn = new Map<string, HTMLTableRowElement>();
  return {
    // Removing a gone row, and `get`, which Svelte reads to see whether a gone row's element is still the one kept
    // before it removes it, change nothing on screen: a gone row never holds focus. Without them the record would hold
    // every detail row ever drawn, with the application's elements in it
    // Stryker disable next-line ArrowFunction,LogicalOperator: equivalent on screen, see above
    get: (key: string): HTMLTableRowElement | null => drawn.get(key) ?? null,
    keep(key: string, element: HTMLTableRowElement | null): void {
      if (element) {
        drawn.set(key, element);
        return;
      }
      // Stryker disable next-line CallExpression: equivalent on screen, see above
      drawn.delete(key);
    },
    // The drawn detail row that holds focus while its key is not in `kept`, with that key; null when there is none.
    // Found by :focus-within, which also works inside a shadow root, where document.activeElement is the host
    closing(
      kept: ReadonlySet<string>,
    ): readonly [string, HTMLTableRowElement] | null {
      for (const entry of drawn)
        if (!kept.has(entry[0]) && entry[1].matches(":focus-within"))
          return entry;
      return null;
    },
  };
}

// The data row that a row of the table's body belongs to: itself, or the one before its open details and the line that
// says it could not be read
export function dataRow(row: Element | null | undefined): Element | null {
  let found = row ?? null;
  while (found && !found.matches(".sdt-row"))
    found = found.previousElementSibling;
  return found;
}

// A detail row that closes while focus is inside it (its key is not in `kept`) and whose row stays hands focus to that
// row's button (CHILD-13)
export function focusClosing(
  drawn: ReturnType<typeof detailRows>,
  kept: ReadonlySet<string>,
  stays: (key: string) => boolean,
): void {
  const closing = drawn.closing(kept);
  if (closing === null || !stays(closing[0])) return;
  (
    (dataRow(closing[1]) as Element).querySelector(
      ":scope > td.sdt-control > button",
    ) as HTMLElement
  ).focus();
}
