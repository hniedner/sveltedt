// DOC-01 and DOC-03 to DOC-06: the real documents and files pass, and each canary row gives its finding.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  DOC_01,
  DOC_03,
  DOC_04,
  DOC_05,
  DOC_06,
  QUICK_START,
  quickStart,
  sameFiles,
} from "./check-quickstart.ts";

const ROOT = join(import.meta.dirname, "..");
const readRepo = (file: string): string =>
  readFileSync(join(ROOT, file), "utf8");

// A repository file's text, or undefined when there is no such file
const ONLY = (doc: string): typeof QUICK_START =>
  QUICK_START.filter(([d]) => d === doc);
const readIfAny = (file: string): string | undefined =>
  existsSync(join(ROOT, file)) ? readRepo(file) : undefined;

test("DOC-01: the required blocks are the README's quick start, one page of each guide and the styling guide's Tailwind block", () => {
  assert.deepEqual(DOC_01, [
    ["README.md", "consumer/src/app.css"],
    ["README.md", "consumer/src/routes/+layout.svelte"],
    ["README.md", "consumer/src/routes/+page.svelte"],
    ["README.md", "consumer/src/lib/orders.ts"],
    [
      "docs/guides/connect-a-server.md",
      "consumer/src/routes/connection/+page.svelte",
    ],
    [
      "docs/guides/cells-and-filters.md",
      "consumer/src/routes/cells/+page.svelte",
    ],
    ["docs/guides/local-rows.md", "consumer/src/routes/local/+page.svelte"],
    ["docs/guides/own-server.md", "consumer/src/routes/transport/+page.svelte"],
    ["docs/guides/panels.md", "site/src/PanelsPage.svelte"],
    ["docs/guides/linked-views.md", "site/src/LinkedLocalPage.svelte"],
    ["docs/guides/linked-views.md", "site/src/LinkedServerPage.svelte"],
    ["docs/styling.md", "consumer/src/app.css"],
  ]);
});

/** The README and every Markdown page under docs/ among the tracked files: the documents that may hold a marker. */
const scanned = (): string[] => {
  const files = execFileSync("git", ["-C", ROOT, "ls-files", "-z"], {
    encoding: "utf8",
  }).split("\0");
  return files.filter(
    (f) => f === "README.md" || (f.startsWith("docs/") && f.endsWith(".md")),
  );
};

/** The findings in the scanned documents `only` names (all when absent), each marker read against `required`. */
const realFindings = (
  required: typeof QUICK_START,
  only?: typeof QUICK_START,
): string[] => {
  const named = only && new Set(only.map(([doc]) => doc));
  return quickStart(
    Object.fromEntries(
      scanned()
        .filter((d) => !named || named.has(d))
        .map((d) => [d, readRepo(d)]),
    ),
    readIfAny,
    required,
  );
};

// @spec("DOC-01")
test("DOC-01: every marker of the real README.md and docs/ pages names an existing file whose text equals its block, and every required block is there", () => {
  assert.deepEqual(realFindings(QUICK_START), []);
});
// @spec("DOC-03")
test("DOC-03: every block of the real README.md and docs/styling.md, the documents that show the plain layout, equals its file", () => {
  assert.deepEqual(realFindings(DOC_03, DOC_03), []);
});
// @spec("DOC-05")
test("DOC-05: every block of the real docs/styling.md, the document that shows the Bootstrap layout, equals its file", () => {
  assert.deepEqual(realFindings(DOC_05, DOC_05), []);
});

test("DOC-01: the scan reaches a page that no row names, and a changed block after a marker no row lists is a finding there", () => {
  const unnamed = scanned().filter(
    (d) => !QUICK_START.some(([named]) => named === d),
  );
  assert.ok(unnamed.length > 0, "every scanned page is named by a row");
  const doc = "docs/guides/connect-a-server.md";
  const marker = "<!-- quick start: consumer/src/lib/first-page.ts -->";
  const lines = readRepo(doc).split("\n");
  const at = lines.indexOf(marker);
  assert.ok(at >= 0, `${doc} has no marker for first-page.ts`);
  assert.ok(!QUICK_START.some(([, file]) => marker.includes(file)));
  const open = lines.findIndex((l, i) => i > at && l.startsWith("```"));
  const changed = lines.map((l, i) => (i === open + 1 ? `X${l.slice(1)}` : l));
  assert.deepEqual(
    quickStart(
      {
        ...Object.fromEntries(scanned().map((d) => [d, readRepo(d)])),
        [doc]: changed.join("\n"),
      },
      readIfAny,
    ),
    [
      `${doc}:${at + 1}: the block after the marker differs from consumer/src/lib/first-page.ts`,
    ],
  );
});

