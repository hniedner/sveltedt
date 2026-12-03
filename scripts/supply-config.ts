// supply-config: SUP-06 of spec/release.md, the package manager's settings (`pnpm-workspace.yaml`), for check-supply.ts.
// pnpm (12.19, the packageManager of this repository) runs a dependency's install script only when `allowBuilds`
// allows it or `dangerouslyAllowAllBuilds` is on; `strictDepBuilds` makes an unlisted script fail the install. The
// settings may hold only the keys this file reads or knows to be harmless; any other key is a finding, so a setting
// pnpm adds later (or one such as `permissions`, `include`, `configDependencies` or `pnpmfile`, which bring
// permissions, settings or hooks from elsewhere) is never an unread pass. A tracked `.npmrc` or pnpmfile at the root
// is a finding for the same reason. Stated limits: the user's and the runner's global pnpm settings are not read, nor
// settings by environment (SUP-05 reads those in the workflows).
import { isMap, isScalar } from "yaml";
import type { Pair, YAMLMap } from "yaml";

export const SETTINGS = "pnpm-workspace.yaml";
const ROOT_FILES = [".npmrc", ".pnpmfile.cjs", ".pnpmfile.mjs"];
export const isSettingsFile = (f: string): boolean =>
  f === SETTINGS || ROOT_FILES.includes(f);

const KEYS = new Set([
  "packages",
  "pmOnFail",
  "allowBuilds",
  "strictDepBuilds",
  "dangerouslyAllowAllBuilds",
  "minimumReleaseAge",
  "minimumReleaseAgeExclude",
  "overrides",
]);
const REASON = /^[ \t]*#[ \t]*\S/;

/** The text of the line that holds `offset`, from `offset` to its end. */
const restOfLine = (text: string, offset: number): string =>
  text.slice(offset, (text.indexOf("\n", offset) + 1 || text.length + 1) - 1);

/** The line directly above the one holding `offset`, or "" on the first line. */
function lineAbove(text: string, offset: number): string {
  const start = text.lastIndexOf("\n", offset - 1);
  if (start < 0) return "";
  return text.slice(text.lastIndexOf("\n", start - 1) + 1, start);
}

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

/** SUP-06: the findings of the tracked files other than the settings: a root `.npmrc` or pnpmfile. */
export const rootFileProblems = (
  files: Map<string, string>,
): [string, string][] =>
  ROOT_FILES.filter((f) => files.has(f)).map((f) => [
    f,
    "settings or hooks outside the settings file, which the scan does not read",
  ]);

// ---- SUP-06's example rows: [label, found, files planted over a copy of the real files]
const allowed = (entries: string, extra = ""): string =>
  `strictDepBuilds: true\n${extra}allowBuilds:\n${entries}`;
const plain = (text: string): Record<string, string> => ({ [SETTINGS]: text });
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
  ["a tracked .npmrc at the root", true, { ".npmrc": "" }],
  ["a tracked .pnpmfile.cjs at the root", true, { ".pnpmfile.cjs": "" }],
];
