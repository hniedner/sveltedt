// DATA-05 to DATA-07 of spec/site.md: the synthetic-shape check.
// DATA-06 is table-driven: each row of the spec's example table is one test.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { syntheticRows } from "../site/src/dataset.ts";
import { syntheticShape, repoInput } from "./check-synthetic.ts";
import { HERE, isResult } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

const ROOT = join(HERE, "..");
const PATH = "fixtures/f.json";

/** The check on one file `f.json` holding the text as the file's whole text. */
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
  /** the file's path, when not `f.json` */
  path?: string;
  /** the rule's reserved counterparts, each in its own file */
  reserved: string[];
}

const SOURCES = [
  "github.com",
  "packagist.org",
  "pypi.org",
  "repo1.maven.org",
  "datatables.net",
];

const ROWS: Row[] = [
  {
    name: "email on a real domain",
    value: "ann@mail.com",
    reserved: ["ann@example.com", "ann@hr.example.org", "ann@Example.COM"],
  },
  {
    name: "email on a name that only ends in example.com's letters",
    value: "ann@notexample.com",
    reserved: ["ann@site.test"],
  },
  {
    name: "email on a name that only ends in a reserved name's letters",
    value: "ann@x.attest",
    reserved: [
      "ann@nowhere.invalid",
      "http://localhost/",
      "left-pad@1.3.0",
      "react@19.0.0-rc.1",
    ],
  },
  {
    name: "URL on a real host",
    value: "https://shop.io/x",
    reserved: [
      "https://api.example.net/x",
      ...SOURCES.map((s) => `https://${s}/x`),
      "git+ssh://GitHub.com/x",
    ],
  },
  {
    name: "URL of another scheme on a real host",
    value: "wss://live.shop.io/x",
    reserved: ["wss://live.example.com/x", "file:///srv/data"],
  },
  {
    name: "URL whose host cannot be read",
    value: "http://[::1",
    reserved: [],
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
    name: "email percent-encoded after an escape that does not decode",
    value: "%FF%61%6E%6E%40mail.com",
    reserved: ["%FF%61%6E%6E%40example.com"],
  },
  {
    name: "email behind a JSON escape",
    value: '"ann\\u0040mail.com"',
    asFile: true,
    reserved: ['"ann\\u0040example.com"'],
  },
  {
    name: "email as a JSON key",
    value: '{"ann@mail.com":1}',
    asFile: true,
    reserved: ['{"ann@example.com":1}'],
  },
  {
    name: "email behind a JSON escape in an upper-case .JSON file",
    value: '"ann\\u0040mail.com"',
    asFile: true,
    path: "fixtures/f.JSON",
    reserved: [],
  },
  {
    name: "email behind a JSON escape in a .jsonl file",
    value: '"ann\\u0040mail.com"',
    asFile: true,
    path: "fixtures/f.jsonl",
    reserved: [],
  },
  {
    name: "IPv4 behind a newline escape in a .jsonl file",
    value: '{"a":"x\\n10.1.2.3"}',
    asFile: true,
    path: "fixtures/f.jsonl",
    reserved: ['{"a":"x\\n192.0.2.7"}'],
  },
  {
    name: "IPv4 outside the documentation ranges",
    value: "10.1.2.3",
    reserved: [
      "192.0.2.7",
      "198.51.100.9",
      "203.0.113.9",
      "127.0.0.2",
      "Chrome/120.0.0.0",
      "v1.2.3.4",
    ],
  },
  {
    name: "IPv4 ending a sentence",
    value: "Reached from 10.1.2.3.",
    reserved: ["Reached from 192.0.2.7."],
  },
  {
    name: "IPv4 after a reserved one in a range",
    value: "192.0.2.1-10.1.2.9",
    reserved: ["192.0.2.1-192.0.2.9"],
  },
  {
    name: "IPv4 as the host of a scheme-relative URL",
    value: "//10.1.2.3/x",
    reserved: ["//192.0.2.7/x"],
  },
  {
    name: "IPv4 with leading zeros",
    value: "010.001.002.003",
    reserved: ["192.000.002.007"],
  },
  {
    name: "IPv6 standing alone outside the documentation ranges",
    value: "2001:4860::1",
    reserved: ["2001:db8::1", "3fff:fff::1", "::1"],
  },
  {
    name: "IPv6 just outside 3fff::/20",
    value: "3fff:1000::1",
    reserved: [],
  },
  {
    name: "IPv6 URL host outside the documentation ranges",
    value: "http://[2001:4860::1]/",
    reserved: ["http://[2001:db8::1]/", "http://[::1]/"],
  },
  {
    name: "URL host that the URL reads as an IPv4 address",
    value: "http://3232235777/",
    reserved: ["http://3221225991/"],
  },
  {
    name: "numeric id of a row under data",
    value: '{"data":[{"id":"42"}]}',
    asFile: true,
    reserved: ['{"data":[{"id":"r42"}]}', '{"columns":[{"id":"name"}]}'],
  },
  {
    name: "DT_RowId of a nested row under rows",
    value: '{"result":{"rows":[{"DT_RowId":"1r"}]}}',
    asFile: true,
    reserved: ['{"result":{"rows":[{"DT_RowId":"row_1"}]}}'],
  },
  {
    name: "absolute user path",
    value: "/Users/x/data",
    reserved: ["/srv/data", "https://site.example/Users/x"],
  },
  {
    name: "home path",
    value: "/home/x",
    reserved: ["https://site.example/home/x"],
  },
  { name: "web server path", value: "/var/www/x", reserved: [] },
  { name: "Windows user path", value: "C:\\Users\\x", reserved: [] },
];

