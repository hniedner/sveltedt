// supply-config: SUP-06 and SUP-10 of spec/release.md, the package manager's settings (`pnpm-workspace.yaml` at the
// root, in `consumer/` and in `windows/`), for check-supply.ts. pnpm 12 runs a dependency's install script only when
// `allowBuilds` allows it or `dangerouslyAllowAllBuilds` is on; `strictDepBuilds` makes an unlisted script fail the
// install. Those rules are pnpm 12's, so each project's manifest must name an exact pnpm 12 in `packageManager` and
// hold no `devEngines.packageManager`, which pnpm and pnpm/action-setup take first (an older pnpm ignores the rules,
// and pnpm 9 runs every script). The settings may hold only the keys this file reads or knows to be harmless; any other
// key is a finding, so a setting pnpm adds later (or one such as `permissions`, `include`, `configDependencies` or
// `pnpmfile`, which bring permissions, settings or hooks from elsewhere) is never an unread pass. A tracked `.npmrc`,
// pnpmfile, other workspace file or `package.yaml`/`package.json5` manifest anywhere is a finding for the same reason.
// No tracked manifest, a project's of a workspace or any other, may have install hooks of its own (`preinstall`,
// `postinstall`, `prepare`, ...), which pnpm runs on every install in its folder whatever `allowBuilds` says, and one
// the scan cannot read (pnpm reads more than JSON.parse does, such as a byte-order mark first) is a finding.
// `pmOnFail`, `minimumReleaseAge`, `minimumReleaseAgeExclude` and `overrides` are allowed and not judged here: none
// lets a script run; `patchedDependencies` is SUP-10's (refused outside `windows/`). The files of `consumer/` and
// `windows/` are SUP-10's, each folder's read when its manifest or settings are tracked. Stated limits: the user's and
// the runner's global pnpm settings are not read, nor settings by environment (check-supply.ts reads those in the
// workflows), nor the scripts a project runs by name, nor the `pnpm` field of a manifest (pnpm 12 no longer reads it:
// its CHANGELOG, 12.x "Running scripts and commands"), nor a comment that is a reason in form but not in content.
import { isMap, isScalar, isSeq } from "yaml";
import type { Pair, YAMLMap } from "yaml";

export const SETTINGS = "pnpm-workspace.yaml";
/** The folders of the projects with their own settings: the root (SUP-06), the consumer and the Windows tests
 * (SUP-10). */
export const PROJECTS = [
  ["SUP-06", ""],
  ["SUP-10", "consumer/"],
  ["SUP-10", "windows/"],
] as const;
/** Settings, hooks or manifests the scan does not read: `.npmrc`, a pnpmfile, a workspace file (outside PROJECTS) and a
 * manifest in another format, which pnpm reads in place of `package.json`. */
const OTHER_SETTINGS =
  /(?:^|\/)(?:\.npmrc|\.pnpmfile\.[cm]js|pnpm-workspace\.ya?ml|package\.ya?ml|package\.json5)$/;
const isProjectSettings = (f: string): boolean =>
  PROJECTS.some(([, dir]) => f === dir + SETTINGS);
const MANIFEST = /(?:^|\/)package\.json$/;
/** The tracked files SUP-06 and SUP-10 read: the settings, every other settings or hook file, and the manifests. */
export const isSettingsFile = (f: string): boolean =>
  OTHER_SETTINGS.test(f) || MANIFEST.test(f);

const KEYS = new Set([
  "packages",
  "pmOnFail",
  "allowBuilds",
  "strictDepBuilds",
  "dangerouslyAllowAllBuilds",
  "minimumReleaseAge",
  "minimumReleaseAgeExclude",
  "overrides",
  "patchedDependencies",
]);
/** A comment line's text holding a letter, and not an allow-list entry commented out (`# esbuild: true`). */
const REASON =
  /^[ \t]*#(?![ \t]*[^\s:]+[ \t]*:[ \t]*(?:true|false)\b)[^\n]*\p{L}/u;
