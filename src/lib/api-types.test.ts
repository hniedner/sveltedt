import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// No marker: the public types' own properties, which no statement of the spec states by number. Each row type-checks
// a fixture as an application would write it, in a program of its own: `exactOptionalPropertyTypes` is the strictest
// preset an adopter may use (#1089), and the main program does not set it
const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, "__fixture.ts");

// The diagnostics the fixture's source draws in a program with `strict` and, where given, `exactOptionalPropertyTypes`
function diagnose(source: string, exact: boolean): string[] {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2024,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    exactOptionalPropertyTypes: exact,
    allowImportingTsExtensions: true,
    verbatimModuleSyntax: true,
    noEmit: true,
    skipLibCheck: true,
    types: ["node", "svelte"],
  };
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, ...rest) =>
    resolve(name) === FIXTURE
      ? ts.createSourceFile(
          name,
          source,
          options.target ?? ts.ScriptTarget.ES2024,
        )
      : read(name, ...rest);
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (name) => resolve(name) === FIXTURE || fileExists(name);
  const program = ts.createProgram([FIXTURE], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file !== undefined && resolve(d.file.fileName) === FIXTURE)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

const HEAD = `import type { DataTableProps, PaginationProps } from "./types.ts";
import type { Connection } from "./connection/types.ts";
import type { LocalSource } from "./local/source.svelte.ts";
interface Item { id: string }
declare const connection: Connection<Item>;
declare const source: LocalSource<Item>;
const rest = {
  columns: [{ id: "id", label: "Id", value: ({ row }: { row: Item }) => row.id }],
  getRowId: ({ row }: { row: Item }) => row.id,
  caption: "Items",
  regionLabel: "Items table",
};
`;

describe("the public types, type-checked as an application writes them", () => {
  it("#1088: a JSON answer's count, number | null, is a valid unfilteredTotal", () => {
    expect(
      diagnose(
        `${HEAD}declare const count: number | null;
export const info: NonNullable<DataTableProps<Item>["pageInfo"]> = { offset: 0, limit: 10, total: 5, unfilteredTotal: count };
export const pager: PaginationProps = { offset: 0, limit: 10, total: 5, label: "Pages", onpage: () => undefined, unfilteredTotal: count };
`,
        false,
      ),
    ).toEqual([]);
  });

  it.each([
    ["connection.table", "connection.table"],
    ["source.table", "source.table"],
  ])(
    "#1089: {...%s} spreads onto DataTable's props under exactOptionalPropertyTypes",
    (_, spread) => {
      expect(
        diagnose(
          `${HEAD}export const props: DataTableProps<Item> = { ...${spread}, ...rest };\n`,
          true,
        ),
      ).toEqual([]);
    },
  );
});
