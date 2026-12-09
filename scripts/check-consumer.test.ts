// Tests for check-consumer.ts. The statements are pure functions of what the copy of the consumer project holds, so
// they are called on a synthetic good state; the install, build and server run once through the script.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HERE, isResult } from "./gate-step.ts";
import { CANNOT, PASS } from "./pinned.ts";
import {
  analyse,
  check,
  plantQuery,
  plantRows,
  CANARIES,
  clientFiles,
  faultTexts,
  floorOf,
  installedVersion,
  parsePeerReport,
  MEMBERS,
  peerReport,
  PROJECT,
  parseTypeReport,
  prepare,
  verdict,
} from "./check-consumer.ts";
import type { State } from "./check-consumer.ts";

const OK = "No peer dependency issues found";
const UNMET = [
  "Issues with peer dependencies found",
  "",
  "✕ unmet peer svelte",
  "  Installed: 5.57.1",
  "  Wanted:",
  "    ^6.0.0:",
  "      @coding_doc/sveltedt@0.0.0",
].join("\n");
const NUMBERS =
  "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08".split(" ");
const page = (n = NUMBERS, extra = ""): string =>
  `<!doctype html><html><body>${extra}<table><caption>Orders <span>Column names that are buttons sort the table.</span></caption><tbody>${n
    .map((x) => `<tr><td>Order ${x}</td></tr>`)
    .join("")}</tbody></table></body></html>`;
const LISTENER = "window.__csp = [];\n";
const shell = (scripts: string): string =>
  `<!doctype html><html><head>${scripts}</head><body>${page()}</body></html>`;
const SCRIPTS = `<script src="/csp-listener.js"></script><link href="./a.js" rel="modulepreload"><script nonce="n">boot()</script>`;
const policy = (nonce: string): string =>
  `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self'; style-src-attr 'unsafe-hashes' 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=' 'report-sample'`;
const COPY = "/tmp/copy";
const FILES = new Map([
  ["package.json", Buffer.from('{"name":"@coding_doc/sveltedt"}')],
  ["dist/index.js", Buffer.from("export {};\n")],
]);
const HTTP: State["http"] = {
  home: { status: 200, csp: policy("N1"), html: shell(SCRIPTS) },
  listener: { status: 200, csp: "", html: LISTENER },
  again: { status: 200, csp: policy("N2"), html: page() },
  missing: {
    status: 404,
    csp: policy("N3"),
    html: "<!doctype html><p>Not found</p>",
  },
};
// A failing report whose one issue names another package's peer, not the planted range
const OTHER_PEER = [
  "Issues with peer dependencies found",
  "",
  "✕ unmet peer @popperjs/core",
].join("\n");
const PEERS: State["peers"] = {
  real: { status: 0, text: OK },
  planted: { status: 1, text: UNMET },
};
const PAGE_ERROR =
  "src/routes/+page.svelte 8:12 \"Type 'number' is not assignable\"";
const QUERY_ERROR =
  "src/lib/query-types.ts 9:9 \"Type 'number' is not assignable\"";
const TYPES: State["types"] = {
  real: { files: 170, errors: [] },
  planted: { files: 170, errors: [PAGE_ERROR, QUERY_ERROR] },
};
const PLAIN_MANIFEST = '{"devDependencies":{"svelte":"5.57.1"}}\n';
// A member's type reports: its planted run plants only its list page (the query module is the Tailwind 4 app's)
const MEMBER_TYPES: State["types"] = {
  real: { files: 120, errors: [] },
  planted: { files: 120, errors: [PAGE_ERROR] },
};
// The Bootstrap app's one client stylesheet, as Vite bundles its root layout's three imports, and its list page linking it
const BOOTSTRAP_CSS_FILE = "_app/immutable/assets/0.B5.css";
const BOOTSTRAP_CSS =
  ":root,[data-bs-theme=light]{--bs-blue:#0d6efd}tbody,td,tfoot,th,thead,tr{border-style:solid}.sdt-caption{clip-path:inset(50%)}.app td{padding:4px}";
const BOOTSTRAP_HTTP: State["http"] = {
  ...HTTP,
  home: {
    ...HTTP.home,
    html: shell(
      `${SCRIPTS}<link href="./${BOOTSTRAP_CSS_FILE}" rel="stylesheet">`,
    ),
  },
};
// STK-10's warning as faults.ts holds it: the name between two fixed parts, the template literal CON-14 reads
const STICKY_SOURCE = `
  export function stickyWarning(name: string): string {
    if (!DEV) return "";
    return \`SvelteDT: the sticky header cannot stick inside \${name}, whose overflow is not visible or clip.\`;
  }`;
const STICKY_HEAD = "SvelteDT: the sticky header cannot stick inside ";
const STICKY_TAIL = ", whose overflow is not visible or clip.";

const GOOD: State = {
  listener: LISTENER,
  before: {
    manifest: '{"devDependencies":{"svelte":"5.57.1"}}\n',
    lock: "lockfileVersion: '9.0'\n",
  },
  after: {
    manifest: '{"devDependencies":{"svelte":"5.57.1"}}\n',
    lock: "lockfileVersion: '9.0'\n",
  },
  copy: {
    dir: COPY,
    real: `${COPY}/node_modules/.pnpm/@coding_doc+sveltedt@file+x.tgz/node_modules/@coding_doc/sveltedt`,
    files: FILES,
    tarball: FILES,
    lock: "'@coding_doc/sveltedt@file:../x/coding_doc-sveltedt-0.0.0.tgz':\n",
    tarballName: "coding_doc-sveltedt-0.0.0.tgz",
  },
  http: HTTP,
  peers: PEERS,
  types: TYPES,
  plain: {
    manifest: { before: PLAIN_MANIFEST, after: PLAIN_MANIFEST },
    real: `${COPY}/node_modules/.pnpm/@coding_doc+sveltedt@file+x.tgz/node_modules/@coding_doc/sveltedt`,
    files: FILES,
    listener: LISTENER,
    http: HTTP,
    types: MEMBER_TYPES,
    svelte: "5.57.1",
    css: new Map([
      ["_app/immutable/assets/0.css", ".sdt-caption{clip-path:inset(50%)}"],
      ["_app/immutable/assets/5.css", ".global-hook{padding:4px}"],
    ]),
  },
  bootstrap: {
    manifest: { before: PLAIN_MANIFEST, after: PLAIN_MANIFEST },
    real: `${COPY}/node_modules/.pnpm/@coding_doc+sveltedt@file+x.tgz/node_modules/@coding_doc/sveltedt`,
    files: FILES,
    listener: LISTENER,
    http: BOOTSTRAP_HTTP,
    types: MEMBER_TYPES,
    svelte: "5.57.1",
    css: new Map([[BOOTSTRAP_CSS_FILE, BOOTSTRAP_CSS]]),
  },
  bootstrapVersion: "5.3.9",
  floor: { peer: "^5.57.1", installed: "5.57.1" },
  tailwindCss: new Map([
    ["_app/immutable/assets/0.css", "@layer theme{:root{--tw-font:x}}"],
  ]),
  client: {
    files: new Map([
      [
        "_app/immutable/chunks/a.js",
        'const c="captionEmpty";const f=e=>`SvelteDT: ${e}`;',
      ],
      ["_app/immutable/chunks/b.js", "const l='limitInvalid';"],
    ]),
    texts: new Map([
      ["captionEmpty", "Table caption must not be empty."],
      ["limitInvalid", "The page size is not a valid number."],
    ]),
    warning: [STICKY_HEAD, STICKY_TAIL],
    unread: [],
  },
};
const found = (s: State, id: string): string[] =>
  analyse(s)
    .filter((f) => f.id === id)
    .map((f) => f.message);