const EXACT_PNPM_12 = /^pnpm@12\.\d+\.\d+(?:\+sha\d+\.[0-9a-f]+)?$/;
const HOOKS = new Set([
  "pnpm:devPreinstall",
  "preinstall",
  "install",
  "postinstall",
  "preprepare",
  "prepare",
  "postprepare",
]);
/** The text of the line that holds `offset`, from `offset` to its end. */
const restOfLine = (text: string, offset: number): string =>
  text.slice(offset, (text.indexOf("\n", offset) + 1 || text.length + 1) - 1);

/** The line directly above the one holding `offset` ("" on the first line). */
const lineAbove = (text: string, offset: number): string =>
  text.slice(0, offset).split("\n").at(-2) ?? "";

/** Why one `allowBuilds` entry is not allowed as written, or null. */
function entryProblem(pair: Pair, text: string): string | null {
  const name = isScalar(pair.key) ? String(pair.key.value) : "a key";
  const value = isScalar(pair.value) ? pair.value.value : undefined;
  if (value === false) return null;
  if (value !== true)
    return `allowBuilds "${name}" is neither true nor false (undecided)`;
  if (name.includes("*")) return `allowBuilds "${name}" holds *`;
  const keyAt = isScalar(pair.key) ? pair.key.range?.[0] : undefined;
  const valueEnd = isScalar(pair.value) ? pair.value.range?.[1] : undefined;
  if (keyAt === undefined || valueEnd === undefined)
    return `allowBuilds "${name}": its place in the file cannot be read`;
  return REASON.test(restOfLine(text, valueEnd)) ||
    REASON.test(lineAbove(text, keyAt))
    ? null
    : `allowBuilds "${name}" is allowed with no reason beside it or directly above it`;
}

/** SUP-06: the problems of the settings, the top mapping of a document parsed from `text`. */
export function settingsProblems(top: YAMLMap, text: string): string[] {
  const found: string[] = [];
  for (const pair of top.items) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    if (!KEYS.has(key)) found.push(`"${key}" is not read by the scan`);
  }
  const strict = top.get("strictDepBuilds");
  if (strict !== true)
    found.push(
      "strictDepBuilds is not true: an unlisted install script is only warned about",
    );
  if (
    top.has("dangerouslyAllowAllBuilds") &&
    top.get("dangerouslyAllowAllBuilds") !== false
  )
    found.push(
      "dangerouslyAllowAllBuilds is not false: every install script may run",
    );
  if (!top.has("allowBuilds")) return found;
  const allow = top.get("allowBuilds", true);
  if (!isMap(allow)) return [...found, "allowBuilds is not a mapping"];
  if (allow.flow && allow.items.length)
    return [
      ...found,
      "allowBuilds is a flow mapping, where no entry can carry its reason",
    ];
  for (const pair of allow.items) {
    const problem = entryProblem(pair, text);
    if (problem) found.push(problem);
  }
  return found;
}

/** A manifest's parsed JSON as a record, or null when it cannot be read as one. */
const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
function record(text: string | undefined): Record<string, unknown> | null {
  try {
    const m = JSON.parse(text ?? "") as unknown;
    return isRecord(m) ? m : null;
  } catch {
    return null;
  }
}

/** SUP-06: every tracked file of OTHER_SETTINGS, as [file, message]. */
export const otherProblems = (files: Map<string, string>): [string, string][] =>
  [...files.keys()]
    .filter((f) => OTHER_SETTINGS.test(f) && !isProjectSettings(f))
    .map((f) => [
      f,
      "settings or hooks outside the settings file, which the scan does not read",
    ]);

/** Why a project's manifest may run code of its own on install, or why it cannot be read. */
function hookProblems(m: Record<string, unknown> | null): string[] {
  if (!m) return ["the manifest cannot be read"];
  const scripts = m.scripts ?? {};
  if (typeof scripts !== "object" || scripts === null || Array.isArray(scripts))
    return ["its scripts are not a mapping"];
  return Object.keys(scripts)
    .filter((k) => HOOKS.has(k))
    .map(
      (k) =>
        `the install hook "${k}" runs on every install, outside allowBuilds`,
    );
}

/**
 * SUP-06 and SUP-10: the findings of the projects of the workspace in `dir` (its settings' mapping `top`, or null when
 * unreadable), as [file, message]: its manifest's packageManager when not an exact pnpm 12; a project manifest that
 * is missing; a `packages` entry that is not a literal folder holding a tracked manifest.
 */