for (const row of ROWS) {
  const path = row.path ?? PATH;
  const input = (v: string) => [
    { path, text: row.asFile ? v : JSON.stringify(v) },
  ];
  // @spec("DATA-06")
  test(`DATA-06: ${row.name} gives a finding naming its file, and its reserved counterparts pass`, () => {
    const found = syntheticShape(input(row.value));
    assert.equal(found.code, FINDING);
    assert.equal(found.details.length, 1, found.details.join("\n"));
    assert.ok(found.details[0]?.includes(path), found.details[0]);
    for (const ok of row.reserved) {
      const r = syntheticShape(input(ok));
      assert.deepEqual([ok, r.code, r.details], [ok, PASS, []]);
    }
  });
}

const CLEAN = { path: PATH, text: JSON.stringify("r1") };

// @spec("DATA-06")
test("DATA-06: licence and notice files are exempt", () => {
  for (const path of ["LICENSE", "sub/NOTICE.md", "a.json.license"]) {
    const r = syntheticShape([{ path, text: "ann@mail.com" }, CLEAN]);
    assert.deepEqual([path, r.code, r.details], [path, PASS, []]);
  }
});

// @spec("DATA-06")
test("DATA-06: a fixture whose name only starts like a licence is checked", () => {
  for (const path of ["LICENSE-data.json", "NOTLICENSE.json"]) {
    const r = syntheticShape([{ path, text: JSON.stringify("ann@mail.com") }]);
    assert.equal(r.code, FINDING, path);
  }
});

// @spec("DATA-06")
test("DATA-06: no file, or only exempt files, is could not check", () => {
  assert.equal(syntheticShape([]).code, CANNOT);
  assert.equal(syntheticShape([{ path: "LICENSE", text: "MIT" }]).code, CANNOT);
});

// @spec("DATA-06")
test("DATA-06: a .json file that does not parse is could not check, and the details keep the other findings", () => {
  assert.equal(syntheticShape(asFile('{"data":')).code, CANNOT);
  const r = syntheticShape([
    { path: "a.json", text: '{"data":' },
    { path: "b.json", text: JSON.stringify("ann@mail.com") },
  ]);
  assert.equal(r.code, CANNOT);
  assert.ok(
    r.details.some((d) => d.startsWith("a.json")),
    r.details.join("\n"),
  );
  assert.ok(
    r.details.some((d) => d.startsWith("b.json")),
    r.details.join("\n"),
  );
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

const tmp = mkdtempSync(join(tmpdir(), "synthetic-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
const GIT = {
  env: {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
  },
};

/** A scratch repository whose index holds `test/fixtures/<name>` for each file, with its bytes. */
function plant(files: Record<string, string | Buffer>): string {
  const dir = mkdtempSync(join(tmp, "repo-"));
  mkdirSync(join(dir, "test/fixtures"), { recursive: true });
  for (const [name, bytes] of Object.entries(files))
    writeFileSync(join(dir, "test/fixtures", name), bytes);
  execFileSync("git", ["init", "-q"], { cwd: dir, ...GIT });
  execFileSync("git", ["add", "-A"], { cwd: dir, ...GIT });
  return dir;
}

// @spec("DATA-07")
test("DATA-07: a tracked fixture deleted from the working tree is could not check, naming it", () => {
  const dir = plant({ "a.json": '"r1"', "gone.json": '"r2"' });
  rmSync(join(dir, "test/fixtures/gone.json"));
  const r = repoInput(dir);
  assert.ok(isResult(r), "repoInput gave files");
  assert.equal(r.code, CANNOT);
  assert.ok(r.summary.includes("test/fixtures/gone.json"), r.summary);
});

// @spec("DATA-07")
test("DATA-07: a tracked fixture that is not UTF-8 text is could not check, naming it", () => {
  for (const bytes of [
    Buffer.from("ann@mail.com", "utf16le"),
    Buffer.from([0xff, 0xfe, 0x61]),
  ]) {
    const r = repoInput(plant({ "a.json": '"r1"', "b.bin": bytes }));
    assert.ok(isResult(r), "repoInput gave files");
    assert.equal(r.code, CANNOT);
    assert.ok(r.summary.includes("test/fixtures/b.bin"), r.summary);
  }
});
