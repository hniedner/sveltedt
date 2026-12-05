// Tests for check-package.ts. The statements are pure functions of the tarball's contents, so they are called on a
// synthetic good package; the build and pack are run once through the script on the real repository.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import {
  analyse,
  attwProblems,
  CANARIES,
  check,
  missedCanaries,
  nodeImport,
  nodeImportCheck,
  nodeImportFindings,
  unfinished,
  planted,
  publintProblems,
  runnable,
  verdict,
} from "./check-package.ts";
import type { Canary, Contents, NodeImport, Repo } from "./check-package.ts";

const REPO: Repo = {
  license: Buffer.from("MIT License\n"),
  notice: Buffer.from("Notices\n"),
};
const MANIFEST = {
  name: "@coding_doc/sveltedt",
  type: "module",
  repository: {
    type: "git",
    url: "git+https://github.com/hniedner/sveltedt.git",
  },
  exports: {
    ".": { types: "./dist/index.d.ts", svelte: "./dist/index.js" },
    "./styles.css": {
      style: "./dist/styles.css",
      default: "./dist/styles.css",
    },
    "./connection": {
      types: "./dist/connection/index.d.ts",
      svelte: "./dist/connection/index.js",
    },
    "./local": {
      types: "./dist/local/index.d.ts",
      svelte: "./dist/local/index.js",
    },
    "./query": {
      types: "./dist/local/query.d.ts",
      default: "./dist/local/query.js",
    },
  },
};
const GOOD: Contents = new Map(
  Object.entries({
    "package.json": JSON.stringify(MANIFEST),
    "README.md": "readme",
    LICENSE: REPO.license.toString(),
    NOTICE: REPO.notice.toString(),
    "dist/index.js": 'export { default as A } from "./A.svelte";\n',
    "dist/index.d.ts": "export {};\n",
    "dist/A.svelte": "<div></div>\n",
    "dist/A.svelte.d.ts": "export {};\n",
    "dist/styles.css": ".sdt {}\n",
    "dist/connection/index.js": "export {};\n",
    "dist/connection/index.d.ts": "export {};\n",
    "dist/local/index.js": "export {};\n",
    "dist/local/index.d.ts": "export {};\n",
    "dist/local/query.js": "export {};\n",
    "dist/local/query.d.ts": "export {};\n",
  }).map(([k, v]) => [k, Buffer.from(v)]),
);
const found = (c: Contents, id: string): string[] =>
  analyse(c, REPO)
    .filter((f) => f.id === id)
    .map((f) => f.message);

test("the synthetic good package gives no finding, and every canary row gives its stated result", () => {
  assert.deepEqual(analyse(GOOD, REPO), []);
  assert.deepEqual(missedCanaries(GOOD, REPO), []);
});
for (const k of CANARIES)
  test(`${k.id} row: ${k.row} is ${k.found ? "a finding" : "not a finding"}`, () => {
    assert.equal(found(k.plant(GOOD), k.id).length > 0, k.found);
  });

// REL-08 of spec/release.md, over the same packed manifest: each row's findings, by the field they name
const REPO_URL = "git+https://github.com/hniedner/sveltedt.git";
const url = (u: unknown) => ({ repository: { type: "git", url: u } });
for (const [row, change, causes] of [
  ["the repository as an object with the exact URL", url(REPO_URL), []],
  ["no repository", { repository: undefined }, ["repository"]],
  ["repository null", { repository: null }, ["repository"]],
  ["the repository as a string", { repository: REPO_URL }, ["repository"]],
  [
    "the URL in other case",
    url(REPO_URL.replace("hniedner", "HNiedner")),
    ["repository"],
  ],
  ["the URL without git+", url(REPO_URL.slice(4)), ["repository"]],
  ["the URL without .git", url(REPO_URL.slice(0, -4)), ["repository"]],
  [
    "an ssh URL",
    url("git+ssh://git@github.com/hniedner/sveltedt.git"),
    ["repository"],
  ],
  ["no URL", url(undefined), ["repository"]],
  ['"private": true', { private: true }, ["private"]],
  ['"private": false', { private: false }, ["private"]],
  [
    '"private": null and no repository',
    { private: null, repository: undefined },
    ["repository", "private"],
  ],
] as [string, object, string[]][])
  test(`REL-08: ${row} gives ${causes.length ? causes.join(" and ") + " findings" : "no finding"}`, () => {
    const m = {
      ...JSON.parse(GOOD.get("package.json")?.toString() ?? "{}"),
      ...change,
    } as object;
    const c = new Map(GOOD).set("package.json", Buffer.from(JSON.stringify(m)));
    const got = found(c, "REL-08");
    assert.equal(got.length, causes.length, got.join("\n"));
    causes.forEach((cause, i) =>
      assert.match(got[i], new RegExp(`^"?${cause}`)),
    );
  });

