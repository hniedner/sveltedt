// DOC-01 of spec/package.md: the real documents pass, and each canary row gives its finding.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { HERE } from "./gate-step.ts";
import {
  DOC_01,
  DOC_03,
  DOC_04,
  QUICK_START,
  quickStart,
  sameFiles,
} from "./check-quickstart.ts";

const ROOT = join(HERE, "..");
const readRepo = (file: string): string =>
  readFileSync(join(ROOT, file), "utf8");

test("DOC-01: the table lists the quick start's files in README.md and the styling guide's Tailwind block", () => {
  assert.deepEqual(DOC_01, [
    ["README.md", "consumer/src/app.css"],
    ["README.md", "consumer/src/routes/+layout.svelte"],
    ["README.md", "consumer/src/routes/+page.svelte"],
    ["README.md", "consumer/src/lib/orders.ts"],
    ["README.md", "consumer/src/routes/connection/+page.svelte"],
    ["README.md", "consumer/src/routes/connection/orders/+server.ts"],
    ["docs/styling.md", "consumer/src/app.css"],
  ]);
});

test("DOC-01 and DOC-03: every block of the real README.md and docs/styling.md equals its consumer file", () => {
  const docs = Object.fromEntries(
    [...new Set(QUICK_START.map(([doc]) => doc))].map((doc) => [
      doc,
      readRepo(doc),
    ]),
  );
  assert.deepEqual(quickStart(docs, readRepo), []);
});

// DOC-03: the plain app's root layout, which holds the import line for an application without Tailwind
const PLAIN_LAYOUT = "consumer/plain/src/routes/+layout.svelte";

test("DOC-03: README.md and docs/styling.md each hold the plain app's root layout, and the checker reads both tables", () => {
  assert.deepEqual(DOC_03, [
    ["README.md", PLAIN_LAYOUT],
    ["docs/styling.md", PLAIN_LAYOUT],
  ]);
  assert.deepEqual(QUICK_START, [...DOC_01, ...DOC_03]);
});

test("DOC-03: one character changed in the README's plain layout block is a finding at its marker", () => {
  const readme = readRepo("README.md");
  const lines = readme.split("\n");
  const at = lines.indexOf(`<!-- quick start: ${PLAIN_LAYOUT} -->`);
  assert.ok(at >= 0, `README.md has no marker for ${PLAIN_LAYOUT}`);
  const changed = readme.replace(
    `<!-- quick start: ${PLAIN_LAYOUT} -->\n\n\`\`\`svelte\n<script`,
    `<!-- quick start: ${PLAIN_LAYOUT} -->\n\n\`\`\`svelte\n<scrypt`,
  );
  assert.notEqual(changed, readme, "the plant did not change the block");
  assert.deepEqual(quickStart({ "README.md": changed }, readRepo), [
    `README.md:${at + 1}: the block after the marker differs from ${PLAIN_LAYOUT}`,
  ]);
});

test("DOC-04: the plain app's list page and list are the quick start's files, which the README shows", () => {
  assert.deepEqual(DOC_04, [
    [
      "consumer/plain/src/routes/+page.svelte",
      "consumer/src/routes/+page.svelte",
    ],
    ["consumer/plain/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
  ]);
  for (const [, shown] of DOC_04)
    assert.ok(
      DOC_01.some(([doc, file]) => doc === "README.md" && file === shown),
      `${shown} is not a README block of DOC-01`,
    );
  const read = (file: string): string =>
    existsSync(join(ROOT, file)) ? readRepo(file) : "";
  assert.deepEqual(sameFiles(read), []);
});

test("DOC-04 rows: equal files pass; one character changed, or a missing file, is a finding", () => {
  const files: Record<string, string> = { "p.ts": "x\n", "q.ts": "x\n" };
  const pairs = [["p.ts", "q.ts"]] as const;
  const read = (f: string): string => files[f] ?? "";
  assert.deepEqual(sameFiles(read, pairs), []);
  files["p.ts"] = "y\n";
  assert.deepEqual(sameFiles(read, pairs), ["p.ts differs from q.ts"]);
  delete files["p.ts"];
  assert.deepEqual(sameFiles(read, pairs), ["p.ts differs from q.ts"]);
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
