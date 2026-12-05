// supply-dependabot: SUP-07 and SUP-09 of spec/release.md, the Dependabot configuration (`.github/dependabot.yml`), for
// check-supply.ts. An entry covers a folder for an ecosystem when its `package-ecosystem` is that ecosystem and its
// `directory`, or one of its `directories`, is the folder (one trailing `/` ignored; a glob does not cover). Every
// entry is judged, under the id of each required folder it covers (SUP-07 when it covers none), against an allow-list
// of keys, so a key Dependabot adds later, or one such as `target-branch` or `allow` that narrows or moves the updates,
// is never an unread pass. SUP-09 applies to `/consumer` and `/windows`, each only when that folder's `package.json` or
// `pnpm-workspace.yaml` is tracked, as SUP-10. Not judged here: what Dependabot itself rejects (a missing
// `schedule`, a cooldown above its limit), the schedule's interval and the groups' patterns.
import { OWN_PROJECTS } from "./supply-config.ts";

export const DEPENDABOT = ".github/dependabot.yml";
/** Dependabot's other spelling: a finding when tracked, so a second configuration is never unread. */
export const DEPENDABOT_YAML = ".github/dependabot.yaml";

type Map_ = Record<string, unknown>;
const isMap = (x: unknown): x is Map_ =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const ENTRY_KEYS = new Set([
  "package-ecosystem",
  "directory",
  "directories",
  "schedule",
  "commit-message",
  "cooldown",
  "groups",
  "ignore",
  "open-pull-requests-limit",
]);
/** The cooldown fields each ecosystem reads (GitHub Actions only `default-days`: Dependabot options reference). */
const DAYS: Record<string, string[]> = {
  npm: [
    "default-days",
    "semver-major-days",
    "semver-minor-days",
    "semver-patch-days",
  ],
  "github-actions": ["default-days"],
};
/** The one reviewed ignore (CON-16): Svelte stays at the peer floor in the consumer. `ignore` also stops security
 * updates (Dependabot options reference), so any other name is a finding. */
const IGNORABLE: Record<string, string[]> = { "npm /consumer": ["svelte"] };
const atLeastOne = (x: unknown): boolean =>
  Number.isInteger(x) && Number(x) >= 1;

/** The folders an entry names, with one trailing `/` dropped (but `/` kept). */
function folders(e: Map_): string[] {
  const all: unknown[] = [
    e.directory,
    ...(Array.isArray(e.directories) ? (e.directories as unknown[]) : []),
  ];
  return all
    .filter((d): d is string => typeof d === "string")
    .map((d) => (d.length > 1 ? d.replace(/\/$/, "") : d));
}

const isFolder = (d: unknown): boolean => typeof d === "string" && d !== "";

/** Why a cooldown does not delay every version update of `ecosystem` by at least a day. */
function cooldownProblems(cooldown: unknown, ecosystem: string): string[] {
  const days = DAYS[ecosystem];
  if (!isMap(cooldown)) return ["no cooldown mapping"];
  const keys = Object.keys(cooldown);
  const found = keys.some((k) => days.includes(k))
    ? []
    : [`the cooldown holds none of ${days.join(", ")}`];
  for (const k of keys)
    if (!days.includes(k))
      found.push(`cooldown "${k}" is not read for ${ecosystem}`);
    else if (!atLeastOne(cooldown[k]))
      found.push(`cooldown ${k} is not a whole number of at least 1`);
  return found;
}

