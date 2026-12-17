// The pure side of the table's drawing of rows in parts (DrawnRows, drawn-rows.svelte.ts): the sizes and the
// progress of one list. Kept out of the .svelte.ts module: there the lint asks for a SvelteSet for each `new Set`, and
// inline lint exceptions are off, while these sets are snapshots, never changed in place

// More than AT_ONCE new rows (rows whose ids no drawn row has; PRD-P6's threshold) come in parts: FIRST, then PART
// each after a frame showed the last, or after 100 ms where no frame comes, as in a hidden page (ROWS-02, ROWS-03;
// decision record 015). The first part is the smaller, so a page swap's first frame is quick (PRD-P2), and the later
// ones larger, as each part costs more with every row already drawn
export const AT_ONCE = 250;
export const FIRST = 100;
export const PART = 250;

// The list DrawnRows' effect saw last, the keys drawn before its parts began (`had`), how many of its new rows are
// drawn (`admitted`), and the keys of the rows drawn (`shown`), taken when they were drawn: a later `getRowId` is
// read only on the rows given with it, never on rows drawn before, which it may not read (RND-05)
export interface Progress<Row> {
  readonly list: readonly Row[];
  readonly had: ReadonlySet<string>;
  readonly admitted: number;
  readonly shown: ReadonlySet<string>;
}

// The progress of no list yet. Its list is read only in a comparison by identity with the given lists: so it only has
// to be none of them
export const noProgress = <Row>(): Progress<Row> => ({
  // Stryker disable next-line ArrayDeclaration: equivalent, see above
  list: [],
  had: new Set(),
  admitted: 0,
  shown: new Set(),
});

// The rows of a list drawn under a progress: those drawn before its parts began and the first `admitted` new ones,
// in the given order
export function drawnOf<Row>(
  list: readonly Row[],
  keyOf: (row: Row) => string,
  had: ReadonlySet<string>,
  admitted: number,
): readonly Row[] {
  let n = 0;
  return list.filter((row) => had.has(keyOf(row)) || n++ < admitted);
}

// The progress of a list, with the keys of its rows drawn taken now, while its `getRowId` is the one given with it
export function advanced<Row>(
  list: readonly Row[],
  keyOf: (row: Row) => string,
  had: ReadonlySet<string>,
  admitted: number,
): Progress<Row> {
  return {
    list,
    had,
    admitted,
    shown: new Set(drawnOf(list, keyOf, had, admitted).map(keyOf)),
  };
}