test("PKG-01: the finding names the condition and the path", () => {
  const c = new Map(GOOD).set(
    "package.json",
    Buffer.from(
      JSON.stringify({
        exports: { ".": { types: "./dist/a.d.ts", svelte: "./src/a.ts" } },
      }),
    ),
  );
  assert.deepEqual(found(c, "PKG-01"), [
    "svelte is ./src/a.ts, not under ./dist/",
  ]);
});
test("PKG-07: the finding names the file and the specifier, in any import or re-export form", () => {
  const c = new Map(GOOD).set(
    "dist/A.svelte",
    Buffer.from(
      'import {\n  a,\n} from "../x/y.ts";\nexport * from "./z.ts";\nconst m = import("./w.ts");\nimport "./v.ts";\nimport { ok } from "./fine.js";\nimport u from "pkg/x.ts";\n',
    ),
  );
  assert.deepEqual(found(c, "PKG-07"), [
    "dist/A.svelte imports ../x/y.ts",
    "dist/A.svelte imports ./z.ts",
    "dist/A.svelte imports ./w.ts",
    "dist/A.svelte imports ./v.ts",
  ]);
});
test("PKG-07: only .svelte and .js files are run, declarations are not", () => {
  assert.deepEqual(runnable(GOOD).sort(), [
    "dist/A.svelte",
    "dist/connection/index.js",
    "dist/index.js",
    "dist/local/index.js",
    "dist/local/query.js",
  ]);
  assert.deepEqual(runnable(new Map([["dist/a.d.ts", Buffer.from("x")]])), []);
});

const withFields = (extra: Record<string, unknown>): Contents =>
  new Map(GOOD).set(
    "package.json",
    Buffer.from(JSON.stringify({ ...MANIFEST, ...extra })),
  );

test("PKG-08: a package with ordinary dependencies and peer dependencies gives no finding at all", () => {
  const c = withFields({
    dependencies: { "esm-env": "^1.2.1" },
    peerDependencies: { svelte: "^5.57.1" },
  });
  assert.deepEqual(analyse(c, REPO), []);
});

const LINK_ROWS: [string, string, string][] = [
  ["dependencies", "esm-env", "workspace:^"],
  ["dependencies", "esm-env", "link:../esm-env"],
  ["dependencies", "esm-env", "file:../esm-env-1.2.1.tgz"],
  ["dependencies", "esm-env", "./esm-env"],
  ["dependencies", "esm-env", "catalog:"],
  ["optionalDependencies", "x", "portal:../x"],
  ["peerDependencies", "svelte", "workspace:*"],
  ["dependencies", "x", "git+file:///srv/x.git"],
  ["dependencies", "x", "/srv/x"],
  ["dependencies", "x", "~/x"],
  ["dependencies", "x", "../x"],
  ["dependencies", "x", " link:../x"],
  ["dependencies", "x", "LINK:../x"],
  ["dependencies", "x", "C:\\x"],
  ["dependencies", "x", "c:/x"],
  ["dependencies", "x", "\\\\srv\\x"],
  ["dependencies", "x", "x-1.0.0.tgz"],
  ["dependencies", "x", "npm:x@file:../x"],
  ["dependencies", "x", "npm:@scope/x@workspace:*"],
];
for (const [field, name, value] of LINK_ROWS)
  test(`PKG-08: ${field} ${name} ${value} is a finding naming the field, the name and the value`, () => {
    const c = withFields({ [field]: { [name]: value } });
    assert.deepEqual(found(c, "PKG-08"), [
      `${field}.${name} is ${value}, a local or workspace link`,
    ]);
  });