export function projectProblems(
  dir: string,
  files: Map<string, string>,
  top: YAMLMap | null,
): [string, string][] {
  const root = `${dir}package.json`;
  const m = record(files.get(root));
  const found: [string, string][] = [];
  if (
    m &&
    (typeof m.packageManager !== "string" ||
      !EXACT_PNPM_12.test(m.packageManager))
  )
    found.push([
      root,
      `packageManager ${JSON.stringify(m.packageManager)} is not an exact pnpm 12, whose build rules the scan reads`,
    ]);
  // pnpm and pnpm/action-setup take devEngines.packageManager before packageManager: it could pick an older pnpm
  if (
    m &&
    m.devEngines !== undefined &&
    (!isRecord(m.devEngines) || "packageManager" in m.devEngines)
  )
    found.push([
      root,
      "devEngines.packageManager may pick a pnpm other than packageManager",
    ]);
  const projects = [root];
  const packages = top?.get("packages", true);
  const list: unknown =
    packages === undefined ? [] : isSeq(packages) ? packages.toJSON() : null;
  if (!Array.isArray(list))
    found.push([dir + SETTINGS, "packages is not a list"]);
  else
    for (const p of list as unknown[]) {
      // "." is the root itself, already read (Changesets finds the package through it)
      if (p === ".") continue;
      const manifest = `${dir}${String(p)}/package.json`;
      // a glob, a negation or a `./` path never names a tracked file, so only a literal folder passes
      if (typeof p === "string" && files.has(manifest)) projects.push(manifest);
      else
        found.push([
          dir + SETTINGS,
          `packages entry ${JSON.stringify(p)} is not a literal folder holding a tracked package.json`,
        ]);
    }
  for (const f of projects)
    if (!files.has(f)) found.push([f, "the manifest is missing"]);
  for (const msg of patchProblems(dir, files, top, m))
    found.push([dir + SETTINGS, msg]);
  return found;
}

/** A tracked patch file of a project folder, which SUP-10 reads beside its settings. */
export const PATCH = /^(?:consumer\/|windows\/)?patches\/[^/\\]+\.patch$/;

/**
 * SUP-10: `patchedDependencies`, which changes a dependency's code before anything runs it. Allowed in `windows/`
 * only (a root patch would test against code consumers never get; a consumer patch defeats the consumer's install as
 * a consumer does it). Each entry's key is `name@x.y.z` for the exact version the folder's manifest pins, its value a
 * tracked file of the folder's `patches/`, and the patched package is not allowed to build: a patch then changes no
 * code that runs at install, as pnpm 12 builds a package whose patch adds a build script only under `allowBuilds`.
 * pnpm itself fails a missing, unused or changed patch. Not judged: what a patch's code does (the pull request's
 * review), and an `overrides` entry that moves the installed version (pnpm then fails the Windows job: unused patch).
 */
function patchProblems(
  dir: string,
  files: Map<string, string>,
  top: YAMLMap | null,
  m: Record<string, unknown> | null,
): string[] {
  const entries = top?.get("patchedDependencies", true);
  if (entries === undefined) return [];
  if (dir !== "windows/")
    return [
      "patchedDependencies outside windows/, the only folder whose tests may run patched code",
    ];
  if (!isMap(entries)) return ["patchedDependencies is not a mapping"];
  const pins = {
    ...(isRecord(m?.dependencies) ? m.dependencies : {}),
    ...(isRecord(m?.devDependencies) ? m.devDependencies : {}),
  };
  const allow = top?.get("allowBuilds", true);
  // The packages allowBuilds allows, by name: a key may also carry versions or a git source (`nx@21.6.4 || 21.6.5`)
  const builds = new Set(
    (isMap(allow) ? allow.items : [])
      .filter((p) => isScalar(p.value) && p.value.value === true)
      .map(
        (p) => /^@?[^@]+/.exec(String(isScalar(p.key) ? p.key.value : ""))?.[0],
      ),
  );
  return entries.items.flatMap((pair) => {
    const key = isScalar(pair.key) ? pair.key.value : undefined;
    const value = isScalar(pair.value) ? pair.value.value : undefined;
    const [, name, version] = /^(.+)@(\d+\.\d+\.\d+)$/.exec(String(key)) ?? [];
    const found: string[] = [];
    if (!name || pins[name] !== version)
      found.push(
        `patchedDependencies "${String(key)}" is not name@version for the exact version ${dir}package.json pins`,
      );
    if (
      typeof value !== "string" ||
      !PATCH.test(dir + value) ||
      !files.has(dir + value)
    )
      found.push(
        `patchedDependencies "${String(key)}": ${JSON.stringify(value)} is not a tracked .patch file directly in ${dir}patches/`,
      );
    if (name && builds.has(name))
      found.push(
        `patchedDependencies "${String(key)}": ${name} is allowed to build, so its patch could change code that runs at install`,
      );
    return found;
  });
}