test("DOC-01: a guide page without the marker of its required block is a finding", () => {
  const doc = "docs/guides/connect-a-server.md";
  const file = "consumer/src/routes/connection/+page.svelte";
  const without = readRepo(doc)
    .split("\n")
    .filter((l) => l !== `<!-- quick start: ${file} -->`)
    .join("\n");
  assert.deepEqual(quickStart({ [doc]: without }, readIfAny, ONLY(doc)), [
    `${doc} has no block marked ${file}`,
  ]);
});

// DOC-03: the plain app's root layout, which holds the import line for an application without Tailwind
const PLAIN_LAYOUT = "consumer/plain/src/routes/+layout.svelte";

test("DOC-03: the table lists the plain app's root layout in README.md and docs/styling.md", () => {
  assert.deepEqual(DOC_03, [
    ["README.md", PLAIN_LAYOUT],
    ["docs/styling.md", PLAIN_LAYOUT],
  ]);
});

// DOC-05: the Bootstrap app's root layout, which shows the import order the styling guide advises beside a framework
const BOOTSTRAP_LAYOUT = "consumer/bootstrap/src/routes/+layout.svelte";

test("DOC-05: the table lists the Bootstrap app's root layout in docs/styling.md", () => {
  assert.deepEqual(DOC_05, [["docs/styling.md", BOOTSTRAP_LAYOUT]]);
});

const LAYOUTS = [
  ["DOC-03", "README.md", PLAIN_LAYOUT],
  ["DOC-03", "docs/styling.md", PLAIN_LAYOUT],
  ["DOC-05", "docs/styling.md", BOOTSTRAP_LAYOUT],
] as const;
for (const [id, doc, layout] of LAYOUTS) {
  // The real document with the first character of the block after the layout's marker changed, or the marker taken out
  const marker = `<!-- quick start: ${layout} -->`;
  const lines = readRepo(doc).split("\n");
  const at = lines.indexOf(marker);
  test(`${id}: one character changed in ${doc}'s block of ${layout} is a finding at its marker`, () => {
    assert.ok(at >= 0, `${doc} has no marker for ${layout}`);
    const open = lines.findIndex((l, i) => i > at && l.startsWith("```"));
    const changed = lines.map((l, i) =>
      i === open + 1 ? `X${l.slice(1)}` : l,
    );
    assert.deepEqual(
      quickStart({ [doc]: changed.join("\n") }, readRepo, ONLY(doc)),
      [`${doc}:${at + 1}: the block after the marker differs from ${layout}`],
    );
  });
  test(`${id}: ${doc} without the marker of ${layout} is a finding`, () => {
    const without = lines.filter((l) => l !== marker).join("\n");
    assert.deepEqual(quickStart({ [doc]: without }, readRepo, ONLY(doc)), [
      `${doc} has no block marked ${layout}`,
    ]);
  });
}

// Each file a pair is held to is one the README's quick start shows (a README block of DOC-01)
const shownInReadme = (pairs: typeof DOC_04): void => {
  for (const [, shown] of pairs)
    assert.ok(
      DOC_01.some(([doc, file]) => doc === "README.md" && file === shown),
      `${shown} is not a README block of DOC-01`,
    );
};