for (const value of [
  "^1.2.1",
  "~1.2.1",
  "npm:esm-env@1.2.2",
  "npm:@scope/esm-env@~1.2.2",
  "https://example.test/esm-env",
  "https://example.test/dir/file:x/esm-env-1.2.1.tgz",
  "1.2.1 || link:x",
])
  test(`PKG-08: dependencies esm-env ${value} is not a link`, () => {
    assert.deepEqual(
      found(withFields({ dependencies: { "esm-env": value } }), "PKG-08"),
      [],
    );
  });

test("PKG-08: a link in devDependencies is not read, and one in dependencies beside it is still found", () => {
  assert.deepEqual(
    found(withFields({ devDependencies: { x: "workspace:*" } }), "PKG-08"),
    [],
  );
  assert.deepEqual(
    found(
      withFields({
        devDependencies: { x: "workspace:*" },
        dependencies: { y: "link:../y" },
      }),
      "PKG-08",
    ),
    ["dependencies.y is link:../y, a local or workspace link"],
  );
});

test("PKG-08: every link in every field read is reported, in field order and then key order", () => {
  const c = withFields({
    dependencies: { a: "link:../a", ok: "^1.0.0", b: "workspace:^" },
    peerDependencies: { c: "file:../c" },
  });
  assert.deepEqual(found(c, "PKG-08"), [
    "dependencies.a is link:../a, a local or workspace link",
    "dependencies.b is workspace:^, a local or workspace link",
    "peerDependencies.c is file:../c, a local or workspace link",
  ]);
});

for (const [field, bad] of [
  ["dependencies", ["esm-env"]],
  ["peerDependencies", "svelte"],
  ["optionalDependencies", null],
  ["dependencies", { "esm-env": 1 }],
] as [string, unknown][])
  test(`PKG-08: ${field} ${JSON.stringify(bad)} is a finding: not a mapping of names to strings`, () => {
    assert.deepEqual(found(withFields({ [field]: bad }), "PKG-08"), [
      `${field} is not a mapping of names to strings`,
    ]);
  });

test("PKG-05: a condition besides style and default, and two different files, are findings", () => {
  const manifest = (styles: unknown): Contents =>
    new Map(GOOD).set(
      "package.json",
      Buffer.from(JSON.stringify({ exports: { "./styles.css": styles } })),
    );
  assert.deepEqual(
    found(
      manifest({
        style: "./dist/styles.css",
        default: "./dist/styles.css",
        import: "./dist/styles.css",
      }),
      "PKG-05",
    ),
    ["the condition import is neither style nor default"],
  );
  assert.deepEqual(
    found(
      manifest({ style: "./dist/styles.css", default: "./dist/A.svelte" }),
      "PKG-05",
    ),
    ["style and default name different files"],
  );
});
test("PKG-06: a condition besides types and svelte, an absent set and a file the tarball lacks are findings", () => {
  const manifest = (connection: unknown): Contents =>
    new Map(GOOD).set(
      "package.json",
      Buffer.from(JSON.stringify({ exports: { "./connection": connection } })),
    );
  assert.deepEqual(
    found(
      manifest({
        types: "./dist/connection/index.d.ts",
        svelte: "./dist/connection/index.js",
        default: "./dist/connection/index.js",
      }),
      "PKG-06",
    ),
    ["the condition default is neither types nor svelte"],
  );
  assert.deepEqual(found(manifest(undefined), "PKG-06"), [
    'exports["./connection"] is not a set of conditions',
  ]);
  assert.deepEqual(
    found(
      manifest({
        types: "./dist/connection/missing.d.ts",
        svelte: "./dist/connection/index.js",
      }),
      "PKG-06",
    ),
    ["dist/connection/missing.d.ts is not in the tarball"],
  );
  assert.deepEqual(
    found(manifest({ svelte: "./dist/connection/index.js" }), "PKG-06"),
    ["no types condition"],
  );
  assert.deepEqual(
    found(manifest({ types: "./dist/connection/index.d.ts" }), "PKG-06"),
    ["no svelte condition"],
  );
  assert.deepEqual(
    found(
      manifest({
        types: "./dist/connection/missing.js",
        svelte: "./dist/connection/missing.js",
      }),
      "PKG-06",
    ),
    ["dist/connection/missing.js is not in the tarball"],
  );
});
// PKG-09 and PKG-10: the rows of each table run as canaries (above); these pin what only the pairing finds, by its
// message, and that a broken set of conditions is reported as such before any pairing is read
const withPath = (subpath: string, value: unknown): Contents =>
  new Map(GOOD).set(
    "package.json",
    Buffer.from(
      JSON.stringify({ exports: { ...MANIFEST.exports, [subpath]: value } }),
    ),
  );