/** Why one entry does not give delayed, grouped version updates, or reads a key the scan does not. */
function entryProblems(e: Map_): string[] {
  const found = Object.keys(e)
    .filter((k) => !ENTRY_KEYS.has(k))
    .map((k) => `"${k}" is not read by the scan`);
  const one =
    "directory" in e
      ? !("directories" in e) && isFolder(e.directory)
      : Array.isArray(e.directories) &&
        e.directories.length > 0 &&
        e.directories.every(isFolder);
  if (!one) found.push("not one directory or a list of directories");
  if (
    "open-pull-requests-limit" in e &&
    !atLeastOne(e["open-pull-requests-limit"])
  )
    found.push("open-pull-requests-limit is not a whole number of at least 1");
  const ecosystem = e["package-ecosystem"];
  if (typeof ecosystem !== "string" || !Object.hasOwn(DAYS, ecosystem))
    return [...found, `package-ecosystem ${String(ecosystem)} is not judged`];
  if ("ignore" in e) {
    const names = IGNORABLE[`${ecosystem} ${folders(e).join(" ")}`] ?? [];
    const ok =
      Array.isArray(e.ignore) &&
      e.ignore.every(
        (i) =>
          isMap(i) &&
          Object.keys(i).join() === "dependency-name" &&
          names.includes(i["dependency-name"] as string),
      );
    if (!ok)
      found.push(
        "an ignore entry is not the reviewed one (svelte for npm /consumer)",
      );
  }
  found.push(...cooldownProblems(e.cooldown, ecosystem));
  const groups = isMap(e.groups) ? Object.values(e.groups) : [];
  if (
    !groups.some(
      (g) =>
        isMap(g) &&
        (g["applies-to"] === undefined ||
          g["applies-to"] === "version-updates"),
    )
  )
    found.push("no group for version updates");
  return found;
}

/**
 * SUP-07 and SUP-09: why the parsed configuration `doc` cannot be checked (text), or its findings as [id, message].
 * `projects` are the folders of SUP-09 whose project is tracked (its manifest or its settings), as `/consumer`.
 */
export function dependabotProblems(
  doc: unknown,
  projects: string[],
): string | [string, string][] {
  if (!isMap(doc) || doc.version !== 2 || !Array.isArray(doc.updates))
    return "not a mapping with version 2 and an updates list";
  const bad = doc.updates.findIndex((e) => !isMap(e));
  if (bad >= 0) return `updates item ${bad + 1} is not a mapping`;
  const entries = doc.updates as Map_[];
  const found: [string, string][] = Object.keys(doc)
    .filter((k) => k !== "version" && k !== "updates")
    .map((k) => ["SUP-07", `"${k}" is not read by the scan`]);
  const wanted: [string, string, string][] = [
    ["SUP-07", "npm", "/"],
    ["SUP-07", "github-actions", "/"],
    ...projects.map((p): [string, string, string] => ["SUP-09", "npm", p]),
  ];
  const covers = (e: Map_, [, ecosystem, folder]: [string, string, string]) =>
    e["package-ecosystem"] === ecosystem && folders(e).includes(folder);
  for (const w of wanted)
    if (!entries.some((e) => covers(e, w)))
      found.push([w[0], `no ${w[1]} entry covers ${w[2]}`]);
  for (const e of entries) {
    const ids = wanted.filter((w) => covers(e, w)).map(([id]) => id);
    const where = `${String(e["package-ecosystem"])} ${folders(e).join(" ")}`;
    for (const id of new Set(ids.length ? ids : ["SUP-07"]))
      found.push(
        ...entryProblems(e).map((m): [string, string] => [
          id,
          `${where}: ${m}`,
        ]),
      );
  }
  return found;
}

// ---- SUP-07's and SUP-09's example rows: [label, found, files planted over a copy of the real files]
const ENTRY = {
  "package-ecosystem": "npm",
  directory: "/",
  schedule: { interval: "weekly" },
  cooldown: { "default-days": 7 },
  groups: {
    minor: {
      "applies-to": "version-updates",
      "update-types": ["minor", "patch"],
    },
  },
};
type Bend = Map_ | null;
/** A configuration covering `/` for npm and GitHub Actions and `/consumer` and `/windows` for npm; each argument
 * bends one entry (null leaves it out, an undefined value drops a key); `extra` entries follow. */
