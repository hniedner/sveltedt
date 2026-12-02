// THEME-07 (spec/table.md): the component source gives no element a style attribute, in markup or through
// setAttribute, nor a style: directive. THEME-08, its script half: the library's source writes no class from a script.
// The mechanism is the no-restricted-syntax bans of eslint.config.mjs; this file plants each row of the statement and
// lints it with the bans as configured, so a ban dropped or broken goes red.
// The full config cannot lint a virtual path (typescript-eslint's project service), so the lint here takes only the
// computed parser options (minus the project service) and the computed no-restricted-syntax entry of a real file.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import type { Linter } from "eslint";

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

async function only(file: string, files: string[]) {
  const config = await configOf(file);
  const parserOptions = { ...config.languageOptions.parserOptions };
  delete parserOptions.projectService;
  delete parserOptions.project;
  return {
    files,
    languageOptions: { ...config.languageOptions, parserOptions },
    rules: { "no-restricted-syntax": config.rules["no-restricted-syntax"] },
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
async function messages(text: string, filePath: string) {
  const [r] = await lint.lintText(text, { filePath: `${ROOT}${filePath}` });
  assert.ok(r, "ESLint returned no result");
  assert.deepEqual(
    r.messages.filter((m) => m.fatal || m.ruleId === null),
    [],
    `${filePath} did not lint`,
  );
  return r.messages.filter((m) => m.ruleId === "no-restricted-syntax");
}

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

const tracked = (...paths: string[]) =>
  execFileSync("git", ["ls-files", ...paths], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(svelte|ts|js|mjs)$/.test(f));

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

test("THEME-07: every tracked component source file is linted with the bans for its kind", async () => {
  assert.ok(sources.length > 0, "no component source file was found");
  for (const file of sources) {
    assert.equal(await real.isPathIgnored(file), false, `${file} is ignored`);
    const bans = await bansOf(file);
    const wanted = file.endsWith(".svelte")
      ? [STYLE_ATTRIBUTE, SHORTHAND, DIRECTIVE, SET_ATTRIBUTE, CLASS_WRITE]
      : [SET_ATTRIBUTE, CLASS_WRITE];
    for (const ban of wanted)
      assert.ok(
        bans.some((b) => b.startsWith(ban)),
        `${file} lacks the ban "${ban}"`,
      );
  }
});
