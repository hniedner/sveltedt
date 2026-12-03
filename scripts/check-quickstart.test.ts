// DOC-01 of spec/package.md: the real documents pass, and each canary row gives its finding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { HERE } from "./gate-step.ts";
import { QUICK_START, quickStart } from "./check-quickstart.ts";

const ROOT = join(HERE, "..");
const readRepo = (file: string): string =>
  readFileSync(join(ROOT, file), "utf8");

test("DOC-01: the table lists the quick start's files in README.md and the styling guide's Tailwind block", () => {
  assert.deepEqual(QUICK_START, [
    ["README.md", "consumer/src/app.css"],
    ["README.md", "consumer/src/routes/+layout.svelte"],
    ["README.md", "consumer/src/routes/+page.svelte"],
    ["README.md", "consumer/src/lib/orders.ts"],
    ["README.md", "consumer/src/routes/connection/+page.svelte"],
    ["README.md", "consumer/src/routes/connection/orders/+server.ts"],
    ["docs/styling.md", "consumer/src/app.css"],
  ]);
});

test("DOC-01: every block of the real README.md and docs/styling.md equals its consumer file", () => {
  const docs = Object.fromEntries(
    [...new Set(QUICK_START.map(([doc]) => doc))].map((doc) => [
      doc,
      readRepo(doc),
    ]),
  );
  assert.deepEqual(quickStart(docs, readRepo), []);
});

const FILES: Record<string, string> = { "a.css": "a {\n  color: red;\n}\n" };
const LIST = [["D.md", "a.css"]] as const;
const marked = (path: string, block: string, fence = "```css"): string =>
  `<!-- quick start: ${path} -->\n${fence}\n${block}${fence.replace(/\w+$/, "")}\n`;
const GOOD = marked("a.css", FILES["a.css"] ?? "");

const ROWS: { row: string; doc: string; expect: string[] }[] = [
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
    row: "a marker for a file the table does not list for the document",
    doc: `${GOOD}\n${marked("a.csss", "a {}\n")}`,
    expect: [
      "D.md:8: the marker names a.csss, which DOC-01 does not list for D.md",
    ],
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
      quickStart({ "D.md": r.doc }, (f) => FILES[f] ?? "", LIST),
      r.expect,
    );
  });