test("PKG-09: ./local's types naming another file the tarball holds is one finding that names both files", () => {
  assert.deepEqual(
    found(
      withPath("./local", {
        types: "./dist/connection/index.d.ts",
        svelte: "./dist/local/index.js",
      }),
      "PKG-09",
    ),
    [
      "types is ./dist/connection/index.d.ts, not ./dist/local/index.d.ts, the declarations of ./dist/local/index.js",
    ],
  );
});
test("PKG-10: ./query's types naming the wrapper's declarations is one finding that names both files", () => {
  assert.deepEqual(
    found(
      withPath("./query", {
        types: "./dist/local/index.d.ts",
        default: "./dist/local/query.js",
      }),
      "PKG-10",
    ),
    [
      "types is ./dist/local/index.d.ts, not ./dist/local/query.d.ts, the declarations of ./dist/local/query.js",
    ],
  );
});
test("PKG-10: svelte in place of default is reported as the conditions, not as a pairing", () => {
  assert.deepEqual(
    found(
      withPath("./query", {
        types: "./dist/local/query.d.ts",
        svelte: "./dist/local/query.js",
      }),
      "PKG-10",
    ),
    [
      "no default condition",
      "the condition svelte is neither types nor default",
    ],
  );
});

// PKG-11: the findings over what one plain node process printed, over hand-made answers
const PROBE = "/nonexistent/probe";
const QUERY_URL = pathToFileURL(
  join(PROBE, "node_modules/@coding_doc/sveltedt/dist/local/query.js"),
).href;
const answer = (change: Record<string, unknown> = {}): NodeImport => ({
  status: 0,
  stdout: `${JSON.stringify({
    resolved: QUERY_URL,
    rows: ["r0", "r1"],
    total: 25,
    unfilteredTotal: 25,
    ...change,
  })}\n`,
  stderr: "",
});
test("PKG-11: a resolved path inside the folder's package and the answer r0, r1, 25, 25 give no finding", () => {
  assert.deepEqual(nodeImportFindings(answer(), PROBE), []);
});
test("PKG-11: a path resolved outside the folder's node_modules is one finding", () => {
  for (const resolved of [
    "file:///nonexistent/repo/src/lib/local/query.ts",
    pathToFileURL(
      "/nonexistent/other/node_modules/@coding_doc/sveltedt/dist/local/query.js",
    ).href,
    pathToFileURL(join(PROBE, "dist/local/query.js")).href,
    // The right package, another of its files: an index that re-exports the module, which PKG-10's pairing allows
    pathToFileURL(
      join(PROBE, "node_modules/@coding_doc/sveltedt/dist/local/index.js"),
    ).href,
  ])
    assert.equal(nodeImportFindings(answer({ resolved }), PROBE)?.length, 1);
});
test("PKG-11: ERR_PACKAGE_PATH_NOT_EXPORTED on stderr with exit 1 is a finding that names the code", () => {
  const found = nodeImportFindings(
    {
      status: 1,
      stdout: "",
      stderr:
        "node:internal/modules/esm/resolve:314\n    return new ERR_PACKAGE_PATH_NOT_EXPORTED(\n" +
        "Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './query' is not defined by \"exports\"\n",
    },
    PROBE,
  );
  assert.equal(found?.length, 1);
  assert.equal(found?.[0]?.id, "PKG-11");
  assert.match(found?.[0]?.message ?? "", /ERR_PACKAGE_PATH_NOT_EXPORTED/);
});
test("PKG-11: another failure of the import, with no error code, is a finding that names its error line", () => {
  const found = nodeImportFindings(
    {
      status: 1,
      stdout: "",
      stderr:
        "file:///x/dist/local/query.js:3\n    const = 1;\n          ^\n\nSyntaxError: Unexpected token '='\n",
    },
    PROBE,
  );
  assert.deepEqual(found, [
    {
      id: "PKG-11",
      message: "the import failed: SyntaxError: Unexpected token '='",
    },
  ]);
});
test("PKG-11: the error named is the thrown error's own line, not a path or a source line that holds the word", () => {
  const found = nodeImportFindings(
    {
      status: 1,
      stdout: "",
      stderr:
        "file:///x/node_modules/@coding_doc/sveltedt/dist/ErrorBoundary.js:3\n" +
        "  throw new TypeError('boom'); // an Error: here\n\nTypeError: boom\n    at file:///x/Error.js:3:9\n",
    },
    PROBE,
  );
  assert.deepEqual(
    found?.map((f) => f.message),
    ["the import failed: TypeError: boom"],
  );
});
for (const [row, change] of [
  ["rows r0, r2", { rows: ["r0", "r2"] }],
  ["no rows", { rows: [] }],
  ["total 24", { total: 24 }],
  ["unfilteredTotal 24", { unfilteredTotal: 24 }],
] as [string, Record<string, unknown>][])
  test(`PKG-11: a wrong answer (${row}) is one finding`, () => {
    const found = nodeImportFindings(answer(change), PROBE);
    assert.equal(found?.length, 1);
    assert.equal(found?.[0]?.id, "PKG-11");
  });
