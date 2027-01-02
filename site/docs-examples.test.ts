// Every code block of the README, the guides and the other pages under docs/ is held by a test (the owner's rule: every
// example is tested). A block marked with its file is that file, letter for letter (scripts/check-quickstart.ts), and
// TESTED names the test that runs the file; OTHERS names each block without a file, and how it is held. A new block is
// a finding until it stands in one of the two.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mount as render, unmount } from "svelte";
import ts from "typescript";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { A1, M, mount, Q0 } from "../test/connection-harness.ts";
import { DataTable } from "@coding_doc/sveltedt";
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import type { DataTableQuery } from "@coding_doc/sveltedt";

const ROOT = join(import.meta.dirname, "..");
const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");

// A marked file, the test file that runs it, and what of that test shows it: the page it opens or the module it loads
const CONSUMER = "site/browser/consumer.spec.ts";
const TESTED: Readonly<Record<string, readonly [test: string, by: string]>> = {
  "consumer/bootstrap/src/routes/+layout.svelte": [CONSUMER, "CON-43"],
  "consumer/plain/src/routes/+layout.svelte": [CONSUMER, "CON-29"],
  "consumer/src/app.css": [CONSUMER, "CON-10"],
  "consumer/src/hooks.server.ts": [
    "site/browser/column-state.spec.ts",
    "consumer/src/hooks.server.ts",
  ],
  "consumer/src/lib/GuardedTable.svelte": [CONSUMER, "${PROD}/guarded"],
  "consumer/src/lib/answer-options.ts": [
    "site/browser/answer-options.spec.ts",
    "consumer/src/lib/answer-options.ts",
  ],
  "consumer/src/lib/column-state.ts": [
    "site/browser/column-state.spec.ts",
    "consumer/src/lib/column-state.ts",
  ],
  "consumer/src/lib/first-answer.ts": [
    "site/browser/first-answer.spec.ts",
    "consumer/src/lib/first-answer.ts",
  ],
  "consumer/src/lib/first-page.ts": [CONSUMER, "${PROD}/first-page"],
  "consumer/src/lib/links.ts": [
    "site/browser/links.spec.ts",
    "consumer/src/lib/links.ts",
  ],
  "consumer/src/lib/orders.ts": [CONSUMER, "${PROD}/`"],
  "consumer/src/lib/passages.ts": [
    "site/browser/passages.spec.ts",
    "consumer/src/lib/passages.ts",
  ],
  "consumer/src/lib/pieces.svelte.ts": [
    "site/pieces.svelte.test.ts",
    "consumer/src/lib/pieces.svelte.ts",
  ],
  "consumer/src/lib/plain-rows.ts": [
    "site/browser/first-answer.spec.ts",
    "consumer/src/lib/plain-rows.ts",
  ],
  "consumer/src/lib/restriction.ts": [
    "site/browser/restriction.spec.ts",
    "consumer/src/lib/restriction.ts",
  ],
  "consumer/src/lib/server/own-orders.ts": [CONSUMER, "${PROD}/own-orders"],
  "consumer/src/lib/server/read-query.ts": [
    CONSUMER,
    "${PROD}/transport/orders",
  ],
  "consumer/src/lib/server/snapshot.ts": [
    "site/snapshot.test.ts",
    "consumer/src/lib/server/snapshot.ts",
  ],
  "consumer/src/lib/url-query.ts": [
    "site/browser/url-query.spec.ts",
    "consumer/src/lib/url-query.ts",
  ],
  "consumer/src/routes/+layout.svelte": [CONSUMER, "CON-06"],
  "consumer/src/routes/+page.svelte": [CONSUMER, "${PROD}/`"],
  "consumer/src/routes/answer-options/+page.svelte": [
    CONSUMER,
    "${PROD}/answer-options",
  ],
  "consumer/src/routes/cells/+page.svelte": [CONSUMER, "${PROD}/cells"],
  "consumer/src/routes/column-state/+page.server.ts": [
    CONSUMER,
    "${APP}/column-state",
  ],
  "consumer/src/routes/column-state/state/+server.ts": [
    CONSUMER,
    "the state route stores what read gives",
  ],
  "consumer/src/routes/connection/+page.svelte": [
    CONSUMER,
    "${PROD}/connection`",
  ],
  "consumer/src/routes/connection/orders/+server.ts": [
    CONSUMER,
    "${PROD}/connection/orders",
  ],
  "consumer/src/routes/first-page/+page.server.ts": [
    CONSUMER,
    "${PROD}/first-page",
  ],
  "consumer/src/routes/later/+page.svelte": [CONSUMER, "${PROD}/later"],
  "consumer/src/routes/local/+page.svelte": [CONSUMER, "${PROD}/local"],
  "consumer/src/routes/own-orders/+server.ts": [CONSUMER, "${PROD}/own-orders"],
  "consumer/src/routes/pieces/+page.svelte": [CONSUMER, "${PROD}/pieces"],
  "consumer/src/routes/ranked/+page.svelte": [CONSUMER, "${PROD}/ranked"],
  "consumer/src/routes/transport/+page.svelte": [CONSUMER, "${PROD}/transport"],
  "consumer/src/routes/transport/orders/+server.ts": [
    CONSUMER,
    "${PROD}/transport/orders",
  ],
  "consumer/src/routes/url-query/+page.svelte": [CONSUMER, "${PROD}/url-query"],
  "site/src/LinkedLocalPage.svelte": [
    "site/browser/linked-views.spec.ts",
    "linked-local.html",
  ],
  "site/src/LinkedServerPage.svelte": [
    "site/browser/linked-views.spec.ts",
    "linked-server.html",
  ],
  "site/src/LinkedView.svelte": [
    "site/browser/linked-views.spec.ts",
    "linked-local.html",
  ],
  "site/src/PanelsPage.svelte": ["site/browser/panels.spec.ts", "panels.html"],
  "site/src/RowIntoViewPage.svelte": [
    "site/browser/row-into-view.spec.ts",
    "row-into-view.html",
  ],
  "site/src/linked-relations.ts": [
    "site/linked-relations.test.ts",
    "linked-relations",
  ],
  "site/src/linked-selection.svelte.ts": [
    "site/browser/linked-views.spec.ts",
    "linked-local.html",
  ],
};

