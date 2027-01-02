// A row's value in a column, read through the map's functions
import { named } from "../client-text.ts";
import type { LocalColumn } from "./query.ts";
import type { Look } from "./watch.ts";

// The rows, what is called as each is read or tested, and, where a row that cannot be read costs itself alone, what
// hears of the first such row of a column
export interface Source<Row> {
  readonly rows: readonly Row[];
  readonly look: Look;
  readonly unread?: ((failure: Error) => void) | undefined;
}

// `includes` finds NaN too (SameValueZero)
const EMPTIES: readonly unknown[] = ["", null, undefined, NaN];
export const isEmpty = (value: unknown): boolean =>
  EMPTIES.includes(value) ||
  (value instanceof Date && Number.isNaN(value.getTime()));

// The row's property of the id, read through its prototype chain, so a getter of its class counts (a Svelte class's
// $state field is one); a name that every object inherits from Object.prototype is no column's value unless the row
// holds it itself
const property = (row: object, id: string): unknown =>
  Object.hasOwn(row, id) || !(id in Object.prototype)
    ? (row as Readonly<Record<string, unknown>>)[id]
    : undefined;

export type Callback<Row> = (context: { readonly row: Row }) => unknown;
type Accessor<Row> = (row: Row, index: number) => unknown;

// The application's function called for one row; what it throws becomes the cause of an Error that names the column,
// the field and the row, never the thrown message, which may hold a row value (LOCAL-28, PRD-S4)
export function callFor<Row>(
  id: string,
  field: string,
  read: Callback<Row>,
): Accessor<Row> {
  return (row, index) => {
    try {
      return read({ row });
    } catch (cause) {
      throw new Error(
        `The ${field} of the column id ${named(id)} threw at row ${index}.`,
        { cause },
      );
    }
  };
}

// The value a column reads by the first of the fields its entry gives, else the row's property of the id: sortValue
// or value for the order (LOCAL-18), value for the filters and the search (LOCAL-24)
export function accessor<Row>(
  id: string,
  entry: LocalColumn<Row>,
  fields: readonly ("sortValue" | "value")[],
): Accessor<Row> {
  const field = fields.find((name) => entry[name] !== undefined);
  return field === undefined
    ? callFor(id, "value", ({ row }) => property(row as object, id))
    : callFor(id, field, entry[field] as Callback<Row>);
}

// What `read` gives for each row of a column. Where the source is lenient, a row it throws for costs itself alone: it
// gets undefined, and the first such failure is kept for the source to report. Thrown where no row can be read: then the
// function is at fault, not a record (#1864)
export function readEach<Row, T>(
  { rows, look, unread }: Source<Row>,
  id: string,
  read: (row: Row, index: number) => T,
): (T | undefined)[] {
  const failures: unknown[] = [];
  const values = rows.map((row, index) => {
    look(() => id);
    try {
      return read(row, index);
    } catch (failure) {
      if (!unread) throw failure;
      failures.push(failure);
      return undefined;
    }
  });
  if (failures.length > 0) {
    if (failures.length === rows.length) throw failures[0];
    unread?.(failures[0] as Error);
  }
  return values;
}

// The value of each table column that has one, by id (LOCAL-58)
export type Shown<Row> = ReadonlyMap<string, Callback<Row>>;