for (const [row, r] of [
  [
    "node did not start (status null)",
    { status: null, stdout: "", stderr: "" },
  ],
  ["exit 0 and nothing printed", { status: 0, stdout: "", stderr: "" }],
  [
    "exit 0 and text that is not JSON",
    { status: 0, stdout: "hello\n", stderr: "" },
  ],
] as [string, NodeImport][])
  test(`PKG-11: ${row} cannot be checked`, () => {
    assert.equal(nodeImportFindings(r, PROBE), undefined);
  });

// PKG-11 run for real: node in a new folder, over a tarball's contents holding only a manifest and the module
const QUERY_JS =
  "export function createLocalQuery({ rows }) {\n" +
  "  return ({ offset = 0, limit }) => ({\n" +
  "    rows: rows.slice(offset, offset + limit),\n" +
  "    total: rows.length,\n" +
  "    unfilteredTotal: rows.length,\n" +
  "  });\n}\n";
const probeContents = (query: Record<string, string>): Contents =>
  new Map(
    Object.entries({
      "package.json": JSON.stringify({
        name: "@coding_doc/sveltedt",
        type: "module",
        exports: { "./query": query },
      }),
      "dist/local/query.js": QUERY_JS,
    }).map(([k, v]) => [k, Buffer.from(v)]),
  );