const config = (
  npm: Bend = {},
  actions: Bend = {},
  consumer: Bend = {},
  windows: Bend = {},
  ...extra: Map_[]
) => ({
  [DEPENDABOT]: JSON.stringify({
    version: 2,
    updates: [
      npm && { ...ENTRY, ...npm },
      actions && {
        ...ENTRY,
        "package-ecosystem": "github-actions",
        ...actions,
      },
      consumer && { ...ENTRY, directory: "/consumer", ...consumer },
      windows && { ...ENTRY, directory: "/windows", ...windows },
      ...extra,
    ].filter(Boolean),
  }),
});
const security = { groups: { security: { "applies-to": "security-updates" } } };
export const SUP07: [string, boolean, Record<string, string>][] = [
  [
    "npm for directory / and github-actions, each with a cooldown of at least 1 day and a groups entry for version updates",
    false,
    config(),
  ],
  [
    'the npm entry with directories: ["/"]',
    false,
    config({ directory: undefined, directories: ["/"] }),
  ],
  [
    "a groups entry with no applies-to (it then applies to version updates)",
    false,
    config({ groups: { all: { patterns: ["*"] } } }),
  ],
  ["the npm entry missing", true, config(null)],
  [
    "the npm entry for another directory only",
    true,
    config({ directory: "/site" }),
  ],
  [
    "the github-actions entry without cooldown",
    true,
    config({}, { cooldown: undefined }),
  ],
  [
    "the npm entry without a group for version updates",
    true,
    config({ groups: undefined }),
  ],
  [
    "the github-actions entry without a group for version updates",
    true,
    config({}, { groups: undefined }),
  ],
  ["a group with applies-to: security-updates only", true, config(security)],
  [
    "a cooldown of default-days: 0",
    true,
    config({ cooldown: { "default-days": 0 } }),
  ],
  [
    "an npm cooldown of semver-patch-days: 3 and no other field",
    false,
    config({ cooldown: { "semver-patch-days": 3 } }),
  ],
  [
    "an npm cooldown of default-days: 0 and semver-patch-days: 3",
    true,
    config({ cooldown: { "default-days": 0, "semver-patch-days": 3 } }),
  ],
  [
    "the github-actions cooldown with semver-major-days: 30",
    true,
    config({}, { cooldown: { "default-days": 7, "semver-major-days": 30 } }),
  ],
  [
    "the npm entry with open-pull-requests-limit: 0",
    true,
    config({ "open-pull-requests-limit": 0 }),
  ],
  [
    "the npm entry with target-branch: next",
    true,
    config({ "target-branch": "next" }),
  ],
  [
    'the npm entry with an ignore entry dependency-name: "*"',
    true,
    config({ ignore: [{ "dependency-name": "*" }] }),
  ],
  [
    'the npm entry with directories: ["/*"] only',
    true,
    config({ directory: undefined, directories: ["/*"] }),
  ],
  [
    "the npm entry with an ignore entry dependency-name: vite",
    true,
    config({ ignore: [{ "dependency-name": "vite" }] }),
  ],
  [
    'an npm cooldown of default-days: 7 and exclude: ["*"]',
    true,
    config({ cooldown: { "default-days": 7, exclude: ["*"] } }),
  ],
  [
    "a further npm entry for /site without cooldown",
    true,
    config(
      {},
      {},
      {},
      {},
      { ...ENTRY, directory: "/site", cooldown: undefined },
    ),
  ],
];
/** SUP-09's rows plant clean consumer and Windows projects, so they apply in a repository without them. */
export const SUP09: [string, boolean, Record<string, string>][] = (
  [
    [
      "an npm entry for directory /consumer with a cooldown of at least 1 day and a groups entry for version updates",
      false,
      config(),
    ],
    [
      'the npm entry with directories: ["/", "/consumer"], cooldown and group as above',
      false,
      config(
        { directory: undefined, directories: ["/", "/consumer"] },
        {},
        null,
      ),
    ],
    ["no npm entry covering /consumer", true, config({}, {}, null)],
    [
      "the /consumer entry without cooldown",
      true,
      config({}, {}, { cooldown: undefined }),
    ],
    [
      "the /consumer entry without a group for version updates",
      true,
      config({}, {}, { groups: undefined }),
    ],
    [
      "the /consumer entry with an ignore entry dependency-name: svelte",
      false,
      config({}, {}, { ignore: [{ "dependency-name": "svelte" }] }),
    ],
    [
      "an npm entry for directory /windows, cooldown and group as above",
      false,
      config(),
    ],
    ["no npm entry covering /windows", true, config({}, {}, {}, null)],
    [
      "the /windows entry with an ignore entry dependency-name: svelte",
      true,
      config({}, {}, {}, { ignore: [{ "dependency-name": "svelte" }] }),
    ],
  ] as [string, boolean, Record<string, string>][]
).map(([label, found, planted]) => [
  label,
  found,
  { ...OWN_PROJECTS, ...planted },
]);