// A block without a file: its page, its first line, and the test that reads it from the page
const JSON_SEND = 'const answer = await fetch("/connection/orders", {';
const AMOUNT =
  "// A `value` or `filterValue` that throws for one row stops the search for all, so look at the value first";
const TOO_MUCH =
  "// Whether a client's query asks for more work than a person at the page does";
const READ_QUERY =
  "// The query a request's body holds, for the routes that answer with `createLocalQuery`.";
const COLUMNS = "const columns: DataTableColumn<Order>[] = [";
const CLASSES = "const rowClass = ({ row }: { row: Order }) =>";
const RING = ".my-cell-action:focus-visible {";
const ALLOWANCE = '"style-src-attr": [';
const HASH = 'grep -o \'style="[^"]*"\' ';
const INSTALL = "pnpm add -D @coding_doc/sveltedt";
const SCRIPTS = "pnpm install --frozen-lockfile";
const BROWSERS = "pnpm exec playwright install";
const CAPPED =
  "/* At most as tall as the window without what stands around the table; shorter with few rows */";
const PANE = "@media screen and (min-width: 40rem) and (min-height: 36rem) {";
// Read by site/browser/docs-examples.spec.ts
const PHONE = "<meta";
const LONG =
  "/* A column's class: the text breaks where the table runs out of room, and the column stays readable */";
