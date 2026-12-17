import { describe, expectTypeOf, it } from "vitest";
import type { Connection } from "../src/lib/connection/types.ts";
import type { LocalSource } from "../src/lib/local/source.svelte.ts";
import type {
  DataTableProps,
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
