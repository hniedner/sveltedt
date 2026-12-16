// THEME-07 (spec/table.md): the component source gives no element a style attribute, in markup or through
// setAttribute, nor a style: directive. THEME-08, its script half: the library's source writes no class from a script.
// RND-04: no raw-HTML path. FOOT-04: no injected style, link or script element, style sheet or head content.
// The mechanism is the no-restricted-syntax bans of eslint.config.mjs (and, for {@html}, eslint-plugin-svelte's
// no-at-html-tags); this file plants each row of the statement and lints it with the bans as configured, so a ban
// dropped or broken goes red, and a near miss per ban must stay clean, so a ban that fires on everything goes red too.
// The full config cannot lint a virtual path (typescript-eslint's project service), so the lint here takes only the
// computed parser options (minus the project service) and the computed no-restricted-syntax entry of a real file.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import type { Linter } from "eslint";
import svelte from "eslint-plugin-svelte";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const real = new ESLint({ cwd: ROOT });

const STYLE_ATTRIBUTE = "style attribute (PRD-S1)";
const SHORTHAND = "{style} shorthand (PRD-S1)";
const DIRECTIVE = "style: directive (PRD-G2 b, PRD-S1)";
const SET_ATTRIBUTE = "setAttribute style (PRD-S1)";

type Entry = string | { selector: string; message?: string };
type Config = {
  languageOptions: { parserOptions?: Record<string, unknown> };
  rules: Record<string, Linter.RuleEntry>;
};
const configOf = async (file: string): Promise<Config> =>
  (await real.calculateConfigForFile(file)) as Config;
/** The ban messages of a file's computed no-restricted-syntax; none unless the rule is an error (2). */
async function bansOf(file: string): Promise<string[]> {
  const [severity, ...bans] = (await configOf(file)).rules[
    "no-restricted-syntax"
  ] as [Linter.RuleSeverity, ...Entry[]];
  if (severity !== 2 && severity !== "error") return [];
  return bans.map((e) => (typeof e === "string" ? "" : (e.message ?? "")));
}

// RND-04's ban of {@html}: the Svelte plugin's rule, as the real config sets it; EXP-07's global `open` and IMP-01's
// imports are core rules (IMP-01's harness is its own, below)
const AT_HTML = "svelte/no-at-html-tags";
const GLOBALS = "no-restricted-globals";
const BUTTON_TYPE = "svelte/button-has-type";
const IMPORTS = "no-restricted-imports";
async function only(file: string, files: string[]) {
  const config = await configOf(file);
  const parserOptions = { ...config.languageOptions.parserOptions };
  delete parserOptions.projectService;
  delete parserOptions.project;
  const rules: Config["rules"] = {
    "no-restricted-syntax": config.rules["no-restricted-syntax"],
  };
  for (const rule of [AT_HTML, GLOBALS, BUTTON_TYPE])
    if (config.rules[rule] !== undefined) rules[rule] = config.rules[rule];
  return {
    files,
    plugins: { svelte },
    languageOptions: { ...config.languageOptions, parserOptions },
    rules,
  };
}
// The harness takes its config from these real files: a rename must fail here, not lint with another file's config.
for (const file of [
  "src/lib/sort.ts",
  "src/lib/picks.svelte.ts",
  "src/lib/DataTable.svelte",
])
  assert.ok(
    existsSync(`${ROOT}${file}`),
    `${file}, the harness's config source, is gone`,
  );
const lint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [
    // later blocks win: .svelte.ts after .ts, .svelte last
    await only("src/lib/sort.ts", ["**/*.ts"]),
    await only("src/lib/picks.svelte.ts", ["**/*.svelte.ts"]),
    await only("src/lib/DataTable.svelte", ["**/*.svelte"]),
  ],
});
async function findings(text: string, filePath: string) {
  const [r] = await lint.lintText(text, { filePath: `${ROOT}${filePath}` });
  assert.ok(r, "ESLint returned no result");
  assert.deepEqual(
    r.messages.filter((m) => m.fatal || m.ruleId === null),
    [],
    `${filePath} did not lint`,
  );
  return r.messages;
}
const messages = async (text: string, filePath: string) =>
  (await findings(text, filePath)).filter(
    (m) => m.ruleId === "no-restricted-syntax",
  );

const MARKUP: [string, string, string][] = [
  ['<p style="color: red"></p>', STYLE_ATTRIBUTE, "src/lib/Canary.svelte"],
  ["<p style={x}></p>", STYLE_ATTRIBUTE, "src/lib/Canary.svelte"],
  [
    '<svelte:element this="p" style="color: red"></svelte:element>',
    STYLE_ATTRIBUTE,
    "src/lib/Canary.svelte",
  ],
  ["<p {style}></p>", SHORTHAND, "src/lib/Canary.svelte"],
  ['<p style:color="red"></p>', DIRECTIVE, "src/lib/Canary.svelte"],
];
// @spec("THEME-07")
for (const [text, ban, path] of MARKUP)
  test(`THEME-07 row: ${text} is a finding of "${ban}"`, async () => {
    const found = await messages(text, path);
    assert.ok(
      found.some((m) => m.message.startsWith(ban)),
      JSON.stringify(found.map((m) => m.message.slice(0, 50))),
    );
  });

const SET = 'el.setAttribute("style", x);';
const SETTERS: [string, string][] = [
  [SET, "src/lib/canary.ts"],
  [SET, "src/lib/canary.svelte.ts"],
  [`<script lang="ts">${SET}</script>`, "src/lib/Canary.svelte"],
];
// @spec("THEME-07")
for (const [text, path] of SETTERS)
  test(`THEME-07 row: el.setAttribute("style", x) in ${path} is a finding of "${SET_ATTRIBUTE}"`, async () => {
    const found = await messages(text, path);
    assert.ok(
      found.some((m) => m.message.startsWith(SET_ATTRIBUTE)),
      JSON.stringify(found.map((m) => m.message.slice(0, 50))),
    );
  });

test("THEME-07: setting one property of el.style stays allowed", async () => {
  assert.deepEqual(
    await messages(
      'el.style.width = w; el.style.setProperty("width", w);',
      "src/lib/canary.ts",
    ),
    [],
  );
});

// THEME-08 (spec/table.md): the classes scan (scripts/check-classes.ts) reads markup only; a class handled from a
// script is out of its sight, so the library's own source may not handle one there at all.
const CLASS_WRITE =
  "classList, className or a class attribute set from a script (THEME-08";
const CLASS_WRITES = [
  'el.classList.add("app-x");',
  'el.classList.toggle("app-x", on);',
  'el.classList.contains("app-x");',
  'el?.classList.add("app-x");',
  'el["classList"].add("app-x");',
  'el[`classList`].add("app-x");',
  "const { classList } = el;",
  'el.className = "app-x";',
  'el.className += " app-x";',
  'el.className ||= "app-x";',
  'el["className"] = "app-x";',
  'el[`className`] = "app-x";',
  'el.setAttribute("class", "app-x");',
  'el.setAttribute("CLASS", "app-x");',
  'el?.setAttribute("class", "app-x");',
  'el.setAttribute(`class`, "app-x");',
  'el.setAttributeNS(null, "class", "app-x");',
  'el.setAttributeNS(null, "CLASS", "app-x");',
  'el.setAttributeNS(null, `class`, "app-x");',
];
const LIB_PATHS = [
  "src/lib/canary.ts",
  "src/lib/canary.svelte.ts",
  "src/lib/Canary.svelte",
];
const inPath = (text: string, path: string) =>
  path.endsWith(".svelte") ? `<script lang="ts">${text}</script>` : text;