// Rules of site/src/app.css, compared with it below
const ROW_MARK = '.row-into-view button[aria-pressed="true"],';
const DATE_QUERY = "SELECT t.id, t.title, to_char(t.due, 'YYYY-MM-DD') AS due";
const LICENCE = "The MIT License (MIT)";
const OTHERS: readonly (readonly [doc: string, first: string])[] = [
  ["README.md", INSTALL],
  ["CONTRIBUTING.md", SCRIPTS],
  ["docs/accessibility.md", ALLOWANCE],
  // Run by consumer.spec.ts in the consumer project, which has SvelteKit installed
  ["docs/accessibility.md", HASH],
  // A notice, no code
  ["docs/datatables-index.md", LICENCE],
  ["docs/guides/connect-a-server.md", JSON_SEND],
  // Not run here, which would need a database: run by hand with `pg` 8 over PostgreSQL in four time zones, for its days,
  // its order, its user and a filter. Run it so again when it changes
  ["docs/guides/connect-a-server.md", DATE_QUERY],
  ["docs/guides/local-rows.md", AMOUNT],
  ["docs/guides/local-rows.md", TOO_MUCH],
  ["docs/guides/linked-views.md", ROW_MARK],
  ["docs/guides/see-it-running.md", SCRIPTS],
  ["docs/guides/see-it-running.md", BROWSERS],
  // Drawn by docs-examples.spec.ts
  ["docs/styling.md", RING],
  ["docs/styling.md", COLUMNS],
  ["docs/styling.md", CLASSES],
  ["docs/styling.md", CAPPED],
  ["docs/styling.md", PANE],
  ["docs/styling.md", PHONE],
  ["docs/guides/cells-and-filters.md", LONG],
];

interface Block {
  doc: string;
  file: string | undefined;
  text: string;
}
const blocksOf = (doc: string, text: string): Block[] =>
  [
    ...text.matchAll(
      /(?:^<!-- quick start: (\S+) -->\n\n?)?^( *)(`{3,}).*\n([\s\S]*?)\n\2\3$/gm,
    ),
  ].map(([, file, , , body = ""]) => ({ doc, file, text: body }));

// Read from the folders, not from git, which knows no file of the mutation run's copy
const docs = [
  "README.md",
  "CONTRIBUTING.md",
  ...["docs", "docs/guides", "docs/api"].flatMap((folder) =>
    readdirSync(join(ROOT, folder))
      .filter((file) => file.endsWith(".md"))
      .map((file) => `${folder}/${file}`),
  ),
];
const blocks = docs.flatMap((doc) => blocksOf(doc, read(doc)));
const key = (doc: string, first: string): string => `${doc}: ${first}`;
const first = ({ text }: Block): string => text.split("\n", 1)[0] ?? "";
const block = (start: string): string => {
  const found = blocks.filter((each) => first(each).startsWith(start));
  expect(found).toHaveLength(1);
  return found[0].text;
};

// The blocks of `all` that no table names, and the names that no block has
function unheld(all: readonly Block[]): string[] {
  const others = OTHERS.map(([doc, start]) => key(doc, start));
  const isOther = (each: Block): boolean =>
    others.some((name) => key(each.doc, first(each)).startsWith(name));
  return [
    ...all
      .filter((each) => (each.file ? !TESTED[each.file] : !isOther(each)))
      .map((each) => `not held: ${key(each.doc, each.file ?? first(each))}`),
    ...Object.keys(TESTED)
      .filter((file) => !all.some((each) => each.file === file))
      .map((file) => `no such block: ${file}`),
    ...others
      .filter(
        (name) =>
          !all.some((each) => key(each.doc, first(each)).startsWith(name)),
      )
      .map((name) => `no such block: ${name}`),
  ];
}

describe("every code block of the documents is held by a test", () => {
  it("the rules of the row brought into view are those of its page", () => {
    expect(read("site/src/app.css")).toContain(block(ROW_MARK));
  });

  it("each stands in one of the two tables, and each entry has its block", () => {
    expect(blocks.length).toBeGreaterThan(40);
    expect(unheld(blocks)).toEqual([]);
  });

  it.each([
    ["without a file", "```ts\nconst added = 1;\n```\n", "const added = 1;"],
    [
      "with a file no test is named for",
      "<!-- quick start: consumer/src/lib/new.ts -->\n\n```ts\nx;\n```\n",
      "consumer/src/lib/new.ts",
    ],
  ])("a new block %s is a finding", (_name, text, named) => {
    const doc = "docs/guides/new.md";
    expect(unheld([...blocks, ...blocksOf(doc, text)])).toEqual([
      `not held: ${doc}: ${named}`,
    ]);
  });

  it.each(Object.entries(TESTED))("%s is run", (_file, [test, by]) => {
    expect(read(test)).toContain(by);
  });
});

// What the pages say stands around their blocks: the types and the values each uses
const BEFORE: Readonly<Record<string, string>> = {
  [JSON_SEND]: `import type { ConnectionRequest } from "../src/lib/connection/types.ts";
declare const request: ConnectionRequest;
declare const signal: AbortSignal;\n`,
  [AMOUNT]: `interface Item { id: string; amount: number | null }\n`,
  [TOO_MUCH]: `import type { DataTableQuery } from "../src/lib/types.ts";\n`,
  [COLUMNS]: `import type { DataTableColumn } from "../src/lib/types.ts";
interface Order { name: string; total: number }\n`,
  [CLASSES]: `import type { DataTableColumn } from "../src/lib/types.ts";
interface Order { overdue: boolean; total: number }\n`,
};
const printed = (start: string): string => `${BEFORE[start]}${block(start)}\n`;

// The names a block defines, by running its text as printed
async function run<Names>(start: string, names: string): Promise<Names> {
  const { outputText } = ts.transpileModule(
    `${printed(start)}export { ${names} };`,
    { compilerOptions: { target: ts.ScriptTarget.ESNext } },
  );
  return (await import(
    /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outputText)}`
  )) as Names;
}