/** SUP-06 and SUP-10: every tracked manifest's install hooks, or that it cannot be read, as [id, file, message]: an
 * install in its folder runs its hooks, whether or not it is a project of a workspace. SUP-10 in a project of its own,
 * SUP-06 otherwise. */
export const manifestHooks = (
  files: Map<string, string>,
): [string, string, string][] =>
  [...files]
    .filter(([f]) => MANIFEST.test(f))
    .flatMap(([f, text]) => {
      const id = PROJECTS.some(([, dir]) => dir && f.startsWith(dir))
        ? "SUP-10"
        : "SUP-06";
      return hookProblems(record(text)).map((msg): [string, string, string] => [
        id,
        f,
        msg,
      ]);
    });

// ---- SUP-06's and SUP-10's example rows: [label, found, files planted over a copy of the real files]
const allowed = (entries: string, extra = ""): string =>
  `strictDepBuilds: true\n${extra}allowBuilds:\n${entries}`;
const plain = (text: string): Record<string, string> => ({ [SETTINGS]: text });
const CLEAN = "allowBuilds: {}\nstrictDepBuilds: true\n";
// A project in `dir` pinning Guidepup (0.40.0 unless `pin`), with `settings` and a tracked patch file under its patches/
const PATCH_KEY = '"@guidepup/guidepup@0.40.0"';
const PATCH_FILE = "patches/@guidepup__guidepup@0.40.0.patch";
const patches = (key = PATCH_KEY, file = PATCH_FILE): string =>
  `patchedDependencies:\n  ${key}: ${file}\n`;
