import type { Snippet } from "svelte";
import { describe, expectTypeOf, it } from "vitest";
import type {
  Connection,
  ConnectionColumn,
  ConnectionOptions,
  ConnectionRequestOptions,
  ConnectionSearchSettings,
} from "../src/lib/connection/types.ts";
import type {
  LocalColumn,
  LocalQueryOptions,
  LocalTableColumn,
} from "../src/lib/local/query.ts";
import type {
  LocalSource,
  LocalSourceOptions,
} from "../src/lib/local/source.svelte.ts";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableFilter,
  DataTablePageInfo,
  DataTableProps,
  DataTableQuery,
  DataTableSelection,
  DataTableSelectRowEvent,
  PageSizeProps,
  PaginationProps,
  PaginationQueryProps,
} from "../src/lib/types.ts";

// The public types' own properties. Vitest's typecheck mode compiles this file under tsconfig.types.json, which sets
// `exactOptionalPropertyTypes`, the strictest preset an adopter may use (#1089); the main program does not set it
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

// The optional fields of T, of each member of a union, that refuse an explicit `undefined` under the strict preset
type RefusesUndefined<T> = T extends unknown
  ? {
      [K in keyof T]-?: object extends Pick<T, K>
        ? { [P in K]: undefined } extends Pick<T, K>
          ? never
          : K
        : never;
    }[keyof T]
  : never;
// The fields of T whose value may be `undefined`
type MayBeUndefined<T> = {
  [K in keyof T]-?: undefined extends T[K] ? K : never;
}[keyof T];

describe("an optional field given as undefined, under the strict preset (#1763)", () => {
  it("is taken by every field an application only passes in", () => {
    expectTypeOf<RefusesUndefined<DataTableProps<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<DataTableColumn<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<DataTableFilter>>().toBeNever();
    expectTypeOf<RefusesUndefined<DataTableSelection<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<PaginationProps>>().toBeNever();
    expectTypeOf<RefusesUndefined<PageSizeProps>>().toBeNever();
    expectTypeOf<RefusesUndefined<ConnectionOptions>>().toBeNever();
    expectTypeOf<RefusesUndefined<ConnectionColumn>>().toBeNever();
    expectTypeOf<RefusesUndefined<ConnectionRequestOptions>>().toBeNever();
    expectTypeOf<RefusesUndefined<LocalSourceOptions<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<LocalQueryOptions<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<LocalColumn<Item>>>().toBeNever();
    expectTypeOf<RefusesUndefined<LocalTableColumn<Item>>>().toBeNever();
  });

  it("is taken by every message", () => {
    type Messages<T extends { messages?: unknown }> = NonNullable<
      T["messages"]
    >;
    expectTypeOf<
      RefusesUndefined<Messages<DataTableProps<Item>>>
    >().toBeNever();
    expectTypeOf<RefusesUndefined<Messages<PaginationProps>>>().toBeNever();
    expectTypeOf<RefusesUndefined<Messages<PageSizeProps>>>().toBeNever();
  });

  it("stays out of what the library hands back, so an application reads no new undefined", () => {
    // `Required` keeps an `undefined` written in the type under the strict preset, and drops one that is not
    expectTypeOf<MayBeUndefined<Required<DataTableQuery>>>().toBeNever();
    expectTypeOf<MayBeUndefined<Required<DataTableColumnState>>>().toBeNever();
    expectTypeOf<MayBeUndefined<Required<DataTablePageInfo>>>().toBeNever();
    expectTypeOf<
      MayBeUndefined<Required<ConnectionSearchSettings>>
    >().toBeNever();
    expectTypeOf<
      MayBeUndefined<Required<DataTableSelectRowEvent>>
    >().toBeNever();
    expectTypeOf<MayBeUndefined<Connection<Item>["table"]>>().toEqualTypeOf<
      "pageInfo" | "searchOptions" | "searchSettings"
    >();
    expectTypeOf<
      MayBeUndefined<LocalSource<Item>["table"]>
    >().toEqualTypeOf<"pageInfo">();
    expectTypeOf<MayBeUndefined<Required<PaginationQueryProps>>>().toBeNever();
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

describe("the argument of messages.sortDescription", () => {
  it("always holds multiSort, a boolean (#1872)", () => {
    type State = Parameters<
      NonNullable<
        NonNullable<DataTableProps<Item>["messages"]>["sortDescription"]
      >
    >[0];
    expectTypeOf<State>().toExtend<{ multiSort: boolean }>();
  });
});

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
