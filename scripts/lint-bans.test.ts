// THEME-07 (spec/table.md): the component source gives no element a style attribute, in markup or through
// setAttribute, nor a style: directive. The mechanism is the no-restricted-syntax bans of eslint.config.mjs; this file
// plants each row of the statement and lints it with the bans as configured, so a ban dropped or broken goes red.
// The full config cannot lint a virtual path (typescript-eslint's project service), so the lint here takes only the
// computed parser options (minus the project service) and the computed no-restricted-syntax entry of a real file.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
      ? [STYLE_ATTRIBUTE, SHORTHAND, DIRECTIVE, SET_ATTRIBUTE]
      : [SET_ATTRIBUTE];
    for (const ban of wanted)
      assert.ok(
        bans.some((b) => b.startsWith(ban)),
        `${file} lacks the ban "${ban}"`,
      );
  }
});