test("the synthetic good state gives no finding", () => {
  assert.deepEqual(analyse(GOOD), []);
});
for (const k of CANARIES)
  test(`${k.id} row: ${k.row} is ${k.found ? "a finding" : "not a finding"}`, () => {
    assert.equal(found(k.plant(GOOD), k.id).length > 0, k.found);
  });

test("CON-01: each finding names what is wrong", () => {
  const outside: State = {
    ...GOOD,
    copy: { ...GOOD.copy, real: "/repo/dist", files: new Map(), lock: "x" },
  };
  assert.deepEqual(found(outside, "CON-01"), [
    "the installed package resolves to /repo/dist, outside /tmp/copy/node_modules/.pnpm/",
    "the installed package lacks package.json",
    "the installed package lacks dist/index.js",
    "the copy's lockfile does not record coding_doc-sveltedt-0.0.0.tgz as the source of @coding_doc/sveltedt",
  ]);
});

test("CON-09: each type error is a finding that names file, position and message", () => {
  const bad: State = {
    ...GOOD,
    types: { ...GOOD.types, real: GOOD.types.planted },
  };
  assert.deepEqual(found(bad, "CON-09"), [PAGE_ERROR, QUERY_ERROR]);
});
test("CON-09: the canary rows need the planted error of the list page and of the query module, each its own", () => {
  const page = `CON-09 row "a page that passes rows={42} to DataTable gives an error": not found`;
  const query = `CON-09 row "a query module whose call of createLocalQuery passes rows: 42 gives an error": not found`;
  const cases: [string[], string[]][] = [
    [[PAGE_ERROR], [query]],
    [[QUERY_ERROR], [page]],
    [[], [page, query]],
  ];
  for (const [errors, missed] of cases) {
    const r = verdict({
      ...GOOD,
      types: { ...GOOD.types, planted: { files: 170, errors } },
    });
    assert.equal(r.code, CANNOT, errors.join(", "));
    assert.equal(r.summary, "a canary row did not give its stated result");
    assert.deepEqual(r.details, missed);
  }
});
test("CON-09: svelte-check's machine output is read: files, errors, and none when it did not report", () => {
  const out = [
    '1795455601305 START "/x"',
    '1795455601305 ERROR "src/routes/+page.svelte" 8:12 "Type \'number\' is not assignable"',
    '1795455601305 WARNING "src/a.svelte" 1:1 "unused"',
    "1795455601305 COMPLETED 170 FILES 1 ERRORS 1 WARNINGS 2 FILES_WITH_PROBLEMS",
  ].join("\n");
  assert.deepEqual(parseTypeReport(out), {
    files: 170,
    errors: [
      "src/routes/+page.svelte 8:12 \"Type 'number' is not assignable\"",
    ],
  });
  assert.equal(parseTypeReport('1795 START "/x"\n'), undefined);
  assert.ok(!parseTypeReport(out.replace("1 ERRORS", "2 ERRORS")));
});
test("CON-09: a type check that read no file cannot be checked", () => {
  const none: State = {
    ...GOOD,
    types: { real: { files: 0, errors: [] }, planted: GOOD.types.planted },
  };
  const r = verdict(none);
  assert.equal(r.code, 3);
  assert.match(r.summary, /type check read no file/);
});
test("CON-11: an issue that names the package is a finding; an issue naming only others is not this statement's", () => {
  const bad: State = {
    ...GOOD,
    peers: { ...GOOD.peers, real: GOOD.peers.planted },
  };
  assert.deepEqual(found(bad, "CON-11"), [
    "pnpm peers check reports an issue that names @coding_doc/sveltedt: ✕ unmet peer svelte",
  ]);
  const other: State = {
    ...GOOD,
    peers: {
      ...GOOD.peers,
      real: { status: 1, text: UNMET.replace("@coding_doc/sveltedt", "other") },
    },
  };
  assert.deepEqual(found(other, "CON-11"), []);
});
test("CON-11: the peer report is read, and none when pnpm gave no report", () => {
  assert.deepEqual(parsePeerReport({ status: 0, stdout: `${OK}\n` }), {
    status: 0,
    text: `${OK}\n`,
  });
  assert.equal(
    parsePeerReport({ status: 1, stdout: "error: unknown command\n" }),
    undefined,
  );
  assert.equal(parsePeerReport({ status: null, stdout: "" }), undefined);
  assert.equal(parsePeerReport({ status: null, stdout: OK }), undefined);
});
test("CON-16: the copy's Svelte is the peer range's lowest version, and a range of another form is a finding", () => {
  const at = (peer: string, installed: string): string[] =>
    found({ ...GOOD, floor: { peer, installed } }, "CON-16");
  assert.deepEqual(at("^5.57.1", "5.57.3"), [
    "the consumer installs svelte 5.57.3, not the peer range's lowest version 5.57.1 (^5.57.1)",
  ]);
  assert.deepEqual(at(">=5.57.1", "5.57.1"), [
    "the peer range for svelte is >=5.57.1, not a caret range of one version",
  ]);
  assert.deepEqual(at("^5.57.1 || ^6.0.0", "5.57.1"), [
    "the peer range for svelte is ^5.57.1 || ^6.0.0, not a caret range of one version",
  ]);
  for (const peer of ["5.57.1", "~5.57.1", "^5.57", "^5.57.1-next.0"])
    assert.deepEqual(at(peer, "5.57.1"), [
      `the peer range for svelte is ${peer}, not a caret range of one version`,
    ]);
});
test("CON-16: the floor is read from the copy, and a copy without svelte cannot be checked", () => {
  const dir = mkdtempSync(join(tmpdir(), "floor-"));
  try {
    assert.equal(
      floorOf(dir, { peerDependencies: { svelte: "^5.57.1" } }),
      "the copy holds no installed svelte",
    );
    mkdirSync(join(dir, "node_modules", "svelte"), { recursive: true });
    writeFileSync(
      join(dir, "node_modules", "svelte", "package.json"),
      '{"version":"5.57.1"}',
    );
    assert.deepEqual(
      floorOf(dir, { peerDependencies: { svelte: "^5.57.1" } }),
      { peer: "^5.57.1", installed: "5.57.1" },
    );
    const none = floorOf(dir, {});
    assert.ok(typeof none !== "string");
    assert.deepEqual(found({ ...GOOD, floor: none }, "CON-16"), [
      "the peer range for svelte is none, not a caret range of one version",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("CON-02: the finding names what the table lacks", () => {
  const home = (html: string): State => ({
    ...GOOD,
    http: { ...GOOD.http, home: { ...GOOD.http.home, html } },
  });
  assert.deepEqual(found(home(page(NUMBERS.slice(0, 19))), "CON-02"), [
    "the list page holds 19 body rows, not 20",
    'row 20 starts with "", not "Order 08"',
  ]);
  assert.deepEqual(
    found(home(page(NUMBERS.slice().reverse())), "CON-02")[0],
    'row 1 starts with "Order 08", not "Order 07"',
  );
  assert.deepEqual(found(home("<p>no table</p>"), "CON-02"), [
    "the list page holds 0 tables, not 1",
  ]);
  const thrown = home("<p>Internal Error</p>"); // a render that throws
  thrown.http.home.status = 500;
  assert.equal(
    found(thrown, "CON-02")[0],
    "the list page answered 500, not 200",
  );
  assert.equal(verdict(thrown).code, 1);
  assert.deepEqual(
    found(home(page().replace("<caption>Orders", "<caption>Other")), "CON-02"),
    [
      'the table\'s caption reads "Other Column names that are buttons sort the table.", not "Orders Column names that are buttons sort the table."',
    ],
  );
  // A caption without the sort sentence: the column not sortable
  assert.equal(
    found(home(page().replace(/ <span>.*<\/span>/, "")), "CON-02").length,
    1,
  );
});
test("CON-09: the canary plants rows={42} in the real list page, and finds nothing to plant in a page without rows={visible}", () => {
  const real = readFileSync(
    join(HERE, "..", "consumer", "src", "routes", "+page.svelte"),
    "utf8",
  );
  assert.match(plantRows(real) ?? "", /rows=\{42\}/);
  assert.equal(plantRows(real.replace("rows={visible}", "{rows}")), undefined);
});
test("CON-09: the canary plants rows: 42 in the real query module's call of createLocalQuery, and finds nothing to plant without it", () => {
  const real = readFileSync(
    join(HERE, "..", "consumer", "src", "lib", "query-types.ts"),
    "utf8",
  );
  assert.match(real, /from "@coding_doc\/sveltedt\/query"/);
  assert.match(plantQuery(real) ?? "", /createLocalQuery\(\{\s*rows: 42,/);
  assert.equal(plantQuery(real.replace("rows: orders", "rows")), undefined);
});
test("CON-03: a style attribute is a finding that names the page and the element; text 'style=' in a cell is not", () => {
  const styled = (html: string): State => ({
    ...GOOD,
    http: { ...GOOD.http, missing: { ...GOOD.http.missing, html } },
  });
  assert.deepEqual(
    found(styled('<div style="display: contents">x</div>'), "CON-03"),
    ["the 404 page has a style attribute on <div>"],
  );
  assert.deepEqual(found(styled("<td>a style=b c</td>"), "CON-03"), []);
});
test("CON-04: the finding names the page and what its policy lacks; one nonce per response", () => {
  const csp = (page: "home" | "again" | "missing", value: string): State => ({
    ...GOOD,
    http: { ...GOOD.http, [page]: { ...GOOD.http[page], csp: value } },
  });
  assert.deepEqual(
    found(
      csp(
        "home",
        policy("N1").replace(
          "style-src 'self'",
          "style-src 'self' 'unsafe-inline'",
        ),
      ),
      "CON-04",
    ),
    [
      "the list page's policy differs from the strict policy with one nonce: default-src 'self'; script-src 'self' 'nonce-N'; style-src 'self' 'unsafe-inline'; style-src-attr 'unsafe-hashes' 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=' 'report-sample'",
    ],
  );
  assert.deepEqual(found(csp("again", policy("N1")), "CON-04"), [
    "two responses carry the same nonce",
  ]);
  assert.deepEqual(
    found(csp("missing", "default-src 'self'"), "CON-04").length,
    1,
  );
});
test("CON-01: an extra installed file, one missing tarball marker and one changed committed file are each a finding", () => {
  const copy = (c: Partial<State["copy"]>): State => ({
    ...GOOD,
    copy: { ...GOOD.copy, ...c },
  });
  const extra = new Map(FILES).set("src/lib/index.ts", Buffer.from("x"));
  assert.deepEqual(found(copy({ files: extra }), "CON-01"), [
    "the installed package holds src/lib/index.ts, not in the tarball",
  ]);
  for (const lock of [
    "'@coding_doc/sveltedt@file:../x/other.tgz':\n",
    "coding_doc-sveltedt-0.0.0.tgz\n",
  ])
    assert.equal(found(copy({ lock }), "CON-01").length, 1, lock);
  const after = (a: Partial<State["after"]>): State => ({
    ...GOOD,
    after: { ...GOOD.after, ...a },
  });
  for (const change of [
    { manifest: '{"name":"x"}\n' },
    { lock: "lockfileVersion: '9.1'\n" },
  ])
    assert.deepEqual(found(after(change), "CON-01"), [
      "the test changed a committed consumer file",
    ]);
});
test("could not check: a 404 that is not 404, a planted peer range pnpm does not flag, a canary row that misses", () => {
  const status = (missing: number): State => ({
    ...GOOD,
    http: { ...GOOD.http, missing: { ...GOOD.http.missing, status: missing } },
  });
  const r404 = verdict(status(200));
  assert.equal(r404.code, 3);
  assert.match(r404.summary, /no-such-page answered 200/);
  const quiet: State = {
    ...GOOD,
    peers: { ...GOOD.peers, planted: { status: 0, text: OK } },
  };
  assert.equal(verdict(quiet).code, 3);
  assert.match(verdict(quiet).summary, /did not report the planted peer range/);
  // A report that fails for another package's peer has not seen the planted range either
  const elsewhere: State = {
    ...GOOD,
    peers: { ...GOOD.peers, planted: { status: 1, text: OTHER_PEER } },
  };
  assert.equal(verdict(elsewhere).code, 3);
  assert.match(
    verdict(elsewhere).summary,
    /did not report the planted peer range/,
  );
  // One that names the package for another range than the planted one has not seen it either
  const other: State = {
    ...GOOD,
    peers: {
      ...GOOD.peers,
      planted: { status: 1, text: UNMET.replace("^6.0.0", "^5.99.0") },
    },
  };
  assert.equal(verdict(other).code, 3);
  const blind: State = {
    ...GOOD,
    types: { ...GOOD.types, planted: { files: 170, errors: [] } },
  };
  assert.equal(verdict(blind).code, 3);
  assert.match(
    verdict(blind).summary,
    /canary row did not give its stated result/,
  );
});
test("CON-05: the finding names what is wrong with the scripts of the list page", () => {
  const run = (scripts: string, listener = GOOD.http.listener): State => ({
    ...GOOD,
    http: {
      ...GOOD.http,
      home: { ...GOOD.http.home, html: shell(scripts) },
      listener,
    },
  });
  assert.deepEqual(
    found(
      run(
        '<script nonce="n">boot()</script><script src="/csp-listener.js"></script>',
      ),
      "CON-05",
    ),
    ['a script comes before the listener: <script nonce="n">'],
  );
  assert.deepEqual(
    found(run('<script src="/csp-listener.js" async></script>'), "CON-05"),
    ["the listener script has the async attribute"],
  );
  assert.deepEqual(
    found(run('<script src="//evil.test/x.js"></script>'), "CON-05"),
    ["no script loads /csp-listener.js from the consumer's own origin"],
  );
  assert.deepEqual(
    found(run(SCRIPTS, { status: 404, csp: "", html: "" }), "CON-05"),
    ["the server answers /csp-listener.js with 404, not 200"],
  );
  assert.deepEqual(
    found(run(SCRIPTS, { status: 200, csp: "", html: "x" }), "CON-05"),
    ["/csp-listener.js is not the bytes of the listener"],
  );
  // a foreign origin is not the listener, whatever its file name; a module listener runs deferred; an async module
  // script before the listener is a script that does not run in order
  assert.deepEqual(
    found(
      run('<script src="https://evil.test/csp-listener.js"></script>'),
      "CON-05",
    ),
    ["no script loads /csp-listener.js from the consumer's own origin"],
  );
  assert.deepEqual(
    found(
      run('<script type="module" src="/csp-listener.js"></script>'),
      "CON-05",
    ),
    ["the listener script has the type attribute"],
  );
  assert.deepEqual(
    found(
      run('<script type="module" async src="/m.js"></script>' + SCRIPTS),
      "CON-05",
    ),
    [
      'a script comes before the listener: <script type="module" async="" src="/m.js">',
    ],
  );
  // a module script without async may come before it
  assert.deepEqual(
    found(
      run('<script type="module" src="/m.js"></script>' + SCRIPTS),
      "CON-05",
    ),
    [],
  );
});
test("a root that cannot be prepared is could not check, whatever consumer files it lacks", async () => {
  const root = mkdtempSync(join(tmpdir(), "consumer-bare-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  assert.equal((await check(root)).code, 3);
});
// prepare() on a git repository made of the real package inputs, a tracked consumer/ and a fake pnpm that runs only
// `pack` for real: the failing steps and the missing package are reached without a registry
function bare(fakeVite: boolean): {
  root: string;
  out: string;
  env: (fail?: string) => void;
} {
  const root = mkdtempSync(join(tmpdir(), "consumer-prep-"));
  const out = mkdtempSync(join(tmpdir(), "consumer-prep-out-")); // prepare() packs and copies into it
  after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  });
  const real = join(HERE, "..");
  for (const f of [
    "src",
    "LICENSE",
    "NOTICE",
    "README.md",
    "svelte.config.js",
    "tsconfig.json",
    "package.json",
  ])
    cpSync(join(real, f), join(root, f), { recursive: true });
  symlinkSync(join(real, "node_modules"), join(root, "node_modules"));
  // The Tailwind 4 app at consumer/ and each member app in its folder, each with its own fake vite
  for (const app of [
    "consumer",
    ...MEMBERS.map((m) => join("consumer", m.key)),
  ]) {
    mkdirSync(join(root, app, "node_modules", ".bin"), { recursive: true });
    writeFileSync(join(root, app, "package.json"), "{}\n");
    const vite = join(root, app, "node_modules", ".bin", "vite");
    writeFileSync(vite, "#!/bin/sh\nexit 0\n");
    chmodSync(vite, 0o755);
    if (!fakeVite) rmSync(vite);
  }
  // A workspace of two members, as the real consumer is: pnpm then refuses an add at its root without -w
  writeFileSync(
    join(root, "consumer", "pnpm-workspace.yaml"),
    "packages:\n  - plain\n  - bootstrap\n",
  );
  const pnpm = join(root, "fake-pnpm");
  // As pnpm 12.19.0 does: an add at the workspace root needs -w (ERR_PNPM_ADDING_TO_ROOT), and one with -w in a member
  // goes to the root, so the member would hold no package
  const add = `case " $* " in *" -w "*) w=1;; *) w=0;; esac\nif [ "$1" = add ] && [ -f pnpm-workspace.yaml ] && [ $w = 0 ]; then echo ERR_PNPM_ADDING_TO_ROOT >&2; exit 1; fi\nif [ "$1" = add ] && [ ! -f pnpm-workspace.yaml ] && [ $w = 1 ]; then exit 1; fi\n`;
  writeFileSync(
    pnpm,
    `#!/bin/sh\n${add}if [ "$1" = "\${FAIL_IN_PLAIN:-none}" ] && [ "$(basename "$PWD")" = plain ]; then exit 1; fi\ncase "$1" in pack) exec pnpm "$@";; $FAIL_STEP) exit 1;; *) exit 0;; esac\n`.replace(
      "$FAIL_STEP",
      '"${FAIL_STEP:-none}"',
    ),
  );
  chmodSync(pnpm, 0o755);
  spawnSync("git", ["init", "-q"], { cwd: root });
  spawnSync("git", ["add", "-f", "consumer"], { cwd: root });
  return {
    root,
    out,
    env: (fail = "none") => {
      process.env.PNPM_BIN = pnpm;
      process.env.FAIL_STEP = fail;
    },
  };
}
for (const step of ["install", "add"])
  test(`prepare: a failing pnpm ${step} is could not check and stops the preparation`, () => {
    const { root, out, env } = bare(true);
    env(step);
    try {
      const r = prepare(root, out);
      assert.ok(isResult(r), "the preparation went on after a failed step");
      assert.equal(r.code, 3);
      assert.match(
        r.summary,
        new RegExp(`^pnpm ${step} exited 1 in the consumer copy`),
      );
    } finally {
      delete process.env.PNPM_BIN;
      delete process.env.FAIL_STEP;
    }
  });
test("prepare: a failing build is could not check without the registry hint", () => {
  const { root, out, env } = bare(true);
  writeFileSync(
    join(root, "consumer", "node_modules", ".bin", "vite"),
    "#!/bin/sh\nexit 1\n",
  );
  spawnSync("git", ["add", "-f", "consumer"], { cwd: root });
  env();
  try {
    const r = prepare(root, out);
    assert.ok(isResult(r), "the preparation went on after a failed build");
    assert.match(r.summary, /^vite build exited 1 in the consumer copy$/);
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.FAIL_STEP;
  }
});
test("prepare: a failing build of the plain app is could not check and names it", () => {
  const { root, out, env } = bare(true);
  writeFileSync(
    join(root, "consumer", "plain", "node_modules", ".bin", "vite"),
    "#!/bin/sh\nexit 1\n",
  );
  spawnSync("git", ["add", "-f", "consumer"], { cwd: root });
  env();
  try {
    const r = prepare(root, out);
    assert.ok(isResult(r), "the preparation went on after a failed build");
    assert.match(
      r.summary,
      /^vite build in plain\/ exited 1 in the consumer copy$/,
    );
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.FAIL_STEP;
  }
});
test("prepare: a copy that holds no installed package is could not check", () => {
  const { root, out, env } = bare(true);
  env();
  try {
    const r = prepare(root, out);
    assert.ok(
      isResult(r),
      "the preparation passed without an installed package",
    );
    assert.match(
      r.summary,
      /^the copy holds no installed @coding_doc\/sveltedt$/,
    );
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.FAIL_STEP;
  }
});
test("the verdict: pass on the good state, finding on a real defect even when a canary misses", () => {
  assert.equal(verdict(GOOD).code, PASS);
  const bad: State = {
    ...GOOD,
    after: { ...GOOD.after, lock: "@coding_doc/sveltedt\n" },
  };
  const r = verdict(bad);
  assert.equal(r.code, 1);
  assert.ok(
    r.details.some((d) => d.startsWith("CON-01 consumer/pnpm-lock.yaml names")),
  );
});
test("CON-14: the texts are read from faultLine in src/lib/faults.ts, every one of them", () => {
  const { texts, unread } = faultTexts(
    readFileSync(new URL("../src/lib/faults.ts", import.meta.url), "utf8"),
  );
  assert.deepEqual(unread, []);
  assert.equal(texts.get("captionEmpty"), "Table caption must not be empty");
  assert.equal(
    texts.get("limitInvalid"),
    "The page size is not a valid number",
  );
  assert.ok(texts.size >= 30, `only ${texts.size} texts read`);
});

test("CON-14: a texts entry the search could miss is unread, and only faultLine's texts count", () => {
  const read = faultTexts(`
    const texts = { other: "Not a fault text." };
    function faultLine(code) {
      const texts = {
        plain: "A plain text.",
        wrapped: ("A wrapped text." as string),
        "quoted-key": "A text.",
        joined: "A " + "text.",
        templated: \`A \${code}.\`,
        curly: "A column’s text.",
        quote: 'A "quoted" text.',
      } satisfies Record<string, string>;
      return texts[code];
    }`);
  assert.deepEqual(
    [...read.texts],
    [
      ["plain", "A plain text."],
      ["wrapped", "A wrapped text."],
    ],
  );
  assert.equal(read.unread.length, 5);
  assert.deepEqual(faultTexts("const texts = { a: 'x' };"), {
    texts: new Map(),
    warning: [],
    unread: [],
  });
});

test("CON-14: the client files are every .js file under the folder, nested ones included", () => {
  const dir = mkdtempSync(join(tmpdir(), "con14-client-"));
  try {
    mkdirSync(join(dir, "_app", "immutable", "chunks"), { recursive: true });
    writeFileSync(join(dir, "_app", "immutable", "chunks", "x.js"), "x");
    writeFileSync(join(dir, "_app", "immutable", "chunks", "x.js.gz"), "x");
    writeFileSync(join(dir, "csp-listener.js"), "y");
    writeFileSync(join(dir, "manifest.json"), "{}");
    assert.deepEqual(
      [...clientFiles(dir).keys()].sort(),
      [join("_app", "immutable", "chunks", "x.js"), "csp-listener.js"].sort(),
    );
    assert.equal(clientFiles(join(dir, "none")).size, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CON-14: each finding names the file and the text, or the missing code", () => {
  const kept: State = {
    ...GOOD,
    client: {
      ...GOOD.client,
      files: new Map([
        [
          "_app/immutable/chunks/a.js",
          'const c="captionEmpty",t="Table caption must not be empty.";',
        ],
      ]),
    },
  };
  assert.deepEqual(found(kept, "CON-14"), [
    'no file of the client build holds "SvelteDT: "',
    '_app/immutable/chunks/a.js holds the development text "Table caption must not be empty."',
    "no file of the client build holds the code limitInvalid",
  ]);
});

test("CON-14: the warning's fixed parts are read from stickyWarning in src/lib/faults.ts, and the real file holds it", () => {
  assert.deepEqual(faultTexts(STICKY_SOURCE).warning, [
    STICKY_HEAD,
    STICKY_TAIL,
  ]);
  const real = faultTexts(
    readFileSync(new URL("../src/lib/faults.ts", import.meta.url), "utf8"),
  );
  assert.deepEqual(real.warning, [STICKY_HEAD, STICKY_TAIL]);
  assert.deepEqual(real.unread, []);
});

test("CON-14: a part of the warning's template the search could miss is unread, not searched", () => {
  const read = faultTexts(
    STICKY_SOURCE.replace("cannot stick inside ", 'cannot stick inside "'),
  );
  assert.deepEqual(read.warning, [STICKY_TAIL]);
  assert.equal(read.unread.length, 1);
  assert.ok(read.unread[0]?.includes('inside "'), read.unread[0]);
});

test("CON-14: the warning's fixed text planted into a client file is a finding naming the file and the text", () => {
  const planted: State = {
    ...GOOD,
    client: {
      ...GOOD.client,
      files: new Map([
        ...GOOD.client.files,
        [
          "_app/immutable/chunks/c.js",
          `const w=n=>\`${STICKY_HEAD}\${n}${STICKY_TAIL}\`;`,
        ],
      ]),
    },
  };
  const messages = found(planted, "CON-14");
  assert.ok(messages.length > 0, "no finding for the planted warning");
  for (const m of messages)
    assert.ok(m.includes("_app/immutable/chunks/c.js"), m);
  for (const part of [STICKY_HEAD, STICKY_TAIL])
    assert.ok(
      messages.some((m) => m.includes(`"${part}"`)),
      `no finding names ${part}`,
    );
  // The build without it is clean, so a finding above is the plant's
  assert.deepEqual(found(GOOD, "CON-14"), []);
});

test("CON-14: no text read, no warning read, an unread entry or no client file is could not check", () => {
  for (const client of [
    { ...GOOD.client, texts: new Map<string, string>() },
    { ...GOOD.client, warning: [] },
    { ...GOOD.client, unread: ['joined: "A " + "text."'] },
    { ...GOOD.client, files: new Map<string, string>() },
  ])
    assert.equal(verdict({ ...GOOD, client }).code, CANNOT);
});

// ---- The plain app (CON-20 to CON-27): its own part of the state, read under its own ids
const withPlain = (part: Partial<State["plain"]>): State => ({
  ...GOOD,
  plain: { ...GOOD.plain, ...part },
});

test("CON-20 to CON-27: each plain finding carries the plain id and names what is wrong, and no Tailwind id", () => {
  const cases: [State, string, string[]][] = [
    [
      withPlain({
        manifest: {
          before: PLAIN_MANIFEST,
          after: '{"devDependencies":{"@coding_doc/sveltedt":"link:../.."}}\n',
        },
      }),
      "CON-20",
      [
        "consumer/plain/package.json names @coding_doc/sveltedt in devDependencies",
        "the test changed consumer/plain/package.json",
      ],
    ],
    [
      withPlain({ real: "/repo/dist" }),
      "CON-20",
      [
        `the plain app's installed package resolves to /repo/dist, outside ${COPY}/node_modules/.pnpm/`,
      ],
    ],
    [
      withPlain({
        files: new Map(FILES).set("dist/index.js", Buffer.from("x")),
      }),
      "CON-20",
      ["the plain app's installed dist/index.js differs from the tarball's"],
    ],
    [
      withPlain({
        http: {
          ...HTTP,
          // the listener stays, so only the table is missing
          home: {
            ...HTTP.home,
            html: `<html><head>${SCRIPTS}</head><body><p>Internal Error</p></body></html>`,
          },
        },
      }),
      "CON-21",
      ["the list page holds 0 tables, not 1"],
    ],
    [
      withPlain({
        http: {
          ...HTTP,
          missing: {
            ...HTTP.missing,
            html: '<div style="display: contents"></div>',
          },
        },
      }),
      "CON-22",
      ["the 404 page has a style attribute on <div>"],
    ],
    [
      withPlain({
        http: { ...HTTP, again: { ...HTTP.again, csp: HTTP.home.csp } },
      }),
      "CON-23",
      ["two responses carry the same nonce"],
    ],
    [
      withPlain({ listener: "other\n" }),
      "CON-24",
      ["/csp-listener.js is not the bytes of the listener"],
    ],
    [
      withPlain({ types: { ...TYPES, real: TYPES.planted } }),
      "CON-25",
      TYPES.planted.errors,
    ],
    [
      withPlain({ css: new Map([["a.css", "@layer theme{:root{--tw-x:0}}"]]) }),
      "CON-27",
      [
        "a.css holds Tailwind's output (@layer theme)",
        "a.css holds Tailwind's output (--tw-)",
      ],
    ],
  ];
  for (const [state, id, messages] of cases) {
    assert.deepEqual(
      analyse(state).map((f) => `${f.id} ${f.message}`),
      messages.map((m) => `${id} ${m}`),
      id,
    );
  }
});

// A key cannot repeat (MEMBERS comes from a record by key); the ids are free strings, so they are held here
test("MEMBERS: every member's statement ids are its own, none shared with another member", () => {
  const ids = MEMBERS.flatMap((m) => Object.values(m.ids));
  assert.equal(new Set(ids).size, ids.length, ids.join(", "));
  for (const id of ids) assert.match(id, /^CON-\d\d$/);
});

test("the canaries hold a row for each plain statement read from files or HTTP", () => {
  const ids = new Set(CANARIES.map((k) => k.id));
  for (const id of [
    "CON-20",
    "CON-21",
    "CON-22",
    "CON-23",
    "CON-24",
    "CON-25",
    "CON-27",
  ])
    assert.ok(ids.has(id), id);
});

test("could not check: the plain app's 404 is not 404, its type check read no file, or its build has no CSS", () => {
  const cases: [State, string][] = [
    [
      withPlain({
        http: { ...HTTP, missing: { ...HTTP.missing, status: 200 } },
      }),
      "the plain app's /no-such-page answered 200",
    ],
    [
      withPlain({ types: { ...TYPES, planted: { files: 0, errors: [] } } }),
      "the type check read no file of the plain app",
    ],
    [
      withPlain({ css: new Map() }),
      "the plain app's client build holds no .css file",
    ],
  ];
  for (const [state, summary] of cases) {
    const r = verdict(state);
    assert.equal(r.code, CANNOT, summary);
    assert.equal(r.summary, summary);
  }
});

test("clientFiles reads the .css files when asked, nested ones included", () => {
  const dir = mkdtempSync(join(tmpdir(), "client-css-"));
  try {
    mkdirSync(join(dir, "_app", "immutable", "assets"), { recursive: true });
    writeFileSync(join(dir, "_app", "immutable", "assets", "0.css"), "a{}");
    writeFileSync(join(dir, "x.js"), "y");
    assert.deepEqual(
      [...clientFiles(dir, ".css").keys()],
      [join("_app", "immutable", "assets", "0.css")],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- The Bootstrap app (CON-31 to CON-38, CON-42, CON-43): its own part of the state, read under its own ids
const withBootstrap = (part: Partial<State["bootstrap"]>): State => ({
  ...GOOD,
  bootstrap: { ...GOOD.bootstrap, ...part },
});

test("the canaries hold a row for each Bootstrap statement read from files or HTTP", () => {
  const ids = new Set(CANARIES.map((k) => k.id));
  for (const n of [31, 32, 33, 34, 35, 36, 38])
    assert.ok(ids.has(`CON-${n}`), `CON-${n}`);
  for (const id of ["CON-42", "CON-43"]) assert.ok(ids.has(id), id);
  // CON-43's rows reach its order and layer rule, not only the lookup of the linked file
  assert.ok(
    CANARIES.some((k) => k.id === "CON-43" && /layer/.test(k.row)),
    "no CON-43 canary row plants a layer",
  );
});

test("CON-16: the plain and the Bootstrap app install the peer range's lowest Svelte too; one left behind is a finding that names it", () => {
  assert.deepEqual(found(withPlain({ svelte: "5.57.0" }), "CON-16"), [
    "the plain app installs svelte 5.57.0, not the peer range's lowest version 5.57.1 (^5.57.1)",
  ]);
  assert.deepEqual(found(withBootstrap({ svelte: "5.99.0" }), "CON-16"), [
    "the Bootstrap app installs svelte 5.99.0, not the peer range's lowest version 5.57.1 (^5.57.1)",
  ]);
  // A member that holds no svelte is a finding too, not a pass
  assert.deepEqual(found(withPlain({ svelte: "" }), "CON-16"), [
    "the plain app installs no svelte, not the peer range's lowest version 5.57.1 (^5.57.1)",
  ]);
  // Each member's canary row plants in that member: its one finding names it
  for (const label of ["plain", "Bootstrap"]) {
    const row = CANARIES.find(
      (k) => k.id === "CON-16" && k.row.includes(`the ${label} app`),
    );
    assert.ok(row, `no CON-16 canary row for the ${label} app`);
    const messages = found(row.plant(GOOD), "CON-16");
    assert.equal(messages.length, 1, messages.join("; "));
    assert.match(messages[0] ?? "", new RegExp(`^the ${label} app installs`));
  }
});

test("CON-31 to CON-38: each Bootstrap finding carries the Bootstrap id and names the Bootstrap app", () => {
  assert.deepEqual(found(withBootstrap({ real: "/repo/dist" }), "CON-31"), [
    `the Bootstrap app's installed package resolves to /repo/dist, outside ${COPY}/node_modules/.pnpm/`,
  ]);
  const other = withBootstrap({ listener: "other\n" });
  assert.equal(found(other, "CON-35").length, 1);
  assert.deepEqual(found(other, "CON-24"), []);
  assert.deepEqual(
    found(
      withBootstrap({
        css: new Map([[BOOTSTRAP_CSS_FILE, `${BOOTSTRAP_CSS}--tw-x`]]),
      }),
      "CON-38",
    ),
    [`${BOOTSTRAP_CSS_FILE} holds Tailwind's output (--tw-)`],
  );
});

test("CON-42: the Bootstrap app's installed Bootstrap is a 5.3 release", () => {
  const at = (version: string): string[] =>
    found({ ...GOOD, bootstrapVersion: version }, "CON-42");
  assert.deepEqual(at("5.3.9"), []);
  assert.deepEqual(at("5.3.10"), []);
  for (const version of ["6.0.0", "5.4.0", "5.30.0"])
    assert.deepEqual(at(version), [
      `the Bootstrap app installs bootstrap ${version}, not a 5.3 release (PRD-T11)`,
    ]);
});

test("CON-42's read: the version an app folder installed, or none", () => {
  const app = mkdtempSync(join(tmpdir(), "installed-"));
  try {
    assert.equal(installedVersion(app, "bootstrap"), "");
    const dir = join(app, "node_modules", "bootstrap");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), '{"version":"6.0.0"}');
    assert.equal(installedVersion(app, "bootstrap"), "6.0.0");
    writeFileSync(join(dir, "package.json"), '{"version":6}');
    assert.equal(installedVersion(app, "bootstrap"), "");
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});

test("could not check: no bootstrap installed in the copy's Bootstrap app", () => {
  const r = verdict({ ...GOOD, bootstrapVersion: "" });
  assert.equal(r.code, CANNOT);
  assert.equal(
    r.summary,
    "the copy's Bootstrap app holds no installed bootstrap",
  );
});

test("CON-43: the Bootstrap app's list page links a stylesheet of its build with Bootstrap's rules, then the package's, then its own", () => {
  const message =
    "the Bootstrap app's list page links no stylesheet of its build that holds Bootstrap's rules, then the package's, then its own, unlayered";
  const css = (body: string) =>
    found(
      withBootstrap({ css: new Map([[BOOTSTRAP_CSS_FILE, body]]) }),
      "CON-43",
    );
  assert.deepEqual(css(BOOTSTRAP_CSS), []);
  // The package's rules before Bootstrap's, the app's before the package's, no Bootstrap, or a layer around them
  const [bs, pkg, app] = [
    ":root,[data-bs-theme=light]{--bs-blue:#0d6efd}",
    ".sdt-caption{clip-path:inset(50%)}",
    ".app td{padding:4px}",
  ];
  for (const body of [
    pkg + bs + app,
    bs + app + pkg,
    pkg + app,
    `@layer base{${bs}}${pkg}${app}`,
  ])
    assert.deepEqual(css(body), [message], body);
  // The plain app's page in its place: it links a file the Bootstrap build does not hold
  assert.deepEqual(found(withBootstrap({ http: HTTP }), "CON-43"), [message]);
  // Another stylesheet linked beside it changes nothing; the file linked only for preloading is not a stylesheet
  const linking = (links: string): State =>
    withBootstrap({
      http: {
        ...BOOTSTRAP_HTTP,
        home: { ...BOOTSTRAP_HTTP.home, html: shell(`${SCRIPTS}${links}`) },
      },
    });
  const good = `./${BOOTSTRAP_CSS_FILE}`;
  assert.deepEqual(
    found(
      linking(
        `<link href="./other.css" rel="stylesheet"><link href="${good}" rel="stylesheet">`,
      ),
      "CON-43",
    ),
    [],
  );
  assert.deepEqual(
    found(linking(`<link href="${good}" rel="preload" as="style">`), "CON-43"),
    [message],
  );
  // The real file name read with an absolute path, as SvelteKit writes when paths.relative is false
  const absolute = withBootstrap({
    http: {
      ...BOOTSTRAP_HTTP,
      home: {
        ...BOOTSTRAP_HTTP.home,
        html: BOOTSTRAP_HTTP.home.html.replace("./_app", "/_app"),
      },
    },
  });
  assert.deepEqual(found(absolute, "CON-43"), []);
});

// ---- CON-44: the other two apps' builds, read for the Bootstrap app's marks
test("CON-44: neither the Tailwind 4 app's nor the plain app's client CSS holds the Bootstrap app's own rules", () => {
  assert.deepEqual(found(GOOD, "CON-44"), []);
  const file = "_app/immutable/assets/1.css";
  assert.deepEqual(
    found(
      {
        ...GOOD,
        plain: {
          ...GOOD.plain,
          css: new Map([[file, ".app td{padding:4px}"]]),
        },
      },
      "CON-44",
    ),
    [
      `the plain app's ${file} holds a rule of the Bootstrap app's own CSS (.app td)`,
    ],
  );
  assert.deepEqual(
    found(
      {
        ...GOOD,
        tailwindCss: new Map([
          ...GOOD.tailwindCss,
          [file, ":root{--bs-blue:#0d6efd}"],
        ]),
      },
      "CON-44",
    ),
    [
      `the Tailwind 4 app's ${file} holds a rule of the Bootstrap app's own CSS (--bs-blue:#0d6efd)`,
    ],
  );
  // The Bootstrap app's own build is not read: it holds both marks
  assert.deepEqual(found(withBootstrap({}), "CON-44"), []);
  // The two canary rows plant one mark each, one in each app
  assert.deepEqual(
    CANARIES.filter((k) => k.id === "CON-44").map((k) =>
      found(k.plant(GOOD), "CON-44").map((m) =>
        /^the (plain|Tailwind 4) app's .* \((.+)\)$/.exec(m)?.slice(1),
      ),
    ),
    [[["plain", ".app td"]], [["Tailwind 4", "--bs-blue:#0d6efd"]]],
  );
});

// ---- CON-47: the other two apps' builds, read for the plain app's own rule
test("CON-47: neither the Tailwind 4 app's nor the Bootstrap app's client CSS holds the plain app's own rule", () => {
  assert.deepEqual(found(GOOD, "CON-47"), []);
  const file = "_app/immutable/assets/1.css";
  assert.deepEqual(
    found(
      withBootstrap({
        css: new Map([
          ...GOOD.bootstrap.css,
          [file, ".global-hook{padding:4px}"],
        ]),
      }),
      "CON-47",
    ),
    [
      `the Bootstrap app's ${file} holds a rule of the plain app's own CSS (.global-hook)`,
    ],
  );
  assert.deepEqual(
    found(
      {
        ...GOOD,
        tailwindCss: new Map([
          ...GOOD.tailwindCss,
          [file, ".global-hook{padding:4px}"],
        ]),
      },
      "CON-47",
    ),
    [
      `the Tailwind 4 app's ${file} holds a rule of the plain app's own CSS (.global-hook)`,
    ],
  );
  // The two canary rows plant the mark once in each app
  assert.deepEqual(
    CANARIES.filter((k) => k.id === "CON-47").map((k) =>
      found(k.plant(GOOD), "CON-47").map(
        (m) => /^the (Bootstrap|Tailwind 4) app's /.exec(m)?.[1],
      ),
    ),
    [["Bootstrap"], ["Tailwind 4"]],
  );
});

test("could not check: the plain app's client CSS without CON-47's mark", () => {
  const r = verdict({
    ...GOOD,
    plain: {
      ...GOOD.plain,
      css: new Map([["0.css", ".sdt-caption{clip-path:inset(50%)}"]]),
    },
  });
  assert.equal(r.code, CANNOT);
  assert.equal(
    r.summary,
    "the plain app's client CSS holds no .global-hook: CON-47's mark is not its own rule",
  );
});

test("could not check: the Bootstrap app's guards name it", () => {
  const r = verdict(withBootstrap({ css: new Map() }));
  assert.equal(r.code, CANNOT);
  assert.equal(
    r.summary,
    "the Bootstrap app's client build holds no .css file",
  );
});

// ---- Review fixes for the plain app (part 2 of #342)
test("CON-21 to CON-24 read the plain app's pages as CON-02 to CON-05 read the Tailwind 4 app's: the same findings under the plain ids", () => {
  const ids: Record<string, string> = {
    "CON-02": "CON-21",
    "CON-03": "CON-22",
    "CON-04": "CON-23",
    "CON-05": "CON-24",
  };
  const variants: [string, State["http"]][] = [
    [
      "19 rows",
      {
        ...HTTP,
        home: {
          ...HTTP.home,
          html: shell(SCRIPTS).replace("<tr><td>Order 08</td></tr>", ""),
        },
      },
    ],
    [
      "a style attribute on the list page",
      {
        ...HTTP,
        home: {
          ...HTTP.home,
          html: shell(SCRIPTS).replace("<table>", '<table style="x">'),
        },
      },
    ],
    [
      "no nonce",
      {
        ...HTTP,
        home: { ...HTTP.home, csp: HTTP.home.csp.replace(/ 'nonce-\w+'/, "") },
      },
    ],
    [
      "no style-src-attr",
      {
        ...HTTP,
        again: {
          ...HTTP.again,
          csp: HTTP.again.csp.replace(/; style-src-attr[^;]*/, ""),
        },
      },
    ],
    [
      "a listener with a type attribute",
      {
        ...HTTP,
        home: {
          ...HTTP.home,
          html: shell(
            SCRIPTS.replace(
              '<script src="/csp-listener.js">',
              '<script type="module" src="/csp-listener.js">',
            ),
          ),
        },
      },
    ],
    [
      "a script before the listener",
      {
        ...HTTP,
        home: {
          ...HTTP.home,
          html: shell(`<script src="/a.js"></script>${SCRIPTS}`),
        },
      },
    ],
  ];
  const pick = (s: State, want: string[]) =>
    analyse(s)
      .filter((f) => want.includes(f.id))
      .map((f) => `${ids[f.id] ?? f.id} ${f.message}`);
  for (const [name, http] of variants) {
    const tailwind = pick({ ...GOOD, http }, Object.keys(ids));
    assert.ok(
      tailwind.length > 0,
      `${name}: the Tailwind 4 app's checks found nothing`,
    );
    assert.deepEqual(
      pick(withPlain({ http }), Object.values(ids)),
      tailwind,
      name,
    );
  }
});

test("CON-20: a plain manifest changed by the test, or an extra or missing installed file, is a finding of its own", () => {
  const changed = withPlain({
    manifest: { before: PLAIN_MANIFEST, after: `${PLAIN_MANIFEST}\n` },
  });
  assert.deepEqual(found(changed, "CON-20"), [
    "the test changed consumer/plain/package.json",
  ]);
  assert.deepEqual(
    found(
      withPlain({ files: new Map(FILES).set("extra.js", Buffer.from("")) }),
      "CON-20",
    ),
    ["the plain app's installed package holds extra.js, not in the tarball"],
  );
  const fewer = new Map(FILES);
  fewer.delete("dist/index.js");
  assert.deepEqual(found(withPlain({ files: fewer }), "CON-20"), [
    "the plain app's installed package lacks dist/index.js",
  ]);
});

test("could not check: the Tailwind 4 app's own CSS without one of CON-27's marks", () => {
  const r = verdict({
    ...GOOD,
    tailwindCss: new Map([["0.css", "@layer theme{}"]]),
  });
  assert.equal(r.code, CANNOT);
  assert.equal(
    r.summary,
    "the Tailwind 4 app's client CSS holds no --tw-: CON-27's marks are not Tailwind's output",
  );
});

test("CON-11: the peer check is run for the Tailwind 4 app alone, named as the consumer's manifest names it", () => {
  const { name } = JSON.parse(
    readFileSync(join(HERE, "..", "consumer", "package.json"), "utf8"),
  ) as { name: string };
  assert.equal(PROJECT, name);
  // A pnpm that reports only for exactly `--filter <project> peers check`
  const dir = mkdtempSync(join(tmpdir(), "peer-filter-"));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const pnpm = join(dir, "pnpm");
  writeFileSync(
    pnpm,
    `#!/bin/sh\n[ "$*" = "--filter $WANT peers check" ] && echo "${OK}"\nexit 0\n`,
  );
  chmodSync(pnpm, 0o755);
  process.env.PNPM_BIN = pnpm;
  try {
    process.env.WANT = PROJECT;
    assert.deepEqual(peerReport(dir), { status: 0, text: `${OK}\n` });
    process.env.WANT = "another";
    assert.equal(peerReport(dir), undefined);
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.WANT;
  }
});

test("prepare: a failing pnpm add in the plain app is could not check and names it", () => {
  const { root, out, env } = bare(true);
  env();
  process.env.FAIL_IN_PLAIN = "add";
  try {
    const r = prepare(root, out);
    assert.ok(isResult(r), "the preparation went on after a failed step");
    assert.match(
      r.summary,
      /^pnpm add in plain\/ exited 1 in the consumer copy/,
    );
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.FAIL_STEP;
    delete process.env.FAIL_IN_PLAIN;
  }
});

test("prepare: a plain app that holds no installed package is could not check and names it", () => {
  const { root, out, env } = bare(true);
  // The Tailwind 4 app holds one (a folder in place of pnpm's link), the plain app none
  const pkg = join(root, "consumer", "node_modules", "@coding_doc", "sveltedt");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), "{}\n");
  spawnSync("git", ["add", "-f", "consumer"], { cwd: root });
  env();
  try {
    const r = prepare(root, out);
    assert.ok(
      isResult(r),
      "the preparation passed without the plain app's package",
    );
    assert.equal(
      r.summary,
      "the copy's plain app holds no installed @coding_doc/sveltedt",
    );
  } finally {
    delete process.env.PNPM_BIN;
    delete process.env.FAIL_STEP;
  }
});
