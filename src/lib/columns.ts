import type { DataTableColumnState } from "./types.ts";

// The whole next column state after a press on the chooser's box of column `id` (COL-05). `hidden` is the list the
// table applies: the given one, or only its ids that name no column while it names every column (COL-25). A shown
// column's id is added to it, a hidden one's every occurrence leaves it (a column named twice is no fault), and every
// other key and id is passed on as given, so the application stores the state as it is and never merges a partial
// change
export function nextColumnState(
  state: DataTableColumnState | null | undefined,
  hidden: readonly string[],
  id: string,
): DataTableColumnState {
  return {
    ...state,
    hidden: hidden.includes(id)
      ? hidden.filter((other) => other !== id)
      : [...hidden, id],
  };
}

// The display order of the given column ids (COL-09): the ids of `order` that name a given column, each at its first
// place, then the given columns it does not name, in their given order. An id that names no column or a repeat changes
// nothing, so a stored order outlives a release that adds or removes a column (COL-25)
export function columnOrder(
  ids: readonly string[],
  order: readonly string[] | null | undefined,
): string[] {
  // null is no order, as an absent one (COL-25 checks only an order that is given). A placeholder entry in place of
  // the empty fallback names no given column, so it shifts every rank by one and changes no place (COL-09)
  // Stryker disable next-line ArrayDeclaration: equivalent, see above
  const named = order ?? [];
  const rank = (id: string) => {
    const at = named.indexOf(id);
    return at === -1 ? named.length + ids.indexOf(id) : at;
  };
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

// The display order with the sticky columns first, in their given order, whatever `order` says (STK-07); the other
// columns keep their places in `order` after them
export function stickyFirst(
  order: readonly string[],
  sticky: readonly string[],
): string[] {
  return [...sticky, ...order.filter((id) => !sticky.includes(id))];
}

// The whole next column state after a move of column `id` to index `to` of `order`, the display order the table
// applies: one place earlier or later from the chooser (COL-08), the place of the column a grip drag is released over
// (COL-14). The next `order` lists every given column once and no other id; `hidden` and every other key are passed on
// as given. `to` is an index of `order`: the chooser offers no move past either end (COL-10)
export function movedColumnState(
  state: DataTableColumnState | null | undefined,
  order: readonly string[],
  id: string,
  to: number,
): DataTableColumnState {
  const next = order.filter((other) => other !== id);
  next.splice(to, 0, id);
  return { ...state, hidden: state?.hidden ?? [], order: next };
}