// @spec("THEME-08")
for (const text of CLASS_WRITES)
  for (const path of LIB_PATHS)
    test(`THEME-08 row: ${text} in ${path} is a finding of "${CLASS_WRITE}"`, async () => {
      const found = await messages(inPath(text, path), path);
      assert.ok(
        found.some((m) => m.message.startsWith(CLASS_WRITE)),
        JSON.stringify(found.map((m) => m.message.slice(0, 50))),
      );
    });

test("THEME-08: reading className (destructured too) or the class attribute, and setting another attribute, stay allowed", async () => {
  assert.deepEqual(
    await messages(
      'const c = el.className; const { className } = el; let { className: k } = $props(); el.getAttribute("class"); el.setAttribute("aria-label", x); el.setAttribute("classy", x); el.setAttributeNS(null, "data-class", x); el.setAttribute(`class${n}`, x);',
      "src/lib/canary.ts",
    ),
    [],
  );
});

// The linted source files: the gate's planted canaries are not (ESLint ignores scripts/canaries/)
const tracked = (...paths: string[]) =>
  execFileSync("git", ["ls-files", ...paths], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(
      (f) =>
        /\.(svelte|ts|js|mjs)$/.test(f) && !f.startsWith("scripts/canaries/"),
    );

test("THEME-08: the library's tests, the site and the scripts may still use classes from a script", async () => {
  const others = [
    ...tracked("src/lib").filter((f) => f.endsWith(".test.ts")),
    ...tracked("site", "scripts"),
  ];
  assert.ok(
    others.some((f) => f.startsWith("src/lib/")),
    "no library test was found",
  );
  for (const file of others)
    assert.ok(
      !(await bansOf(file)).some((b) => b.startsWith(CLASS_WRITE)),
      `${file} has the ban "${CLASS_WRITE}"`,
    );
});

const sources = execFileSync("git", ["ls-files", "src/lib"], {
  cwd: ROOT,
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => /\.(svelte|ts|js)$/.test(f) && !f.endsWith(".test.ts"));

/** Asserts that every tracked component source file is linted, with the bans `wanted` gives for it. */
async function everySourceHas(wanted: (file: string) => string[]) {
  assert.ok(sources.length > 0, "no component source file was found");
  for (const file of sources) {
    assert.equal(await real.isPathIgnored(file), false, `${file} is ignored`);
    const bans = await bansOf(file);
    for (const ban of wanted(file))
      assert.ok(
        bans.some((b) => b.startsWith(ban)),
        `${file} lacks the ban "${ban}"`,
      );
  }
}

// @spec("THEME-07")
test("THEME-07: every tracked component source file is linted with the style bans for its kind", async () => {
  await everySourceHas((file) =>
    file.endsWith(".svelte")
      ? [STYLE_ATTRIBUTE, SHORTHAND, DIRECTIVE, SET_ATTRIBUTE]
      : [SET_ATTRIBUTE],
  );
});
// @spec("THEME-08")
test("THEME-08: every tracked component source file is linted with the class-write ban", async () => {
  await everySourceHas(() => [CLASS_WRITE]);
});

// RND-04 and FOOT-04 (spec/table.md): each row of the statement, and each further form the config bans, is a finding
// of the ban named (the start of its message, or the rule id for {@html}) in the file kind it is written for.
const ASSIGN = "assigning innerHTML, outerHTML or srcdoc (PRD-S2)";
const IN_OBJECT =
  "innerHTML, outerHTML or srcdoc in an object literal (PRD-S2)";
const UNSAFE =
  "setHTMLUnsafe, parseHTMLUnsafe or createContextualFragment (PRD-S2)";
const SET_HTML = "setHTML or createRawSnippet (PRD-S2";
const WRITE = "document.write (PRD-S2)";
const SRCDOC_ATTRIBUTE = "srcdoc attribute (PRD-S2)";
const SET_SRCDOC = "setAttribute srcdoc or an on* handler (PRD-S1, PRD-S2";
const ELEMENT = "style, link or script element (PRD-S1)";
const CREATE = "createElement of style, link or script (PRD-S1)";
const SHEET = "constructed or inserted style sheet (PRD-S1, PRD-T3)";
const SPREAD = "spread attribute (PRD-G2 b)";
const CLASS_DIRECTIVE = "class: directive (PRD-G2 b)";
const ACTION = "use: action (PRD-G2 b)";
const BINDING = "bind: other than bind:this (PRD-G2 b)";
const ATTACH = "{@attach} (PRD-G2 b)";
const TS = "src/lib/canary.ts";
const SVELTE = "src/lib/Canary.svelte";
const BANNED: [string, string, string, string][] = [
  ["GATE-03", "<p {...x}></p>", SPREAD, SVELTE],
  ["GATE-03", "<C {...x.table} cols={1} />", SPREAD, SVELTE],
  ["GATE-03", "<p class:on={x}></p>", CLASS_DIRECTIVE, SVELTE],
  ["GATE-03", "<p use:act></p>", ACTION, SVELTE],
  ["GATE-03", "<input bind:value={x} />", BINDING, SVELTE],
  ["GATE-03", "<C bind:open />", BINDING, SVELTE],
  ["GATE-03", "<p {@attach f}></p>", ATTACH, SVELTE],
  ["GATE-03", "<C {@attach f} />", ATTACH, SVELTE],
  ["RND-04", "{@html x}", AT_HTML, SVELTE],
  ["RND-04", "el.innerHTML = x;", ASSIGN, TS],
  ["RND-04", 'el["innerHTML"] = x;', ASSIGN, TS],
  ["RND-04", "el.outerHTML = x;", ASSIGN, TS],
  ["RND-04", "Object.assign(el, { innerHTML: x });", IN_OBJECT, TS],
  ["RND-04", "Object.assign(el, { outerHTML: x });", IN_OBJECT, TS],
  ["RND-04", "Object.assign(el, { srcdoc: x });", IN_OBJECT, TS],
  [
    "RND-04",
    'el.insertAdjacentHTML("beforeend", x);',
    "insertAdjacentHTML (PRD-S2)",
    TS,
  ],
  ["RND-04", "document.write(x);", WRITE, TS],
  ["RND-04", "document.writeln(x);", WRITE, TS],
  ["RND-04", "window.document.write(x);", WRITE, TS],
  ["RND-04", "el.ownerDocument.write(x);", WRITE, TS],
  [
    "RND-04",
    'document.execCommand("insertHTML", false, x);',
    "execCommand insertHTML (PRD-S2)",
    TS,
  ],
  ["RND-04", "range.createContextualFragment(x);", UNSAFE, TS],
  [
    "RND-04",
    'new DOMParser().parseFromString(x, "text/html");',
    "DOMParser (PRD-S2)",
    TS,
  ],
  ["RND-04", "Document.parseHTML(x);", "Document.parseHTML (PRD-S2", TS],
  ["RND-04", "Document.parseHTMLUnsafe(x);", UNSAFE, TS],
  ["RND-04", "el.setHTML(x);", SET_HTML, TS],
  ["RND-04", "el.setHTMLUnsafe(x);", UNSAFE, TS],
  ["RND-04", "createRawSnippet(() => ({ render: () => x }));", SET_HTML, TS],
  ["RND-04", "<iframe srcdoc={x}></iframe>", SRCDOC_ATTRIBUTE, SVELTE],
  ["RND-04", "<iframe {srcdoc}></iframe>", SRCDOC_ATTRIBUTE, SVELTE],
  ["RND-04", "el.srcdoc = x;", ASSIGN, TS],
  ["RND-04", 'el.setAttribute("srcdoc", x);', SET_SRCDOC, TS],
  ["RND-04", 'el.setAttribute("onclick", x);', SET_SRCDOC, TS],
  ["RND-04", 'Object.assign(el, { "innerHTML": x });', IN_OBJECT, TS],
  ["RND-04", "iframe.contentDocument.write(x);", WRITE, TS],
  ["RND-04", "ownerDocument.write(x);", WRITE, TS],
  [
    "RND-04",
    "<my-element innerHTML={x}></my-element>",
    "innerHTML or outerHTML attribute (PRD-S2",
    SVELTE,
  ],
  ...[
    'el["insertAdjacentHTML"]("beforeend", x);',
    'document["write"](x);',
    'el["setAttribute"]("srcdoc", x);',
    'el["setHTML"](x);',
  ].map((text): [string, string, string, string] => [
    "RND-04",
    text,
    "a sink name in brackets (PRD-S1, PRD-S2, PRD-T3)",
    TS,
  ]),
  [
    "FOOT-04",
    "<svelte:head><title>x</title></svelte:head>",
    "svelte:head (PRD-S1, PRD-B19)",
    SVELTE,
  ],
  ["FOOT-04", '<link rel="stylesheet" href={x} />', ELEMENT, SVELTE],
  ["FOOT-04", "<div><script src={x}></script></div>", ELEMENT, SVELTE],
  ["FOOT-04", "<div><style></style></div>", ELEMENT, SVELTE],
  ["FOOT-04", "<style></style>", "<style> block (PRD-T3, PRD-T15)", SVELTE],
  [
    "FOOT-04",
    '<svelte:element this="style"></svelte:element>',
    "svelte:element as style, link or script (PRD-S1)",
    SVELTE,
  ],
  [
    "FOOT-04",
    '<svelte:element this={"script"}></svelte:element>',
    "svelte:element this={...} as style, link or script (PRD-S1)",
    SVELTE,
  ],
  ["FOOT-04", 'document.createElement("style");', CREATE, TS],
  ["FOOT-04", 'document.createElement("link");', CREATE, TS],
  ["FOOT-04", 'document.createElement("script");', CREATE, TS],
  ["FOOT-04", 'document.createElement("STYLE");', CREATE, TS],
  [
    "FOOT-04",
    'document["createElement"]("script");',
    "a sink name in brackets (PRD-S1, PRD-S2, PRD-T3)",
    TS,
  ],
  [
    "FOOT-04",
    'document.createElementNS("http://www.w3.org/2000/svg", "script");',
    "createElementNS of style, link or script (PRD-S1)",
    TS,
  ],
  ["FOOT-04", "new CSSStyleSheet();", SHEET, TS],
  ["FOOT-04", "document.adoptedStyleSheets = [sheet];", SHEET, TS],
  [
    "FOOT-04",
    "sheet.insertRule(rule);",
    "a rule inserted into a style sheet (PRD-S1, PRD-T3)",
    TS,
  ],
];
for (const [id, text, ban, path] of BANNED)
  test(`${id} row: ${text} in ${path} is a finding of "${ban}"`, async () => {
    const found = await findings(text, path);
    assert.ok(
      found.some((m) =>
        ban === AT_HTML ? m.ruleId === AT_HTML : m.message.startsWith(ban),
      ),
      JSON.stringify(found.map((m) => m.message.slice(0, 60))),
    );
  });

// A near miss of each ban stays clean: a ban that fires on everything goes red here
const CLEAN: [string, string, string][] = [
  [
    "GATE-03",
    "<p class={x} bind:this={el}></p><C {x} bind:this={c} />",
    SVELTE,
  ],
  ["RND-04", "<p>{x}</p>", SVELTE],
  ["RND-04", "el.textContent = x; const h = el.innerHTML;", TS],
  ["RND-04", 'el["textContent"] = x; const o = el["outerHTML"];', TS],
  ["RND-04", "Object.assign(el, { textContent: x });", TS],
  ["RND-04", 'el.insertAdjacentText("beforeend", x);', TS],
  ["RND-04", "doc.write(x); stream.writeln(x);", TS],
  ["RND-04", 'document.execCommand("copy");', TS],
  ["RND-04", "range.cloneContents(); el.getHTML(); el.setText(x);", TS],
  ["RND-04", "new Parser().parse(x); Document.parse(x);", TS],
  ["RND-04", 'el.setAttribute("data-on", x); parser.parseHTML(x);', TS],
  ["RND-04", '<iframe src="/page.html" title="x"></iframe>', SVELTE],
  ["RND-04", 'el.setAttribute("aria-label", x); const d = el.srcdoc;', TS],
  ["RND-04", "<my-element textContent={x}></my-element>", SVELTE],
  ["FOOT-04", "<title>x</title><p>x</p>", SVELTE],
  ["FOOT-04", '<a rel="noopener" href={x}>x</a>', SVELTE],
  ["FOOT-04", '<svelte:element this="p"></svelte:element>', SVELTE],
  ["FOOT-04", "<svelte:element this={tag}></svelte:element>", SVELTE],
  ["FOOT-04", '<svelte:element this={"p"}></svelte:element>', SVELTE],
  ["FOOT-04", "<svelte:window onresize={f} /><svelte:body />", SVELTE],
  ["FOOT-04", 'document.createElement("div");', TS],
  [
    "FOOT-04",
    'document.createElementNS("http://www.w3.org/2000/svg", "svg");',
    TS,
  ],
  ["FOOT-04", "const n = document.styleSheets.length;", TS],
  ["FOOT-04", "list.insert(rule); const r = sheet.cssRules;", TS],
];
// The library's own request ban (EXP-07, below) also finds a src, an href and an iframe; its rows are its own
for (const [id, text, path] of CLEAN)
  test(`${id}: ${text} in ${path} stays clean`, async () => {
    assert.deepEqual(
      (await findings(text, path))
        .filter((m) => !m.message.startsWith(S3))
        .map((m) => m.message.slice(0, 60)),
      [],
    );
  });

// The bans each kind of component source must carry: every ban a row above names for that kind of file
/** The bans of BANNED's rows for a file kind, of one statement when `id` is given. */
const bansFor = (kind: string, id?: string) => [
  ...new Set(
    BANNED.filter(
      ([i, , ban, path]) =>
        path === kind && ban !== AT_HTML && (id === undefined || i === id),
    ).map(([, , ban]) => ban),
  ),
];
/** A component file's bans of one statement: the script bans, and in markup the markup bans too. */
const bansOfKind = (id: string) => (file: string) =>
  file.endsWith(".svelte")
    ? [...bansFor(TS, id), ...bansFor(SVELTE, id)]
    : bansFor(TS, id);

// @spec("RND-04")
test("RND-04: every tracked component source file is linted with its bans, and {@html} is an error in markup", async () => {
  await everySourceHas(bansOfKind("RND-04"));
  for (const file of sources.filter((f) => f.endsWith(".svelte"))) {
    const entry = (await configOf(file)).rules[AT_HTML];
    const severity = Array.isArray(entry) ? entry[0] : entry;
    assert.ok(
      severity === 2 || severity === "error",
      `${file} lacks ${AT_HTML} as an error`,
    );
  }
});
// @spec("FOOT-04")
test("FOOT-04: every tracked component source file is linted with its bans", async () => {
  await everySourceHas(bansOfKind("FOOT-04"));
});
// @spec("GATE-03")
test("GATE-03: every tracked component source file is linted with its bans", async () => {
  await everySourceHas(bansOfKind("GATE-03"));
});

// The site's test files and the hydration tests' planting helper may parse markup with DOMParser, and lose no other
// ban; any other file keeps that ban too, the hydration tests themselves included
test("RND-04: only the DOMParser ban is lifted, and only for the site's tests and the planting helper", async () => {
  const domParser = "DOMParser (PRD-S2)";
  const others = bansFor(TS).filter((b) => b !== domParser);
  for (const file of ["site/server.test.ts", "test/server-html.ts"]) {
    const bans = await bansOf(file);
    assert.ok(!bans.some((b) => b.startsWith(domParser)), `${file}: DOMParser`);
    for (const ban of others)
      assert.ok(
        bans.some((b) => b.startsWith(ban)),
        `${file} lacks "${ban}"`,
      );
  }
  for (const file of [
    "src/lib/sort.test.ts",
    "scripts/trace.test.ts",
    "src/lib/ids.test.ts",
    "src/lib/local/source.test.ts",
  ])
    assert.ok(
      (await bansOf(file)).some((b) => b.startsWith(domParser)),
      `${file} lacks the DOMParser ban`,
    );
});

// GATE-03 (PRD-G2 b): the mutation tool mutates only the library (stryker.config.mjs), so the spread ban holds there
// alone (GATE-03's test above, through the spread rows of BANNED); a site component may spread, and keeps every other
// ban the rows above name. The consumer apps are outside this config (they are not linted).
test("GATE-03: no site component carries the spread ban, and each keeps every other ban", async () => {
  const kept = [
    ...new Set([...bansFor(TS), ...bansFor(SVELTE), SHORTHAND, DIRECTIVE]),
  ].filter((b) => b !== SPREAD);
  const site = execFileSync("git", ["ls-files", "site/**/*.svelte"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  assert.ok(site.length > 0, "no site component was found");
  for (const file of site) {
    const bans = await bansOf(file);
    assert.ok(
      !bans.some((b) => b.startsWith(SPREAD)),
      `${file} has the spread ban`,
    );
    for (const ban of [STYLE_ATTRIBUTE, ...kept])
      assert.ok(
        bans.some((b) => b.startsWith(ban)),
        `${file} lacks "${ban}"`,
      );
    const entry = (await configOf(file)).rules[AT_HTML];
    const severity = Array.isArray(entry) ? entry[0] : entry;
    assert.ok(
      severity === 2 || severity === "error",
      `${file} lacks ${AT_HTML} as an error`,
    );
  }
});

// EXP-07 (spec/table.md, PRD-S3): the library's source starts no request, sets no cookie, uses no web storage and
// starts no download. Each row is a finding of the ban in the file kind it is written for; the globals `open` and
// `history` are no-restricted-globals', the rest no-restricted-syntax's. Its own lists, as BANNED's rows are bans
// every component keeps, and the site fetches.
const S3 = "a request, a cookie, web storage or a download (PRD-S3, EXP-07)";
// EXP-07's lists as its statement gives them, written out here and not read from the config, so a name the config
// drops goes red: each name alone, as a reference and in brackets; each URL property assigned, as an object key and
// through setAttribute; each URL attribute in markup and through setAttribute; each loading element written out and as
// svelte:element; `open` and `history` on each window and document, also as a member and behind stacked casts
const S3_NAMES = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebTransport",
  "EventSource",
  "RTCPeerConnection",
  "sendBeacon",
  "Worker",
  "SharedWorker",
  "serviceWorker",
  "importScripts",
  "cookie",
  "cookieStore",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "caches",
  "createObjectURL",
  "showSaveFilePicker",
  "showOpenFilePicker",
  "showDirectoryPicker",
  "fetchLater",
  "WebSocketStream",
  "location",
  "navigation",
  "Image",
  "Audio",
];
const URL_PROPS = [
  "src",
  "srcset",
  "href",
  "action",
  "formAction",
  "poster",
  "ping",
  "download",
];
const URL_ATTRS = [
  ...URL_PROPS.filter((a) => a !== "formAction"),
  "formaction",
  "xlink:href",
  "data",
  "background",
  "manifest",
];
const LOADERS = [
  "form",
  "iframe",
  "frame",
  "object",
  "embed",
  "portal",
  "base",
  "meta",
];
const EXP07_FORMS: [string, string][] = [
  ...S3_NAMES.flatMap((n): [string, string][] => [
    [`const v = ${n};`, TS],
    [`const v = holder["${n}"];`, TS],
  ]),
  ...["open", "submit", "requestSubmit", ...URL_PROPS].map(
    (n): [string, string] => [`const v = el["${n}"];`, TS],
  ),
  ...URL_PROPS.flatMap((n): [string, string][] => [
    [`el.${n} = x;`, TS],
    [`Object.assign(el, { ${n}: x });`, TS],
  ]),
  ...URL_ATTRS.flatMap((n): [string, string][] => [
    [`<div ${n}={x}></div>`, SVELTE],
    [`el.setAttribute("${n}", x);`, TS],
    [`el.setAttributeNS(ns, "${n}", x);`, TS],
  ]),
  ["el.setAttribute(`src`, x);", TS],
  ...LOADERS.flatMap((n): [string, string][] => [
    [
      ["embed", "base", "meta"].includes(n) ? `<${n} />` : `<${n}></${n}>`,
      SVELTE,
    ],
    [`<svelte:element this="${n}"></svelte:element>`, SVELTE],
    [`<svelte:element this={"${n}"}></svelte:element>`, SVELTE],
  ]),
  ...[
    "window",
    "globalThis",
    "self",
    "top",
    "parent",
    "opener",
    "frames",
    "document",
  ].map((o): [string, string] => [`${o}.open(x);`, TS]),
  ["el.ownerDocument.open();", TS],
  ["(window as Window).open(x);", TS],
  ...[
    "window",
    "globalThis",
    "self",
    "top",
    "parent",
    "opener",
    "document",
    "frames",
  ].flatMap((o): [string, string][] => [
    [`const { open: o } = ${o};`, TS],
    [`const { history: h } = ${o};`, TS],
    [`${o}.history.back();`, TS],
  ]),
  ["const { open } = el.ownerDocument;", TS],
  ["ctx.window.open(x);", TS],
  // a window of a window: an iframe's top, parent or opener
  ["window.top.open(x);", TS],
  ["window.top!.open(x);", TS],
  ["globalThis.parent.history.back();", TS],
  ["const { history: h } = window.opener;", TS],
  ["el.ownerDocument.defaultView.parent.open(x);", TS],
  // a cast or `!` on the inner window
  ["el.ownerDocument.defaultView!.parent.open(x);", TS],
  ["(window as unknown as Window)!.top.history.back();", TS],
  [
    "const { open: o } = (el.ownerDocument as Document).defaultView!.opener;",
    TS,
  ],
  ["x.document.history.back();", TS],
  // stacked casts and `!`, on a name and on a member
  ["(window as unknown as Window).open(x);", TS],
  ["(window as unknown as Window)!.history.back();", TS],
  ["const { open: o } = window as unknown as Window;", TS],
  ["const { history: h } = window!;", TS],
  ["(el.ownerDocument as Document).open();", TS],
  ["el.defaultView!.history.back();", TS],
  ["(navigator as unknown as Navigator).storage.persist();", TS],
  ["navigator!.storage.persist();", TS],
  ["(ctx.audioWorklet as unknown as AudioWorklet).addModule(u);", TS],
  ["(window as Window).history.back();", TS],
  ["el.ownerDocument.defaultView?.history.back();", TS],
  ["window.navigator.storage.getDirectory();", TS],
  ["ctx.audioWorklet.addModule(u);", TS],
  ["paintWorklet.addModule(u);", TS],
  ['<a href="https://x.example/#top">x</a>', SVELTE],
  ['<a ping="#x">x</a>', SVELTE],
  ['<img src="#x" alt="" />', SVELTE],
  ["<svelte:element this={tag} href={x}></svelte:element>", SVELTE],
  ["<img SRC={x} alt='' />", SVELTE],
  ['el.style.cssText = "src(x)";', TS],
  ['el.style.cssText = "background: URL(x.png)";', TS],
  ['<button type="SUBMIT">x</button>', SVELTE],
  ['<button type="image">x</button>', SVELTE],
  ["this.el.src = x;", TS],
  ["class C { [location]() {} }", TS],
  ["window!.open(x);", TS],
  ["const { open: o } = window;", TS],
  ['await import("https://cdn.example/x.js");', TS],
  ["import(x);", TS],
  ["history.back();", TS],
  ['window.history.pushState(s, "", u);', TS],
  ["navigator.storage.getDirectory();", TS],
  ["CSS.paintWorklet.addModule(u);", TS],
  ['el.style.setProperty("background-image", `url(${u})`);', TS],
  ["el.style.backgroundImage = `url(${u})`;", TS],
  ['el.style.cssText = "background: url(x.png)";', TS],
  ["el.style.cssText = \"background: url('x.png')\";", TS],
  ['new FontFace("x", "url(x.woff2)");', TS],
  ['el.style.maskImage = "image-set(\\"x.png\\" 1x)";', TS],
  ['<svg><rect fill="url(https://cdn.example/y.svg#g)" /></svg>', SVELTE],
  ['<button type="submit">x</button>', SVELTE],
  ['<input type="image" alt="x" />', SVELTE],
  ['<a href="https://x.example">x</a>', SVELTE],
];
const REQUESTS: [string, string][] = [
  ['fetch("/rows");', TS],
  ['window.fetch("/rows");', TS],
  ['globalThis.fetch("/rows");', TS],
  ['self.fetch("/rows");', TS],
  ['navigator.fetch("/rows");', TS],
  ['document.fetch("/rows");', TS],
  ['window["fetch"]("/rows");', TS],
  ["globalThis[`fetch`](x);", TS],
  ["const { fetch: get } = globalThis;", TS],
  ["const o = { [fetch]: 1 };", TS],
  ["new XMLHttpRequest();", TS],
  ["new WebSocket(x);", TS],
  ["new WebTransport(x);", TS],
  ["new EventSource(x);", TS],
  ["new RTCPeerConnection();", TS],
  ["navigator.sendBeacon(x, y);", TS],
  ["new Worker(x);", TS],
  ["new SharedWorker(x);", TS],
  ["navigator.serviceWorker.register(x);", TS],
  ["importScripts(x);", TS],
  ['document.cookie = "a=1";', TS],
  ["cookieStore.set(x, y);", TS],
  ['localStorage.setItem("a", x);', TS],
  ['window.sessionStorage.setItem("a", x);', TS],
  ['indexedDB.open("a");', TS],
  ['caches.open("a");', TS],
  ["URL.createObjectURL(blob);", TS],
  ["location.assign(x);", TS],
  ["window.location.href = x;", TS],
  ["location.replace(x);", TS],
  ["navigation.navigate(x);", TS],
  ["new Image();", TS],
  ["new Audio(x);", TS],
  ["open(x);", TS],
  ["window.open(x);", TS],
  ["globalThis.open(x);", TS],
  ['window["open"](x);', TS],
  ["el.ownerDocument.defaultView.open(x);", TS],
  ["form.submit();", TS],
  ["form.requestSubmit();", TS],
  ['el.setAttribute("src", x);', TS],
  ['el.setAttribute("HREF", x);', TS],
  ['el.setAttribute("download", "");', TS],
  ['el.setAttributeNS(XLINK, "xlink:href", x);', TS],
  ["img.src = x;", TS],
  ["a.href = x;", TS],
  ["a.download = x;", TS],
  ["button.formAction = x;", TS],
  ['el["src"] = x;', TS],
  ["Object.assign(img, { src: x });", TS],
  ['Object.assign(a, { "href": x });', TS],
  ['<img src={x} alt="" />', SVELTE],
  ["<img {src} alt='' />", SVELTE],
  ['<img srcset={x} alt="" />', SVELTE],
  ["<a href={x}>x</a>", SVELTE],
  ['<a href="#t" download>x</a>', SVELTE],
  ["<button formaction={x}>x</button>", SVELTE],
  ["<video poster={x}></video>", SVELTE],
  ['<object data={x} title="x"></object>', SVELTE],
  ["<form><button>x</button></form>", SVELTE],
  ['<iframe title="x"></iframe>', SVELTE],
  ["<embed />", SVELTE],
  ['<base target="_blank" />', SVELTE],
  ['<meta http-equiv="refresh" content="0" />', SVELTE],
  ['<svelte:element this="form"></svelte:element>', SVELTE],
  ['<svelte:element this={"iframe"}></svelte:element>', SVELTE],
  ['<script lang="ts">fetch(x);</script>', SVELTE],
  ...EXP07_FORMS,
];
// @spec("EXP-07")
for (const [text, path] of REQUESTS)
  test(`EXP-07 row: ${text} in ${path} is a finding of "${S3}"`, async () => {
    const found = await findings(text, path);
    assert.ok(
      found.some((m) => m.message.includes(S3)),
      JSON.stringify(found.map((m) => m.message.slice(0, 60))),
    );
  });

// @spec("EXP-07")
test("EXP-07: a button with no type is a finding of svelte/button-has-type, as it would submit a form around the table", async () => {
  const found = await findings("<button>x</button>", SVELTE);
  assert.ok(
    found.some((m) => m.ruleId === BUTTON_TYPE),
    JSON.stringify(found.map((m) => m.ruleId)),
  );
});

// A near miss of each EXP-07 ban stays clean: a ban that fires on everything goes red here
const NEAR: [string, string][] = [
  ["const open = (x: number) => x; open(1); pop.open = true;", TS],
  ["dialog.open; el.showPopover(); el.togglePopover();", TS],
  ["const send = props.send; send({ request: x }); const fetched = 1;", TS],
  ["const page = { offset: 0, limit: 10 }; const loc = x.locale;", TS],
  ['el.setAttribute("aria-label", x); el.setAttribute("data-id", x);', TS],
  ["el.dataset.id = x; el.title = x; const s = el.src;", TS],
  ["event.submitter; const storage = 1;", TS],
  ['<p data-id={x} title={x}>x</p><button type="button">x</button>', SVELTE],
  ['<svelte:element this="p"></svelte:element>', SVELTE],
  [
    '<svelte:element this={tag}></svelte:element><svelte:element this={"p"}></svelte:element>',
    SVELTE,
  ],
  ["<Form /><Meta /><Base />", SVELTE],
  [
    '<a href="#end">x</a><a HREF="#top">x</a><a href="#{id}-end">x</a><svg><use href="#icon" /><use xlink:href="#icon" /><rect fill="url(#g)" /></svg>',
    SVELTE,
  ],
  ['<button type="button">x</button><input type="search" />', SVELTE],
  [
    'const ref = "url(#g)"; const t = "a url"; const history = []; history.push(1);',
    TS,
  ],
  ["<Part data={x} {href} src={y} />", SVELTE],
  [
    'const o = { location: "before", action: "hide", src: 1 }; class C { cookie = 1; action = ""; m() { this.action = "x"; } }',
    TS,
  ],
  ["interface T { navigation: string; caches: number; fetch(): void }", TS],
  ["class C { location() { return 1; } }", TS],
  ["class P { open() {} m() { this.open(); new P().open(); } }", TS],
  [
    "abstract class A { abstract location: string; abstract fetch(): void }",
    TS,
  ],
  [
    "abstract class B { accessor location = 1; abstract accessor caches: number }",
    TS,
  ],
  ["row.parent.open(); node.top.history;", TS],
  ["props.storage.get(); const s = x.storage; registry.addModule(x);", TS],
  [`const a = "sdturl(1)"; const b = "url('#g')"; const c = 'url("#g")';`, TS],

  [
    "const { open } = props; const { history } = props; el.document2.opened; x.submit; props.onsubmit();",
    TS,
  ],
  [
    'el.setAttributeNS("src", "aria-label", x); el.setAttribute("datatype", x);',
    TS,
  ],
];
for (const [text, path] of NEAR)
  test(`EXP-07: ${text} in ${path} stays clean`, async () => {
    assert.deepEqual(
      (await findings(text, path)).map((m) => m.message.slice(0, 60)),
      [],
    );
  });

// @spec("EXP-07")
test("EXP-07: every tracked component source file is linted with the request bans, the globals open and history included", async () => {
  await everySourceHas(() => [S3]);
  for (const file of sources) {
    const entry = (await configOf(file)).rules[GLOBALS] as
      | [Linter.RuleSeverity, ...{ name: string; message?: string }[]]
      | undefined;
    assert.ok(
      entry &&
        (entry[0] === 2 || entry[0] === "error") &&
        entry
          .slice(1)
          .some((g) => typeof g === "object" && g.name === "open") &&
        entry
          .slice(1)
          .some((g) => typeof g === "object" && g.name === "history"),
      `${file} lacks the ban of the globals open and history`,
    );
    if (!file.endsWith(".svelte")) continue;
    const type = (await configOf(file)).rules[BUTTON_TYPE];
    const severity = Array.isArray(type) ? type[0] : type;
    assert.ok(
      severity === 2 || severity === "error",
      `${file} lacks ${BUTTON_TYPE}`,
    );
  }
});

test("EXP-07: the library's tests, the site and the scripts carry no request ban (the site fetches)", async () => {
  const others = [
    ...tracked("src/lib").filter((f) => f.endsWith(".test.ts")),
    ...tracked("site", "scripts"),
  ];
  assert.ok(
    others.some((f) => f.startsWith("site/")),
    "no site file was found",
  );
  for (const file of others) {
    assert.ok(
      !(await bansOf(file)).some((b) => b.startsWith(S3)),
      `${file} has the request ban`,
    );
    const globals = (await configOf(file)).rules[GLOBALS];
    assert.ok(
      globals === undefined ||
        (Array.isArray(globals) ? globals[0] : globals) === 0 ||
        (Array.isArray(globals) ? globals[0] : globals) === "off",
      `${file} bans a global`,
    );
  }
});

// IMP-01 (spec/site.md, PRD-W1): the site imports SvelteDT only through the package's exports. Its harness lints with
// no-restricted-imports as a real site file computes it, a .ts and a .svelte one.
for (const file of ["site/src/main.ts", "site/src/ListPage.svelte"])
  assert.ok(
    existsSync(`${ROOT}${file}`),
    `${file}, IMP-01's config source, is gone`,
  );
async function importsOnly(file: string, files: string[]) {
  const config = await configOf(file);
  const parserOptions = { ...config.languageOptions.parserOptions };
  delete parserOptions.projectService;
  delete parserOptions.project;
  return {
    files,
    plugins: { svelte },
    languageOptions: { ...config.languageOptions, parserOptions },
    rules: { [IMPORTS]: config.rules[IMPORTS] },
  };
}
const siteLint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [
    await importsOnly("site/src/main.ts", ["**/*.ts"]),
    await importsOnly("site/src/ListPage.svelte", ["**/*.svelte"]),
  ],
});
async function siteImports(text: string, filePath: string) {
  const [r] = await siteLint.lintText(text, {
    filePath: `${ROOT}${filePath}`,
  });
  assert.ok(r, "ESLint returned no result");
  assert.deepEqual(
    r.messages.filter((m) => m.fatal || m.ruleId === null),
    [],
    `${filePath} did not lint`,
  );
  return r.messages.map((m) => m.message);
}
const OUTSIDE = "SvelteDT from outside its exports (IMP-01, PRD-W1)";
const RECORD_004 = "a part or view.svelte.ts from outside src/lib (record 004";
const SITE_TS = "site/src/canary.ts";
const SITE_SVELTE = "site/src/Canary.svelte";
const SITE_DEEP = "site/browser/canary.spec.ts";
const IMPORT_ROWS: [string, string, string][] = [
  [
    'import { DataTable } from "../../src/lib/DataTable.svelte";',
    SITE_TS,
    OUTSIDE,
  ],
  ['export { DataTable } from "../../src/lib/index.ts";', SITE_TS, OUTSIDE],
  ['import { DataTable } from "../../dist/index.js";', SITE_TS, OUTSIDE],
  ['import "../../src/lib/styles.css";', SITE_TS, OUTSIDE],
  ['import { DataTable } from "./../../src/lib";', SITE_TS, OUTSIDE],
  [
    'import { DataTable } from "../src/lib/index.ts";',
    "site/server.ts",
    OUTSIDE,
  ],
  [
    '<script lang="ts">import { DataTable } from "../../src/lib/DataTable.svelte";</script>',
    SITE_SVELTE,
    OUTSIDE,
  ],
  [
    'import { DataTable } from "@coding_doc/sveltedt/src/lib/DataTable.svelte";',
    SITE_TS,
    OUTSIDE,
  ],
  [
    'import { DataTable } from "@coding_doc/sveltedt/dist/index.js";',
    SITE_TS,
    OUTSIDE,
  ],
  // record 004's own pattern, which the site's block repeats: a path no IMP-01 branch reads
  ['import P from "lib/src/lib/parts/Pager.svelte";', SITE_TS, RECORD_004],
];
// @spec("IMP-01")
for (const [text, path, ban] of IMPORT_ROWS)
  test(`IMP-01 row: ${text} in ${path} is a finding of "${ban}"`, async () => {
    const found = await siteImports(text, path);
    assert.ok(
      found.some((m) => m.includes(ban)),
      JSON.stringify(found.map((m) => m.slice(0, 80))),
    );
  });

const IMPORT_NEAR: [string, string][] = [
  ['import { DataTable } from "@coding_doc/sveltedt";', SITE_TS],
  [
    'import { createConnection } from "@coding_doc/sveltedt/connection";',
    SITE_TS,
  ],
  ['import "@coding_doc/sveltedt/styles.css";', SITE_TS],
  ['import { rows } from "../lib/rows.ts";', SITE_TS],
  ['import { columns } from "./columns.ts";', SITE_TS],
  ['import { x } from "../src/library/x.ts";', "site/server.ts"],
  ['import { x } from "../../distinct/x.ts";', SITE_TS],
  ['import { x } from "@coding_doc/sveltedt/srcs";', SITE_TS],
  ['import { x } from "@coding_doc/sveltedt-extra/src/x";', SITE_TS],
  ['import { pages } from "../src/release.ts";', SITE_DEEP],
  ['import { check } from "../../scripts/check-stylesheet.ts";', SITE_DEEP],
  ['import { texts } from "../../test/date-texts.ts";', SITE_TS],
];
for (const [text, path] of IMPORT_NEAR)
  test(`IMP-01: ${text} in ${path} stays clean`, async () => {
    assert.deepEqual(await siteImports(text, path), []);
  });

// @spec("IMP-01")
test("IMP-01: every tracked site source file is linted with the exports ban and record 004's", async () => {
  const site = execFileSync("git", ["ls-files", "site"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter((f) => /\.(svelte|ts|js|mjs)$/.test(f));
  assert.ok(site.length > 0, "no site source file was found");
  for (const file of site) {
    if (await real.isPathIgnored(file)) continue;
    const entry = (await configOf(file)).rules[IMPORTS] as
      [Linter.RuleSeverity, { patterns?: { message?: string }[] }] | undefined;
    const messages = (entry?.[1]?.patterns ?? []).map((p) => p.message ?? "");
    for (const ban of [OUTSIDE, RECORD_004])
      assert.ok(
        (entry?.[0] === 2 || entry?.[0] === "error") &&
          messages.some((m) => m.includes(ban)),
        `${file} lacks "${ban}"`,
      );
  }
});

// GATE-01 (G4): a browser spec takes `test` from site/browser/fixture.ts, whose page collects Chromium's V8 coverage; a
// spec that imports it from Playwright runs without collecting, and its lines stay uncovered. The calibration specs
// under budget/ run a bare page. Each row lints a planted spec with no-restricted-imports as the real config computes
// it for a real file of the same folder; the block must keep IMP-01's patterns.
const spec = async (text: string, configFile: string, filePath: string) => {
  const [r] = await new ESLint({
    cwd: ROOT,
    overrideConfigFile: true,
    overrideConfig: [await importsOnly(configFile, ["**/*.ts"])],
  }).lintText(text, { filePath: `${ROOT}${filePath}` });
  assert.ok(r, "ESLint returned no result");
  assert.deepEqual(
    r.messages.filter((m) => m.fatal),
    [],
    `${filePath} did not lint`,
  );
  return r.messages.filter((m) => m.ruleId === IMPORTS).map((m) => m.message);
};
const SPEC = "site/browser/look.spec.ts";
const SPEC_FILE = "site/browser/canary.spec.ts";
const FROM_FIXTURE = /\.\/fixture\.ts/;
// @spec("GATE-01")
for (const text of [
  'import { test } from "@playwright/test";',
  'import { expect, test } from "@playwright/test";',
  'import { test as base, type Page } from "@playwright/test";',
  'import * as pw from "@playwright/test";',
])
  test(`browser specs: ${text} in a spec under site/browser/ is an error naming the fixture`, async () => {
    const found = await spec(text, SPEC, SPEC_FILE);
    assert.equal(found.length, 1, JSON.stringify(found));
    assert.match(found[0], FROM_FIXTURE);
  });
for (const [text, configFile, path] of [
  ['import { test } from "./fixture.ts";', SPEC, SPEC_FILE],
  ['import { expect, test, type Page } from "./fixture.ts";', SPEC, SPEC_FILE],
  [
    'import { expect, type Page, type Locator } from "@playwright/test";',
    SPEC,
    SPEC_FILE,
  ],
  [
    'import { test } from "@playwright/test";',
    "site/browser/budget/calibration.spec.ts",
    "site/browser/budget/canary.spec.ts",
  ],
  [
    'import { test as base } from "@playwright/test";',
    "site/browser/fixture.ts",
    "site/browser/fixture.ts",
  ],
])
  test(`browser specs: ${text} in ${path} stays clean`, async () => {
    assert.deepEqual(await spec(text, configFile, path), []);
  });
// @spec("IMP-01")
test("browser specs: the block for them keeps IMP-01's exports ban and record 004's", async () => {
  for (const [text, ban] of [
    ['import { DataTable } from "../../src/lib/DataTable.svelte";', OUTSIDE],
    ['import P from "lib/src/lib/parts/Pager.svelte";', RECORD_004],
  ]) {
    const found = await spec(text, SPEC, SPEC_FILE);
    assert.ok(
      found.some((m) => m.includes(ban)),
      `${text}: ${JSON.stringify(found.map((m) => m.slice(0, 80)))}`,
    );
  }
});

// GATE-14 (spec/gate.md): a browser spec reads the browser's state only through a web-first assertion or expect.poll, which retry
// until the browser settles; `expect(await read())` reads once, right after an input, and fails when an engine settles
// late (run 49180725498: the skip link's scroll in Linux WebKit). The harness lints with no-restricted-syntax as the
// real config computes it for a migrated spec; the files not yet migrated are UNMIGRATED's keys (eslint.config.mjs).
const READ = "a one-shot read of the browser's state (GATE-14";
const MIGRATED = "site/browser/sweep.spec.ts";
assert.ok(existsSync(`${ROOT}${MIGRATED}`), `${MIGRATED} is gone`);
const browserLint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [await only(MIGRATED, ["**/*.ts"])],
});
async function reads(text: string) {
  const [r] = await browserLint.lintText(text, {
    filePath: `${ROOT}site/browser/canary.spec.ts`,
  });
  assert.ok(r, "ESLint returned no result");
  assert.deepEqual(
    r.messages.filter((m) => m.fatal),
    [],
    "did not lint",
  );
  return r.messages.filter((m) => m.message.startsWith(READ));
}
// @spec("GATE-14")
for (const text of [
  "expect(await page.title()).toBe('x');",
  "expect(\n  await scrolls(page),\n  'the window stays',\n).toEqual({ x: 0, y: 0 });",
  "expect((await box()).y).toBe(0);",
  "expect(Math.abs((await gaps()).end)).toBeLessThan(1);",
  "expect(await scrolls(page)).not.toEqual({ x: 0, y: 0 });",
  "expect.soft(await page.title()).toBe('x');",
  "expect(wide).toBe(await width());",
  "expect(wide).not.toBe((await box()).width);",
  "expect.soft(wide).toBe(await width());",
  // the outer read only: the await inside the evaluated function runs in the browser, inside the one read
  "expect(await page.evaluate(async () => { await x; return 1; })).toBe(1);",
])
  test(`GATE-14 row: ${JSON.stringify(text)} in a browser spec is a finding`, async () => {
    assert.equal((await reads(`async () => { ${text} };`)).length, 1);
  });
for (const text of [
  "await expect.poll(() => scrolls(page)).toEqual({ x: 0, y: 0 });",
  "await expect(page.getByRole('table')).toBeVisible();",
  "await expect(async () => { expect(await scrolls(page)).toEqual({ x: 0, y: 0 }); }).toPass();",
  "await expect(page.evaluate(() => 1)).resolves.toBe(1);",
])
  test(`GATE-14: ${text} stays clean`, async () => {
    assert.deepEqual(await reads(`async () => { ${text} };`), []);
  });

const browserFiles = tracked("site/browser").filter((f) => f.endsWith(".ts"));
const { UNMIGRATED } = (await import(
  new URL("../eslint.config.mjs", import.meta.url).href
)) as { UNMIGRATED: Record<string, number> };
const unmigrated = Object.keys(UNMIGRATED);
// POL-06's spec and the one ban it may break (the POL-06 test below holds the exception to them)
const CANARY_SPEC = "site/browser/trusted-types.spec.ts";
const INSERT_ADJACENT = "insertAdjacentHTML (PRD-S2)";
// @spec("GATE-14")
test("GATE-14: every browser file but the unmigrated ones has the read ban, and each keeps every script ban", async () => {
  const scripts = await bansOf("site/src/main.ts");
  assert.ok(scripts.length > 0, "site/src/main.ts has no ban");
  for (const file of browserFiles) {
    const bans = await bansOf(file);
    // POL-06's spec has the one exception, which the test below holds to its file and its ban
    for (const ban of scripts.filter(
      (b) => file !== CANARY_SPEC || !b.startsWith(INSERT_ADJACENT),
    ))
      assert.ok(bans.includes(ban), `${file} lacks "${ban.slice(0, 50)}"`);
    assert.equal(
      bans.some((b) => b.startsWith(READ)),
      !unmigrated.includes(file),
      `${file}: the read ban`,
    );
  }
});
// POL-06's spec writes a plain string to an HTML sink to prove the engine enforces Trusted Types: it alone may name
// insertAdjacentHTML, and it loses no other ban; every other browser file keeps that ban
test("POL-06: only the insertAdjacentHTML ban is lifted, and only for POL-06's spec", async () => {
  const scripts = await bansOf("site/src/main.ts");
  assert.ok(
    scripts.some((b) => b.startsWith(INSERT_ADJACENT)),
    "site/src/main.ts lacks the insertAdjacentHTML ban",
  );
  assert.ok(
    browserFiles.includes(CANARY_SPEC),
    `${CANARY_SPEC} is not tracked`,
  );
  const bans = await bansOf(CANARY_SPEC);
  for (const ban of scripts)
    assert.equal(
      bans.includes(ban),
      !ban.startsWith(INSERT_ADJACENT),
      `${CANARY_SPEC}: "${ban.slice(0, 50)}"`,
    );
  assert.ok(
    bans.some((b) => b.startsWith(READ)),
    `${CANARY_SPEC} lacks the read ban`,
  );
  for (const file of browserFiles.filter((f) => f !== CANARY_SPEC))
    assert.ok(
      (await bansOf(file)).some((b) => b.startsWith(INSERT_ADJACENT)),
      `${file} lacks the insertAdjacentHTML ban`,
    );
});
// The map only shrinks: it holds no more files than UNMIGRATED_MOST (lowered with each migrated file), each a tracked
// browser file (ESLint's no-dupe-keys refuses a file listed twice), and each file's count is the reads it holds now, so
// a new read fails here and a migrated one lowers its figure (a file with none leaves the map)
const UNMIGRATED_MOST = 1;
test("GATE-14: the unmigrated map does not grow, and each file on it holds as many one-shot reads as it lists", async () => {
  assert.ok(
    unmigrated.length <= UNMIGRATED_MOST,
    `UNMIGRATED holds ${unmigrated.length} files, more than ${UNMIGRATED_MOST}: migrate a file's reads instead of listing it`,
  );
  const moved: string[] = [];
  for (const [file, listed] of Object.entries(UNMIGRATED)) {
    assert.ok(browserFiles.includes(file), `${file} is not a browser file`);
    const [r] = await browserLint.lintFiles([`${ROOT}${file}`]);
    assert.ok(r, `ESLint returned no result for ${file}`);
    const found = r.messages.filter((m) => m.message.startsWith(READ)).length;
    if (found > listed)
      moved.push(
        `${file}: ${found} one-shot reads, ${listed} listed: read the new one through a web-first assertion or expect.poll`,
      );
    else if (found === 0)
      moved.push(`${file} holds no read: take it off UNMIGRATED`);
    else if (found < listed)
      moved.push(
        `${file}: ${found} one-shot reads, ${listed} listed: lower its count to ${found}`,
      );
  }
  assert.deepEqual(moved, [], moved.join("\n"));
});

// GATE-14 (spec/gate.md): Playwright's own rules, from eslint-plugin-playwright, each an error in every browser file
const PLAYWRIGHT_RULES = [
  "missing-playwright-await",
  "no-element-handle",
  "no-eval",
  "no-focused-test",
  "no-force-option",
  "no-networkidle",
  "no-page-pause",
  "no-skipped-test",
  "no-unnecessary-assertions",
  "no-unsafe-references",
  "no-unused-locators",
  "no-useless-await",
  "no-useless-not",
  "no-wait-for-navigation",
  "no-wait-for-selector",
  "no-wait-for-timeout",
  "prefer-to-have-count",
  "prefer-web-first-assertions",
  "valid-describe-callback",
  "valid-expect",
  "valid-expect-in-promise",
  "valid-test-tags",
  "valid-title",
].map((rule) => `playwright/${rule}`);
// The two calls Playwright's rules refuse but a few rows need, each behind a helper of site/browser/exempt.ts
const EXEMPT = "site/browser/exempt.ts";
const EXEMPTED = [
  "playwright/no-force-option",
  "playwright/no-wait-for-timeout",
];
// @spec("GATE-14")
test("GATE-14: every browser file has exactly the listed Playwright rules, each an error, exempt.ts aside for its two", async () => {
  for (const file of browserFiles) {
    const { rules } = await configOf(file);
    assert.deepEqual(
      Object.keys(rules)
        .filter((r) => r.startsWith("playwright/"))
        .sort(),
      PLAYWRIGHT_RULES,
      `${file}: the Playwright rules`,
    );
    for (const rule of PLAYWRIGHT_RULES) {
      const entry = rules[rule];
      const severity = Array.isArray(entry) ? entry[0] : entry;
      assert.equal(
        severity === 2 || severity === "error",
        !(file === EXEMPT && EXEMPTED.includes(rule)),
        `${file}: ${rule}`,
      );
    }
  }
});
// exempt.ts holds the two refused calls and no third: with its two rules back on, it has one finding of each
// @spec("GATE-14")
test("GATE-14: exempt.ts makes one forced click and one fixed wait", async () => {
  const strict = new ESLint({
    cwd: ROOT,
    overrideConfig: [
      {
        files: [EXEMPT],
        rules: Object.fromEntries(EXEMPTED.map((r) => [r, "error"])),
      },
    ],
  });
  const [r] = await strict.lintFiles([`${ROOT}${EXEMPT}`]);
  assert.deepEqual(r?.messages.map((m) => m.ruleId).sort(), EXEMPTED);
});
// Only the rows that need them use the helpers, as often as they do now: a new use is a new exception, made here
// @spec("GATE-14")
test("GATE-14: pressDisabled, waitForLateEffect and readOnce are used only by the listed files, as often as listed", () => {
  const uses = execFileSync(
    "git",
    [
      "grep",
      "-cwE",
      "pressDisabled|waitForLateEffect|readOnce",
      "--",
      "site/browser",
    ],
    { cwd: ROOT, encoding: "utf8" },
  )
    .split("\n")
    .filter((line) => line && !line.startsWith(`${EXEMPT}:`));
  // Each count is the lines naming a helper: the import and each call
  assert.deepEqual(uses.sort(), [
    "site/browser/chooser-drag.spec.ts:9",
    "site/browser/chooser-icons.spec.ts:3",
    "site/browser/columns-grip.spec.ts:6",
    "site/browser/columns-marks.spec.ts:7",
    "site/browser/columns-order.spec.ts:9",
    "site/browser/columns-page.ts:2",
    "site/browser/columns-scroll.spec.ts:7",
    "site/browser/columns-widths.spec.ts:5",
    "site/browser/columns.spec.ts:4",
    "site/browser/compact-forced.spec.ts:2",
    "site/browser/consumer.spec.ts:27",
    "site/browser/csp.ts:2",
    "site/browser/filter-dialog-focus.spec.ts:6",
    "site/browser/filter-dialog.spec.ts:4",
    "site/browser/focus-ring-clip.spec.ts:3",
    "site/browser/focus-scroll.spec.ts:3",
    "site/browser/forced-checks.ts:4",
    "site/browser/full-cell.spec.ts:4",
    "site/browser/full.spec.ts:2",
    "site/browser/gallery-code.spec.ts:2",
    "site/browser/header-gap.spec.ts:2",
    "site/browser/host.spec.ts:2",
    "site/browser/keys.spec.ts:6",
    "site/browser/local.spec.ts:2",
    "site/browser/look.spec.ts:3",
    "site/browser/page-width.spec.ts:2",
    "site/browser/pager.spec.ts:5",
    "site/browser/press.spec.ts:4",
    "site/browser/search.spec.ts:2",
    "site/browser/select.spec.ts:17",
    "site/browser/slow-load.spec.ts:11",
    "site/browser/slow-page.ts:2",
    "site/browser/sort-mark.spec.ts:3",
    "site/browser/sort.spec.ts:4",
    "site/browser/states.spec.ts:2",
    "site/browser/sticky-columns.spec.ts:4",
    "site/browser/sticky-focus.spec.ts:12",
    "site/browser/sticky.spec.ts:2",
    "site/browser/table.spec.ts:3",
    "site/browser/variants.spec.ts:7",
    "site/browser/views-a11y.spec.ts:3",
  ]);
});
