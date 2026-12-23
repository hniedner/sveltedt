import type { Snippet } from "svelte";
import { describe, expectTypeOf, it } from "vitest";
import type {
  Connection,
  ConnectionOptions,
} from "../src/lib/connection/types.ts";
import type {
  LocalSource,
  LocalSourceOptions,
} from "../src/lib/local/source.svelte.ts";
import type {
  DataTableColumn,
  DataTableProps,
  PageSizeProps,
  PaginationProps,
  PaginationQueryProps,
} from "../src/lib/types.ts";

// No marker: the public types' own properties, which no statement of the spec states by number. Vitest's typecheck
// mode compiles this file under tsconfig.types.json, which sets `exactOptionalPropertyTypes`, the strictest preset an
// adopter may use (#1089); the main program does not set it
interface Item {
  id: string;
}

describe("the public types, as a strict application uses them", () => {
  it("#1088: a JSON answer's count, number | null, is a valid unfilteredTotal", () => {
    expectTypeOf<{
      offset: 0;
      limit: 10;
      total: 5;
      unfilteredTotal: number | null;
    }>().toExtend<NonNullable<DataTableProps<Item>["pageInfo"]>>();
    expectTypeOf<{ unfilteredTotal: number | null }>().toExtend<
      Pick<PaginationProps, "unfilteredTotal">
    >();
  });

  it("#1089: the helpers' table props spread onto DataTable's props", () => {
    expectTypeOf<Connection<Item>["table"]>().toExtend<
      Partial<DataTableProps<Item>>
    >();
    expectTypeOf<LocalSource<Item>["table"]>().toExtend<
      Partial<DataTableProps<Item>>
    >();
  });

  it("#1088: what the helpers hand the pager stays a number, as they produce it", () => {
    expectTypeOf<
      PaginationQueryProps["unfilteredTotal"]
    >().toEqualTypeOf<number>();
  });
});

// A value as an application writes it for T; the type check compiles it, nothing runs it
const written = <T>(value: T): T => value;

describe("the options and definitions an application writes, under the strict preset (#1763)", () => {
  it("fit the table's props, its columns, messages and selection", () => {
    written<DataTableProps<Item>>({
      rows: [{ id: "r1" }],
      columns: [
        {
          id: "id",
          label: "Id",
          value: ({ row }) => row.id,
          sortable: ["asc", "desc"],
          filter: { kind: "text" },
        },
        { id: "cell", label: "Cell", cell: {} as Snippet<[{ row: Item }]> },
      ],
      getRowId: ({ row }) => row.id,
      caption: "Items",
      regionLabel: "Items",
      messages: { empty: "None.", rowCount: (count) => `${count} items` },
      selection: { isSelected: ({ row }) => row.id === "r1", name: () => "r" },
      onselectrow: () => {},
      onselectpage: () => {},
    });
  });

  it("fit the connection helper, in each form", () => {
    const shared = {
      columns: [{ data: "id", id: "id" }],
      query: { limit: 10 },
      onerror: () => {},
    };
    written<ConnectionOptions>({
      ...shared,
      send: ({ request, signal }) =>
        Promise.resolve([request.toString(), signal.aborted]),
    });
    written<ConnectionOptions>({
      ...shared,
      form: "json",
      send: ({ request }) => Promise.resolve(request.draw),
    });
  });

  it("fit the local source", () => {
    written<LocalSourceOptions<Item>>({
      rows: () => [{ id: "r1" }],
      columns: { id: { value: ({ row }) => row.id } },
      locale: "en",
      tableColumns: [{ id: "id", value: ({ row }) => row.id }],
      query: { limit: 10 },
    });
  });
});

// True when A and B are the same type, read-only modifiers included
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
// True when every field of every member of the union T is read-only: the fields are read from the type itself, so a
// field added later is checked too, and a renamed one cannot drop out. Each member is flattened first (a homomorphic
// map keeps the modifiers), as the identity check tells an intersection from its flattened form
type AllReadOnly<T> = Same<
  T extends unknown ? Same<{ [K in keyof T]: T[K] }, Readonly<T>> : never,
  true
>;

describe("DataTableColumn's type", () => {
  it("keeps every field read-only", () => {
    expectTypeOf<AllReadOnly<DataTableColumn<Item>>>().toEqualTypeOf<true>();
    expectTypeOf<AllReadOnly<{ a: string }>>().toEqualTypeOf<false>();
  });

  it("requires value or cell", () => {
    expectTypeOf<{ id: string; label: string }>().not.toExtend<
      DataTableColumn<Item>
    >();
  });
});

// A stand-in row: a parameter of exactly this type is the row itself
interface RowMark {
  readonly rowMark: true;
}
// The keys, at any depth, whose function or snippet breaks RND-18: two or more parameters, the row itself, or an
// argument object that is not read-only
type Broken<T> = T extends (...args: infer A) => unknown
  ? A["length"] extends 0 | 1
    ? A extends [infer P]
      ? [P] extends [RowMark]
        ? true
        : P extends readonly unknown[]
          ? never
          : P extends object
            ? Same<P, Readonly<P>> extends true
              ? never
              : true
            : never
      : never
    : true
  : T extends readonly (infer E)[]
    ? Broken<E>
    : T extends object
      ? {
          [K in keyof T]-?: [Broken<NonNullable<T[K]>>] extends [never]
            ? never
            : K;
        }[keyof T]
      : never;

// @spec("RND-18")
describe("RND-18", () => {
  it("types every function and snippet of the props with at most one argument, read-only if an object", () => {
    expectTypeOf<Broken<DataTableProps<RowMark>>>().toBeNever();
    expectTypeOf<Broken<PaginationProps>>().toBeNever();
    expectTypeOf<Broken<PageSizeProps>>().toBeNever();
  });

  it("finds each planted break, at any depth, and no shape it allows", () => {
    expectTypeOf<
      Broken<{
        two: (a: string, b: number) => void;
        row: (row: RowMark) => string;
        snippet: Snippet<[RowMark, string]>;
        mutable: (x: { a: string }) => void;
        list: readonly { v: (a: string, b: number) => void }[];
        optional?: (r: RowMark) => void;
        nested: { n: { f: (a: string, b: number) => void } };
        none: Snippet<[]>;
        text: (n: number) => void;
        readonly: (x: { readonly row: RowMark }) => void;
        array: (xs: string[]) => void;
        context: Snippet<[{ readonly row: RowMark; readonly c: string }]>;
      }>
    >().toEqualTypeOf<
      "two" | "row" | "snippet" | "mutable" | "list" | "optional" | "nested"
    >();
  });
});