// @spec("DOC-04")
test("DOC-04: the plain app's list page and list are the quick start's files, which the README shows", () => {
  assert.deepEqual(DOC_04, [
    [
      "consumer/plain/src/routes/+page.svelte",
      "consumer/src/routes/+page.svelte",
    ],
    ["consumer/plain/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
  ]);
  shownInReadme(DOC_04);
  assert.deepEqual(sameFiles(readIfAny, DOC_04), []);
});

// @spec("DOC-06")
test("DOC-06: the Bootstrap app's list page and list are the quick start's files, which the README shows", () => {
  assert.deepEqual(DOC_06, [
    [
      "consumer/bootstrap/src/routes/+page.svelte",
      "consumer/src/routes/+page.svelte",
    ],
    ["consumer/bootstrap/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
  ]);
  shownInReadme(DOC_06);
  assert.deepEqual(sameFiles(readIfAny, DOC_06), []);
});

test("DOC-04 and DOC-06 rows: equal files pass; a changed or missing file is a finding, each pair on its own", () => {
  const files: Record<string, string> = {
    "p.ts": "x\n",
    "q.ts": "x\n",
    "r.ts": "z\n",
    "s.ts": "z\n",
  };
  const pairs = [
    ["p.ts", "q.ts"],
    ["r.ts", "s.ts"],
  ] as const;
  const read = (f: string): string | undefined => files[f];
  assert.deepEqual(sameFiles(read, pairs), []);
  files["r.ts"] = "y\n";
  assert.deepEqual(sameFiles(read, pairs), ["r.ts differs from s.ts"]);
  delete files["p.ts"];
  assert.deepEqual(sameFiles(read, pairs), [
    "p.ts is missing",
    "r.ts differs from s.ts",
  ]);
  delete files["q.ts"];
  assert.deepEqual(sameFiles(read, pairs).slice(0, 2), [
    "p.ts is missing",
    "q.ts is missing",
  ]);
});

const FILES: Record<string, string> = { "a.css": "a {\n  color: red;\n}\n" };
const LIST = [["D.md", "a.css"]] as const;
const marked = (path: string, block: string, fence = "```css"): string =>
  `<!-- quick start: ${path} -->\n${fence}\n${block}${fence.replace(/\w+$/, "")}\n`;
const GOOD = marked("a.css", FILES["a.css"] ?? "");

const ROWS: {
  row: string;
  doc: string;
  expect: string[];
  list?: readonly (readonly [string, string])[];
  name?: string;
}[] = [
  { row: "the block equals the file", doc: GOOD, expect: [] },
  {
    row: "a blank line between the marker and the fence, a longer fence",
    doc: `text\n\n<!-- quick start: a.css -->\n\n${"````"}css\n${FILES["a.css"] ?? ""}${"````"}\n`,
    expect: [],
  },
  {
    row: "one character changed",
    doc: GOOD.replace("red", "rod"),
    expect: ["D.md:1: the block after the marker differs from a.css"],
  },
  {
    row: "a blank line added at the block's end",
    doc: marked("a.css", `${FILES["a.css"] ?? ""}\n`),
    expect: ["D.md:1: the block after the marker differs from a.css"],
  },
  {
    row: "no marker",
    doc: "```css\na {\n  color: red;\n}\n```\n",
    expect: ["D.md has no block marked a.css"],
  },
  {
    row: "prose between the marker and the block",
    doc: GOOD.replace("-->\n", "-->\nSome words.\n"),
    expect: ["D.md:1: the marker for a.css is not followed by a code block"],
  },
  {
    row: "an unclosed fence",
    doc: "<!-- quick start: a.css -->\n```css\na {}\n",
    expect: ["D.md:1: the marker for a.css is not followed by a code block"],
  },
  {
    row: "a second marker for the file whose block differs",
    doc: `${GOOD}\n${marked("a.css", "a {}\n")}`,
    expect: ["D.md:8: the block after the marker differs from a.css"],
  },
  {
    row: "a marker for a file that does not exist",
    doc: `${GOOD}\n${marked("a.csss", "a {}\n")}`,
    expect: ["D.md:8: the marker names a.csss, which does not exist"],
  },
  {
    row: "a document no row names, with a block that differs",
    doc: GOOD.replace("red", "rod"),
    name: "E.md",
    list: [],
    expect: ["E.md:1: the block after the marker differs from a.css"],
  },
  {
    row: "a required document that was not scanned",
    doc: GOOD,
    name: "E.md",
    expect: ["D.md is missing"],
  },
  {
    row: "two required blocks of a document that was not scanned: one finding",
    doc: GOOD,
    name: "E.md",
    list: [
      ["D.md", "a.css"],
      ["D.md", "b.css"],
    ],
    expect: ["D.md is missing"],
  },
  {
    row: "a mistyped marker before a second block",
    doc: `${GOOD}\n<!-- quick start: a.css  -->\n\n${"```"}css\na {}\n${"```"}\n`,
    expect: ["D.md:8: the line is not a well-formed marker"],
  },
];

for (const r of ROWS)
  test(`DOC-01 row: ${r.row}`, () => {
    assert.deepEqual(
      quickStart(
        { [r.name ?? "D.md"]: r.doc },
        (f) => FILES[f],
        r.list ?? LIST,
      ),
      r.expect,
    );
  });