const runProbe = (c: Contents) => {
  const folder = mkdtempSync(join(tmpdir(), "node-import-"));
  try {
    return nodeImportFindings(nodeImport(c, folder), folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};
test("PKG-11: node imports createLocalQuery from the folder's installed package, resolved there, and answers", () => {
  assert.deepEqual(
    runProbe(
      probeContents({
        types: "./dist/local/query.d.ts",
        default: "./dist/local/query.js",
      }),
    ),
    [],
  );
});
test("PKG-11: a manifest with svelte in place of default fails the import with ERR_PACKAGE_PATH_NOT_EXPORTED", () => {
  const found = runProbe(
    probeContents({
      types: "./dist/local/query.d.ts",
      svelte: "./dist/local/query.js",
    }),
  );
  assert.equal(found?.length, 1);
  assert.match(found?.[0]?.message ?? "", /ERR_PACKAGE_PATH_NOT_EXPORTED/);
});

const GOOD_QUERY = {
  types: "./dist/local/query.d.ts",
  default: "./dist/local/query.js",
};
test("PKG-11: under a folder whose manifest bears the package's own name, the import still resolves to the folder's install", () => {
  // Node resolves a package's own name to itself first (self-reference): without the probe's own manifest, this
  // parent's self.js, a wrong answer, would be imported
  const parent = mkdtempSync(join(tmpdir(), "node-import-self-"));
  try {
    writeFileSync(
      join(parent, "package.json"),
      JSON.stringify({
        name: "@coding_doc/sveltedt",
        type: "module",
        exports: { "./query": "./self.js" },
      }),
    );
    writeFileSync(
      join(parent, "self.js"),
      "export const createLocalQuery = () => () => ({ rows: [], total: 0, unfilteredTotal: 0 });\n",
    );
    const folder = join(parent, "probe");
    mkdirSync(folder);
    assert.deepEqual(
      nodeImportFindings(nodeImport(probeContents(GOOD_QUERY), folder), folder),
      [],
    );
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
const checkProbe = (c: Contents) => {
  const dir = mkdtempSync(join(tmpdir(), "node-import-check-"));
  try {
    return nodeImportCheck(c, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const withQueryJs = (text: string): Contents =>
  new Map(probeContents(GOOD_QUERY)).set(
    "dist/local/query.js",
    Buffer.from(text + QUERY_JS),
  );
test("PKG-11: a run that did not finish says why: the spawn error, else the signal; a finished run says nothing", () => {
  assert.equal(
    unfinished({ status: null, error: new Error("spawnSync node ETIMEDOUT") }),
    "node did not finish: spawnSync node ETIMEDOUT\n",
  );
  assert.equal(
    unfinished({ status: null, signal: "SIGKILL" }),
    "node did not finish: killed by SIGKILL\n",
  );
  assert.equal(unfinished({ status: 1, signal: null }), "");
});
test("PKG-11 in the check: the good contents pass, with both canary rows found", () => {
  assert.equal(checkProbe(probeContents(GOOD_QUERY)), undefined);
});
test("PKG-11 in the check: a module that imports a file the tarball lacks is a finding", () => {
  const r = checkProbe(withQueryJs('import "./nope.js";\n'));
  assert.equal(r?.code, FINDING);
  assert.match(r?.details.join("\n") ?? "", /PKG-11 .*ERR_MODULE_NOT_FOUND/);
});
test("PKG-11 in the check: output that is not the answer alone cannot be checked", () => {
  const r = checkProbe(withQueryJs('console.log("loaded");\n'));
  assert.equal(r?.code, CANNOT);
});

test("PKG-04: the finding names the file and how it differs", () => {
  const c = new Map(GOOD).set("NOTICE", Buffer.from("x"));
  c.delete("LICENSE");
  assert.deepEqual(found(c, "PKG-04"), [
    "LICENSE is not in the tarball",
    "NOTICE differs from the repository's",
  ]);
});
test("PKG-03: the finding names the file and what is wrong with it", () => {
  const c = new Map(GOOD).set("dist/a.test.js", Buffer.from("x"));
  assert.deepEqual(found(c, "PKG-03"), ["dist/a.test.js: a test file"]);
  c.set("dist/app.css", Buffer.from("x")); // named as a second stylesheet, not only as not listed
  assert.ok(
    found(c, "PKG-03").includes("dist/app.css: a second stylesheet (THEME-04)"),
  );
});

// publint and attw run on tarballs made from the synthetic package, each under a name in a new folder
const ROOT = join(HERE, "..");
const tmp = mkdtempSync(join(tmpdir(), "package-tools-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
const withManifest = (change: (m: Record<string, unknown>) => void): string => {
  const m = JSON.parse(GOOD.get("package.json")?.toString() ?? "") as Record<
    string,
    unknown
  >;
  change(m);
  return planted(
    new Map(GOOD).set("package.json", Buffer.from(JSON.stringify(m))),
    tmp,
    `t${String(Math.random()).slice(2)}`,
  );
};
test("PKG-02: publint reports nothing on the good package, an error for a missing file and a warning for a bad repository", () => {
  assert.deepEqual(
    publintProblems(
      ROOT,
      withManifest(() => {}),
    ),
    [],
  );
  const missing = publintProblems(
    ROOT,
    withManifest((m) => {
      (m.exports as Record<string, Record<string, string>>)["."].svelte =
        "./dist/missing.js";
    }),
  );
  assert.match(missing?.join("\n") ?? "", /^Errors: 1\. .*missing\.js/m);
  const repository = publintProblems(
    ROOT,
    withManifest((m) => {
      m.repository = "not a url";
    }),
  );
  assert.match(repository?.join("\n") ?? "", /^Warnings: 1\. pkg\.repository/m);
});
test("PKG-02: a tarball with no package is could not check, not a pass", () => {
  assert.equal(
    publintProblems(
      ROOT,
      planted(new Map([["x.txt", Buffer.from("x")]]), tmp, "none"),
    ),
    undefined,
  );
});
test("attw: nothing on the good package, a problem for a types file the tarball lacks", () => {
  assert.deepEqual(
    attwProblems(
      ROOT,
      withManifest(() => {}),
    ),
    [],
  );
  const bad = attwProblems(
    ROOT,
    withManifest((m) => {
      (m.exports as Record<string, Record<string, string>>)["."].types =
        "./dist/missing.d.ts";
    }),
  );
  assert.ok(bad && bad.length > 0);
  assert.equal(
    attwProblems(
      ROOT,
      planted(new Map([["x.txt", Buffer.from("x")]]), tmp, "none2"),
    ),
    undefined,
  );
});
test("the verdict: pass, finding, and could not check for an unreadable manifest or no file to read", () => {
  assert.equal(verdict(GOOD, REPO).code, PASS);
  const noManifest = new Map(GOOD).set("package.json", Buffer.from("{"));
  assert.match(
    verdict(noManifest, REPO).summary,
    /package\.json cannot be read/,
  );
  const onlyTypes = new Map(
    [...GOOD].filter(([p]) => !/\.(?:svelte|js)$/.test(p)),
  );
  const r = verdict(onlyTypes, REPO);
  assert.equal(r.code, CANNOT);
  assert.match(r.summary, /no \.svelte or \.js file/);
});
test("a canary row that gives another result than its stated one makes the verdict could not check", () => {
  const noop: Canary = {
    id: "PKG-03",
    row: "a row that plants nothing but says it is found",
    plant: (c) => c,
    found: true,
  };
  const loud: Canary = {
    id: "PKG-03",
    row: "a row that plants a stray file but says it passes",
    plant: (c) => new Map(c).set(".npmrc", Buffer.from("x")),
    found: false,
  };
  assert.deepEqual(missedCanaries(GOOD, REPO, [noop, loud]), [
    'PKG-03 row "a row that plants nothing but says it is found": not found',
    'PKG-03 row "a row that plants a stray file but says it passes": found',
  ]);
  const r = verdict(GOOD, REPO, [noop]);
  assert.equal(r.code, CANNOT);
  assert.match(r.summary, /canary row did not give its stated result/);
});
test("a real defect is a finding even when a canary row misses: the findings come first", () => {
  const noop: Canary = {
    id: "PKG-03",
    row: "plants nothing",
    plant: (c) => c,
    found: true,
  };
  const bad = new Map(GOOD).set("dist/a.test.js", Buffer.from("x"));
  const r = verdict(bad, REPO, [noop]);
  assert.equal(r.code, FINDING);
  assert.deepEqual(r.details, ["PKG-03 dist/a.test.js: a test file"]);
});
// A copy of the repository's package inputs, with `manifest` as its package.json (the repository's own by default)
function packageCopy(
  manifest = readFileSync(join(ROOT, "package.json"), "utf8"),
): string {
  const root = mkdtempSync(join(tmpdir(), "package-copy-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  for (const f of [
    "src",
    "LICENSE",
    "NOTICE",
    "README.md",
    "svelte.config.js",
    "tsconfig.json",
  ])
    cpSync(join(ROOT, f), join(root, f), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(root, "node_modules"));
  writeFileSync(join(root, "package.json"), manifest);
  return root;
}
test("a package whose files list lets the tests in is a finding of check(), the tools do not turn it into a pass", () => {
  // The test exclusion removed from `files` (a real defect)
  const root = packageCopy(
    readFileSync(join(ROOT, "package.json"), "utf8").replace(
      '"!dist/**/*.test.*",',
      "",
    ),
  );
  const r = check(root);
  assert.equal(r.code, FINDING, r.summary);
  assert.ok(
    r.details.some((d) => /^PKG-03 dist\/.*\.test\.js: a test file$/.test(d)),
  );
  // The build is private to the run: two runs at once (node --test runs the test files in parallel) share no dist
  assert.ok(!existsSync(join(root, "dist")));
});
test("PKG-08: a link: dependency in the repository's manifest is packed as written and is a finding of check()", () => {
  const m = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
  };
  m.dependencies["planted"] = "link:../planted";
  const r = check(packageCopy(JSON.stringify(m)));
  assert.equal(r.code, FINDING, r.summary);
  assert.deepEqual(
    r.details.filter((d) => d.startsWith("PKG-08")),
    [
      "PKG-08 dependencies.planted is link:../planted, a local or workspace link",
    ],
  );
});
test("PKG-07: a .ts value import and an inline-type import in a src/lib module are findings of the built package", () => {
  // Pins the build's output: svelte-package keeps the `.ts` ending because `rewriteRelativeImportExtensions` is not set;
  // if that setting is ever turned on, this test goes red on purpose
  const root = packageCopy();
  const append = (file: string, text: string) =>
    writeFileSync(join(root, "src/lib", file), text, { flag: "a" });
  append(
    "validate.ts",
    'import { faultLine } from "./faults.ts";\nexport const planted = faultLine;\n',
  );
  append(
    "sort.ts",
    'import { type SortDirection as Planted } from "./types.ts";\nexport type PlantedDirection = Planted;\n',
  );
  const r = check(root);
  assert.equal(r.code, FINDING, r.summary);
  assert.deepEqual(r.details.filter((d) => d.startsWith("PKG-07")).sort(), [
    "PKG-07 dist/sort.js imports ./types.ts",
    "PKG-07 dist/validate.js imports ./faults.ts",
  ]);
});
test("PKG-07: a backtick specifier is found", () => {
  const c = new Map(GOOD).set(
    "dist/A.svelte",
    Buffer.from("const m = import(`./w.ts`);\n"),
  );
  assert.deepEqual(found(c, "PKG-07"), ["dist/A.svelte imports ./w.ts"]);
});
test("a relative --root works: the private copy links node_modules by an absolute path", () => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-package.ts"), "--root", "."],
    {
      cwd: ROOT,
      encoding: "utf8",
    },
  );
  assert.equal(r.status, 0, r.stdout);
});
test("a pnpm that makes no tarball is could not check", () => {
  process.env.PNPM_BIN = "false";
  try {
    const r = check(ROOT);
    assert.equal(r.code, CANNOT);
    assert.match(r.summary, /pnpm pack made no tarball/);
  } finally {
    delete process.env.PNPM_BIN;
  }
});
test("the script builds, packs and reads the real package, passes, and keeps that tarball where PACKAGE_KEEP_DIR says", () => {
  // The release build publishes the kept tarball, so what is published is what was checked (REL-04)
  const keep = mkdtempSync(join(tmpdir(), "package-keep-"));
  try {
    const r = spawnSync(
      process.execPath,
      [join(HERE, "check-package.ts"), "--root", join(HERE, "..")],
      { encoding: "utf8", env: { ...process.env, PACKAGE_KEEP_DIR: keep } },
    );
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /^PASS check-package: /m);
    assert.deepEqual(
      readdirSync(keep).filter((f) => f.endsWith(".tgz")).length,
      1,
    );
  } finally {
    rmSync(keep, { recursive: true, force: true });
  }
});
test("a root that cannot build is could not check, exit 3", () => {
  const root = mkdtempSync(join(tmpdir(), "package-test-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  for (const f of ["LICENSE", "NOTICE"]) writeFileSync(join(root, f), "x");
  const r = check(root);
  assert.equal(r.code, CANNOT);
  assert.match(r.summary, /svelte-package exited/);
});
test("an unknown argument is a usage error, exit 2", () => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-package.ts"), "--nope"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 2);
});
test("a crash in the check is a usage-class exit 2 with the stack, never a pass", () => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-package.ts"), "--root", join(tmpdir(), "no-such-root")],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 2);
  assert.match(r.stdout, /^USAGE check-package: crashed: .*ENOENT/m);
});
