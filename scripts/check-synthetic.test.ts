// DATA-05 to DATA-07 of spec/site.md: the synthetic-shape check.
// DATA-06 is table-driven: each row of the spec's example table is one test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { syntheticRows } from "../site/src/dataset.ts";
import { syntheticShape, repoInput } from "./check-synthetic.ts";
import { HERE, isResult } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

const ROOT = join(HERE, "..");
const PATH = "fixtures/f.json";

/** The check on one file `f.json` holding the value as a JSON string, or as the file's whole text. */
const asString = (value: string) => [
  { path: PATH, text: JSON.stringify(value) },
];
const asFile = (text: string) => [{ path: PATH, text }];

// @spec("DATA-05")
test("DATA-05: the dataset's rows pass the check", () => {
  const rows = [
    { path: "rows.json", text: JSON.stringify(syntheticRows(50_000)) },
  ];
  const r = syntheticShape(rows);
  assert.deepEqual([r.code, r.details], [PASS, []]);
});

interface Row {
  name: string;
  value: string;
  /** the value is the whole file text, not a JSON string */
  asFile?: boolean;
  /** the rule's reserved counterparts, each in its own file */
  reserved: string[];
}

const ROWS: Row[] = [
  {
    name: "email on a real domain",
    value: "ann@mail.com",
    reserved: ["ann@example.com", "ann@hr.example.org"],
  },
  {
    name: "email on a name that only ends in example.com's letters",
    value: "ann@notexample.com",
    reserved: ["ann@site.test"],
  },
  {
    name: "URL on a real host",
    value: "https://shop.io/x",
    reserved: ["https://api.example.net/x", "https://github.com/x"],
  },
  {
    name: "email on a cited source (allowed in URLs only)",
    value: "ann@github.com",
    reserved: ["https://github.com/ann"],
  },
  {
    name: "email percent-encoded (after percent-decoding)",
    value: "ann%40mail.com",
    reserved: ["ann%40example.com"],
  },
  {
    name: "IPv4 outside the documentation ranges",
    value: "10.1.2.3",
    reserved: ["192.0.2.7"],
  },
  {
    name: "IPv6 URL host outside the documentation ranges",
    value: "http://[2001:4860::1]/",
    reserved: ["http://[2001:db8::1]/", "http://[::1]/"],
  },
  {
    name: "numeric id of a row under data",
    value: '{"data":[{"id":"42"}]}',
    asFile: true,
    reserved: ['{"data":[{"id":"r42"}]}', '{"columns":[{"id":"name"}]}'],
  },
  {
    name: "absolute user path",
    value: "/Users/x/data",
    reserved: ["/srv/data"],
  },
];

for (const row of ROWS) {
  const input = (v: string) => (row.asFile ? asFile(v) : asString(v));
  // @spec("DATA-06")
  test(`DATA-06: ${row.name} gives a finding naming its file, and its reserved counterparts pass`, () => {
    const found = syntheticShape(input(row.value));
    assert.equal(found.code, FINDING);
    assert.equal(found.details.length, 1);
    assert.ok(found.details[0]?.includes(PATH), found.details[0]);
    for (const ok of row.reserved) {
      const r = syntheticShape(input(ok));
      assert.deepEqual([ok, r.code, r.details], [ok, PASS, []]);
    }
  });
}

// @spec("DATA-06")
test("DATA-06: a licence file is exempt", () => {
  const r = syntheticShape([{ path: "LICENSE", text: "ann@mail.com" }]);
  assert.deepEqual([r.code, r.details], [PASS, []]);
});

// @spec("DATA-06")
test("DATA-06: no file is could not check", () => {
  assert.equal(syntheticShape([]).code, CANNOT);
});

// @spec("DATA-06")
test("DATA-06: a .json file that does not parse is could not check", () => {
  assert.equal(syntheticShape(asFile('{"data":')).code, CANNOT);
});

// @spec("DATA-07")
test("DATA-07: the repository's fixtures pass the check", () => {
  const input = repoInput(ROOT);
  assert.ok(!isResult(input), "repoInput gave a result, not files");
  const r = syntheticShape(input);
  assert.deepEqual([r.code, r.details], [PASS, []]);
});

// @spec("DATA-07")
test("DATA-07: the check reads every file git tracks under test/fixtures", () => {
  const input = repoInput(ROOT);
  assert.ok(!isResult(input), "repoInput gave a result, not files");
  const ls = spawnSync("git", ["-C", ROOT, "ls-files", "test/fixtures"], {
    encoding: "utf8",
  });
  assert.equal(ls.status, 0);
  const tracked = ls.stdout.split("\n").filter(Boolean).sort();
  assert.ok(tracked.length > 0, "no tracked fixture to compare with");
  assert.deepEqual(input.map((f) => f.path).sort(), tracked);
});