const patched = (dir: string, settings: string, pin = "0.40.0") => ({
  [`${dir}package.json`]: JSON.stringify({
    packageManager: "pnpm@12.19.0",
    devDependencies: { "@guidepup/guidepup": pin },
  }),
  [`${dir}${SETTINGS}`]: settings,
  [`${dir}${PATCH_FILE}`]: "diff --git a/x.js b/x.js\n",
});
export const SUP06: [string, boolean, Record<string, string>][] = [
  [
    "no package allowed, and an unlisted package with a script fails the install",
    false,
    plain("allowBuilds: {}\nstrictDepBuilds: true\n"),
  ],
  [
    "esbuild allowed, with the reason its script must run beside it",
    false,
    plain(
      allowed(
        "  esbuild: true # its postinstall fetches the platform binary\n",
      ),
    ),
  ],
  [
    "esbuild allowed as the first entry, with its reason on the line above",
    false,
    plain(
      allowed(
        "  # its postinstall fetches the platform binary\n  esbuild: true\n",
      ),
    ),
  ],
  ["esbuild allowed with no reason", true, plain(allowed("  esbuild: true\n"))],
  [
    "esbuild allowed, with a blank line between it and the reason above",
    true,
    plain(
      allowed(
        "  # its postinstall fetches the platform binary\n\n  esbuild: true\n",
      ),
    ),
  ],
  [
    "every package allowed",
    true,
    plain(
      "allowBuilds: {}\nstrictDepBuilds: true\ndangerouslyAllowAllBuilds: true\n",
    ),
  ],
  [
    "dangerouslyAllowAllBuilds: false",
    false,
    plain(
      "allowBuilds: {}\nstrictDepBuilds: true\ndangerouslyAllowAllBuilds: false\n",
    ),
  ],
  [
    "an unlisted package with a script only warned about, the install going on",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: false\n"),
  ],
  ["strictDepBuilds not written", true, plain("allowBuilds: {}\n")],
  [
    "esbuild refused (set to false) with no reason",
    false,
    plain(allowed("  esbuild: false\n")),
  ],
  [
    "esbuild left undecided (any value other than true or false)",
    true,
    plain(allowed("  esbuild: set this to true or false\n")),
  ],
  [
    "a name holding * allowed, with a reason",
    true,
    plain(allowed('  "*": true # every package\n')),
  ],
  [
    "the allow-list written as a flow mapping, {esbuild: true}",
    true,
    plain("strictDepBuilds: true\nallowBuilds: {esbuild: true}\n"),
  ],
  [
    "a permissions setting",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: true\npermissions: {}\n"),
  ],
  [
    "an include setting",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: true\ninclude: [more.yaml]\n"),
  ],
  [
    "a configDependencies setting",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: true\nconfigDependencies: {}\n"),
  ],
  [
    "a pnpmfile setting",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: true\npnpmfile: [hooks.cjs]\n"),
  ],
  [
    "the line above the entry is that entry commented out",
    true,
    plain(allowed("  # esbuild: true\n  esbuild: true\n")),
  ],
  ["a tracked .npmrc in any folder", true, { "docs/.npmrc": "" }],
  ["a tracked .pnpmfile.cjs at the root", true, { ".pnpmfile.cjs": "" }],
  [
    "packageManager pnpm@9.15.9",
    true,
    { "package.json": JSON.stringify({ packageManager: "pnpm@9.15.9" }) },
  ],
  [
    "a postinstall script in the root manifest",
    true,
    {
      "package.json": JSON.stringify({
        packageManager: "pnpm@12.19.0",
        scripts: { postinstall: "node install.js" },
      }),
    },
  ],
  [
    "a prepare script in a workspace package's manifest",
    true,
    {
      ...plain("allowBuilds: {}\nstrictDepBuilds: true\npackages: [app]\n"),
      "app/package.json": JSON.stringify({ scripts: { prepare: "node x.js" } }),
    },
  ],
  [
    "a packages entry with a glob, packages/*",
    true,
    plain("allowBuilds: {}\nstrictDepBuilds: true\npackages: ['packages/*']\n"),
  ],
  [
    "devEngines.packageManager pnpm 9.15.9 beside an exact pnpm 12 packageManager",
    true,
    {
      "package.json": JSON.stringify({
        packageManager: "pnpm@12.19.0",
        devEngines: { packageManager: { name: "pnpm", version: "9.15.9" } },
      }),
    },
  ],
  [
    "a tracked pnpm-workspace.yaml in another folder",
    true,
    { "tools/pnpm-workspace.yaml": "allowBuilds: {}\nstrictDepBuilds: true\n" },
  ],
  ["a tracked package.yaml", true, { "tools/package.yaml": "name: x\n" }],
  [
    "a postinstall script in a tracked tools/package.json, no project of a workspace, which an install in tools/ runs",
    true,
    {
      "tools/package.json": JSON.stringify({
        scripts: { postinstall: "node x.js" },
      }),
    },
  ],
  [
    "a workspace package's manifest starting with a byte-order mark, which pnpm reads and the scan cannot",
    true,
    {
      ...plain("allowBuilds: {}\nstrictDepBuilds: true\npackages: [app]\n"),
      "app/package.json": "\uFEFF" + JSON.stringify({ name: "app" }),
    },
  ],
  [
    "a patchedDependencies entry in the root's settings, the dependency pinned and the patch tracked",
    true,
    patched("", CLEAN + patches()),
  ],
];
/** A project in `dir` whose settings are `text`: SUP-10's rows plant one, so they apply in a repository without it. */
const project = (dir: string) => (text: string) => ({
  [`${dir}package.json`]: JSON.stringify({ packageManager: "pnpm@12.19.0" }),
  [`${dir}${SETTINGS}`]: text,
});
const consumer = project("consumer/");
const windows = project("windows/");
/** Clean consumer and Windows projects, which SUP-09's rows plant so they apply in a repository without them. */
export const OWN_PROJECTS = { ...consumer(CLEAN), ...windows(CLEAN) };
export const SUP10: [string, boolean, Record<string, string>][] = [
  [
    "esbuild refused (set to false), and an unlisted package with a script fails the install",
    false,
    consumer(allowed("  esbuild: false\n")),
  ],
  [
    "esbuild allowed with no reason",
    true,
    consumer(allowed("  esbuild: true\n")),
  ],
  [
    "every package allowed",
    true,
    consumer(
      "allowBuilds: {}\nstrictDepBuilds: true\ndangerouslyAllowAllBuilds: true\n",
    ),
  ],
  [
    "an unlisted package with a script only warned about, the install going on",
    true,
    consumer("allowBuilds: {}\nstrictDepBuilds: false\n"),
  ],
  [
    "a postinstall script in consumer/package.json",
    true,
    {
      ...consumer(CLEAN),
      "consumer/package.json": JSON.stringify({
        packageManager: "pnpm@12.19.0",
        scripts: { postinstall: "node install.js" },
      }),
    },
  ],
  [
    "the consumer's packageManager pnpm@9.15.9",
    true,
    {
      ...consumer(CLEAN),
      "consumer/package.json": JSON.stringify({
        packageManager: "pnpm@9.15.9",
      }),
    },
  ],
  [
    "a packages entry with a glob in the consumer's settings",
    true,
    consumer("allowBuilds: {}\nstrictDepBuilds: true\npackages: ['app/*']\n"),
  ],
  [
    "windows/pnpm-workspace.yaml allowing no package, an unlisted package with a script failing the install, and an optional dependency removed by an override",
    false,
    windows(`${CLEAN}overrides:\n  "@guidepup/setup>@guidepup/record": "-"\n`),
  ],
  [
    "every package allowed in windows/pnpm-workspace.yaml",
    true,
    windows(`${CLEAN}dangerouslyAllowAllBuilds: true\n`),
  ],
  [
    "a postinstall script in windows/package.json",
    true,
    {
      ...windows(CLEAN),
      "windows/package.json": JSON.stringify({
        packageManager: "pnpm@12.19.0",
        scripts: { postinstall: "node install.js" },
      }),
    },
  ],
  [
    "a script build in windows/package.json (not an install hook)",
    false,
    {
      ...windows(CLEAN),
      "windows/package.json": JSON.stringify({
        packageManager: "pnpm@12.19.0",
        scripts: { build: "pnpm add left-pad" },
      }),
    },
  ],
  [
    "windows/ patching its pinned @guidepup/guidepup from a tracked windows/patches/ file",
    false,
    patched("windows/", CLEAN + patches()),
  ],
  [
    "the same patch entry in consumer/pnpm-workspace.yaml",
    true,
    patched("consumer/", CLEAN + patches()),
  ],
  [
    "a patch entry for a version windows/package.json does not pin",
    true,
    patched("windows/", CLEAN + patches('"@guidepup/guidepup@0.39.0"')),
  ],
  [
    "a patch entry keyed by the version range windows/package.json pins",
    true,
    patched(
      "windows/",
      CLEAN + patches('"@guidepup/guidepup@^0.40.0"'),
      "^0.40.0",
    ),
  ],
  [
    "a patch entry keyed by the package name alone",
    true,
    patched("windows/", CLEAN + patches('"@guidepup/guidepup"')),
  ],
  [
    "a patch entry whose file is not a tracked windows/patches/ file",
    true,
    patched("windows/", CLEAN + patches(PATCH_KEY, "patches/other.patch")),
  ],
  [
    "a patch entry whose file is windows/package.json",
    true,
    patched("windows/", CLEAN + patches(PATCH_KEY, "package.json")),
  ],
  [
    "a patch entry for a package allowBuilds allows",
    true,
    patched(
      "windows/",
      allowed('  "@guidepup/guidepup": true # a reason for the row\n') +
        patches(),
    ),
  ],
  [
    "a patch entry for a package allowBuilds allows by version",
    true,
    patched(
      "windows/",
      allowed('  "@guidepup/guidepup@0.40.0": true # a reason for the row\n') +
        patches(),
    ),
  ],
];