describe("the blocks without a file do what their page says", () => {
  it("each has the types it is printed with, under strict", () => {
    const { config } = ts.readConfigFile(
      join(ROOT, "tsconfig.types.json"),
      (path) => ts.sys.readFile(path),
    ) as { config: unknown };
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT);
    const files = new Map(
      Object.keys(BEFORE).map((start, index) => [
        join(ROOT, `site/printed-${index}.ts`),
        `${printed(start)}export {};\n`,
      ]),
    );
    const strict = { ...options, strict: true, noEmit: true };
    const host = ts.createCompilerHost(strict);
    const disk = ts.createCompilerHost(strict);
    host.fileExists = (path) => files.has(path) || disk.fileExists(path);
    host.readFile = (path) => files.get(path) ?? disk.readFile(path);
    host.getSourceFile = (path, version, ...rest) => {
      const text = files.get(path);
      return text === undefined
        ? disk.getSourceFile(path, version, ...rest)
        : ts.createSourceFile(path, text, version);
    };
    const program = ts.createProgram([...files.keys()], strict, host);
    const findings = [...files.keys()].flatMap((path) =>
      ts
        .getPreEmitDiagnostics(program, program.getSourceFile(path))
        .map(({ messageText }) =>
          ts.flattenDiagnosticMessageText(messageText, "\n"),
        ),
    );
    expect(findings).toEqual([]);
  }, 60_000);

  it("the JSON form's send posts the request as the body", async () => {
    const fetched = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(A1({ draw: 1 })))),
    );
    vi.stubGlobal("fetch", fetched);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const text = ts.transpileModule(
      `export async function send({ request, signal }) {\n${block(JSON_SEND)}\nreturn answer.json();\n}`,
      { compilerOptions: { target: ts.ScriptTarget.ESNext } },
    ).outputText;
    const { send } = (await import(
      /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(text)}`
    )) as { send: (context: unknown) => Promise<unknown> };
    const probe = mount({ form: "json", send, columns: M, query: Q0 } as never);
    await vi.waitFor(() => expect(probe.connection.table.status).toBe("ready"));
    const [url, init] = fetched.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/connection/orders");
    expect(init).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body as string)).toMatchObject({
      draw: 1,
      start: 0,
      length: Q0.limit,
    });
  });

  describe("the limits of a public route", () => {
    // Each another word: the same one again asks nothing more
    const words = (count: number) =>
      Array.from({ length: count }, (_, n) => `w${n}`).join(" ");
    const text = (value: string) => ({ kind: "text", text: value }) as const;
    const selected = (count: number, value = "x") =>
      ({ kind: "categorical", selected: Array(count).fill(value) }) as const;
    const sort = (count: number) =>
      Array.from({ length: count }, (_, n) => ({
        id: `c${n}`,
        direction: "asc" as const,
      }));
    const filters = (count: number) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, n) => [`c${n}`, text("ab")]),
      );
    const Q = { limit: 10 };

    // Each function of the guides, as a page calls it: whether it refuses the query
    const refuses = {
      tooMuch: async (query: DataTableQuery): Promise<boolean> => {
        const { tooMuch } = await run<{
          tooMuch: (query: DataTableQuery) => boolean;
        }>(TOO_MUCH, "tooMuch");
        return tooMuch(query);
      },
      readQuery: async (query: DataTableQuery): Promise<boolean> => {
        // SvelteKit is installed in the consumer project alone; its `error` throws an object with the status
        const source = block(READ_QUERY).replace(
          'import { error } from "@sveltejs/kit";',
          "const error = (status: number) => { throw { status }; };",
        );
        const { outputText } = ts.transpileModule(source, {
          compilerOptions: { target: ts.ScriptTarget.ESNext },
        });
        const { readQuery } = (await import(
          /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outputText)}`
        )) as { readQuery: (request: Request) => Promise<unknown> };
        const body = JSON.stringify(query);
        const length = String(new TextEncoder().encode(body).length);
        return readQuery({
          headers: new Headers({ "content-length": length }),
          text: () => Promise.resolve(body),
        } as Request).then(
          (read) => {
            expect(read).toEqual(query);
            return false;
          },
          (thrown: unknown) => {
            expect(thrown).toEqual({ status: 400 });
            return true;
          },
        );
      },
    };

    describe.each(Object.entries(refuses))("%s", (_name, refused) => {
      it.each<[string, DataTableQuery]>([
        ["a page", Q],
        ["100 rows", { limit: 100 }],
        ["a sort by two columns", { ...Q, sort: sort(2) }],
        ["16 words", { ...Q, search: words(16) }],
        [
          "16 words in a filter, beside an empty search and an empty filter",
          {
            ...Q,
            search: "",
            filters: { a: selected(0), b: text(words(16)) },
          },
        ],
        [
          "five full names in quotes",
          { ...Q, search: '"Ann Lee" "Bo Li" "Cy Day" "Di Fox" "Ed Ray"' },
        ],
        [
          "words with two spaces between them",
          { ...Q, search: words(16).replaceAll(" ", "  ") },
        ],
        [
          "16 phrases of three words",
          {
            ...Q,
            search: Array.from({ length: 16 }, (_, n) => `"a b ${n}"`).join(
              " ",
            ),
          },
        ],
        [
          "a pasted title",
          {
            ...Q,
            search:
              "A study of the effect of a new drug on the risk of a stroke in men over the age of 65",
          },
        ],
        // As the field counts: code points
        ["255 emoji", { ...Q, search: "😀".repeat(255) }],
        [
          "a search and three filters of 255 emoji",
          {
            ...Q,
            search: "😀".repeat(255),
            filters: Object.fromEntries(
              ["a", "b", "c"].map((id) => [id, text("😀".repeat(255))]),
            ),
          },
        ],
        [
          "100 options of 100 letters that are not Latin",
          { ...Q, filters: { a: selected(100, "가".repeat(100)) } },
        ],
        [
          "an option of 255 letters",
          { ...Q, filters: { a: selected(1, "x".repeat(255)) } },
        ],
        ["filters on eight columns", { ...Q, filters: filters(8) }],
      ])("takes %s", async (_title, query) => {
        await expect(refused(query)).resolves.toBe(false);
      });

      it.each<[string, DataTableQuery]>([
        ["101 rows", { limit: 101 }],
        ["a sort by three columns", { ...Q, sort: sort(3) }],
        ["17 words", { ...Q, search: words(17) }],
        ["17 words in a filter", { ...Q, filters: { a: text(words(17)) } }],
        [
          "17 words in the search and the filters together",
          { ...Q, search: words(9), filters: { a: text(words(8)) } },
        ],
        // Line breaks are spaces to the search, phrases may touch, and a phrase needs a quote at a word's start
        ...["\n", "\r", "\u2028", "\u2029"].map(
          (between): [string, DataTableQuery] => [
            `17 words with ${JSON.stringify(between)} between them`,
            { ...Q, search: words(17).replaceAll(" ", between) },
          ],
        ),
        [
          "17 phrases that touch",
          { ...Q, search: `"${words(17).replaceAll(" ", '""')}"` },
        ],
        [
          "17 words between two quotes that open no phrase",
          { ...Q, search: `x"${words(17)}"` },
        ],
        [
          "a quote opened in the search and closed in a filter",
          {
            ...Q,
            search: `"${words(9)}`,
            filters: { a: text(`${words(8)}"`) },
          },
        ],
        ["256 letters", { ...Q, search: "x".repeat(256) }],
        [
          "256 letters in a filter",
          { ...Q, filters: { a: text("x".repeat(256)) } },
        ],
        ["101 options", { ...Q, filters: { a: selected(101) } }],
        [
          "an option of 256 letters",
          { ...Q, filters: { a: selected(1, "x".repeat(256)) } },
        ],
        ["filters on nine columns", { ...Q, filters: filters(9) }],
      ])("refuses %s", async (_title, query) => {
        await expect(refused(query)).resolves.toBe(true);
      });
    });
  });

  it("the amount's filterValue finds the text the cell shows, and a null stops no search", async () => {
    const { columns } = await run<{ columns: never }>(AMOUNT, "columns");
    const rows = [
      { id: "a", amount: 12.5 },
      { id: "b", amount: null },
      { id: "c", amount: 3 },
    ];
    const found = (map: never) =>
      createLocalQuery<(typeof rows)[number]>({
        rows,
        columns: map,
        locale: "en",
      })({ search: "12.50", limit: 10 }).rows.map(({ id }) => id);
    expect(found(columns)).toEqual(["a"]);
    expect(found({ amount: {} } as never)).toEqual([]);
  });

  it("the column's class and alignment, and the row's and cell's classes, reach the cells", async () => {
    const { columns } = await run<{ columns: never }>(COLUMNS, "columns");
    const classes = await run<{ rowClass: never; cellClass: never }>(
      CLASSES,
      "rowClass, cellClass",
    );
    const target = document.body.appendChild(document.createElement("div"));
    const app = render(DataTable, {
      target,
      props: {
        rows: [
          { name: "A", total: 5, overdue: true },
          { name: "B", total: -5, overdue: false },
        ],
        columns,
        ...classes,
        getRowId: ({ row }: { row: unknown }) => (row as { name: string }).name,
        caption: "Orders",
        regionLabel: "Orders",
      },
    });
    onTestFinished(async () => {
      await unmount(app);
      target.remove();
    });
    const drawn = [...target.querySelectorAll("tbody .sdt-row")].map((row) => [
      row.classList.contains("overdue"),
      ...[...row.children].map((cell) =>
        ["num", "sdt-end", "negative"].filter((name) =>
          cell.classList.contains(name),
        ),
      ),
    ]);
    expect(drawn).toEqual([
      [true, [], ["num", "sdt-end"]],
      [false, [], ["num", "sdt-end", "negative"]],
    ]);
    expect(
      target.querySelector("thead th:last-child")?.classList.contains("num"),
    ).toBe(true);
  });

  it("the policy's allowance is the consumer project's", () => {
    const flat = (text: string): string => text.replace(/\s+/g, " ");
    expect(flat(read("consumer/plain/vite.config.js"))).toContain(
      flat(block(ALLOWANCE)),
    );
  });

  it("the install lines name the package, and each pnpm command is a script of the repository", () => {
    const { name, scripts } = JSON.parse(read("package.json")) as {
      name: string;
      scripts: Record<string, string>;
    };
    expect(block(INSTALL).split("\n")).toEqual([
      `pnpm add -D ${name}`,
      `npm install -D ${name}`,
      `yarn add -D ${name}`,
    ]);
    const commands = blocks
      .filter((each) => [SCRIPTS, BROWSERS].includes(first(each)))
      .flatMap(({ text }) => text.split("\n"))
      .map((line) => line.replace(/ +#.*$/, ""))
      .filter((line) => line !== SCRIPTS && line !== BROWSERS);
    expect(commands.length).toBeGreaterThan(5);
    for (const command of commands)
      expect(scripts).toHaveProperty([command.replace(/^pnpm (run )?/, "")]);
  });
});
