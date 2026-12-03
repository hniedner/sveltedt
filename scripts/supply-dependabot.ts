// supply-dependabot: SUP-07 and SUP-09 of spec/release.md, the Dependabot configuration (`.github/dependabot.yml`), for
// check-supply.ts. An entry covers a folder for an ecosystem when its `package-ecosystem` is that ecosystem and its
// `directory`, or one of its `directories`, is the folder (one trailing `/` ignored; a glob does not cover). Every
// covering entry is judged against an allow-list of keys, so a key Dependabot adds later, or one such as
// `target-branch` or `allow` that narrows or moves the updates, is never an unread pass. SUP-09 (`/consumer`) applies
// only when `consumer/package.json` or `consumer/pnpm-workspace.yaml` is tracked, as SUP-10. What Dependabot itself rejects (a missing `schedule`) and the groups'
// patterns are not judged here.
import { CONSUMER_PROJECT } from "./supply-config.ts";

export const DEPENDABOT = ".github/dependabot.yml";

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

/** Why one covering entry does not give delayed, grouped version updates, or reads a key the scan does not. */
function entryProblems(e: Map_, ecosystem: string): string[] {
  const found = Object.keys(e)
    .filter((k) => !ENTRY_KEYS.has(k))
    .map((k) => `"${k}" is not read by the scan`);
  if (
    "open-pull-requests-limit" in e &&
    !atLeastOne(e["open-pull-requests-limit"])
  )
    found.push("open-pull-requests-limit is not a whole number of at least 1");
  if ("ignore" in e) {
    const ok =
      Array.isArray(e.ignore) &&
      e.ignore.every(
        (i) =>
          isMap(i) &&
          Object.keys(i).join() === "dependency-name" &&
          typeof i["dependency-name"] === "string" &&
          /^[^*]+$/.test(i["dependency-name"]),
      );
    if (!ok)
      found.push(
        "an ignore entry is not one literal dependency-name without *",
      );
  }
  const days = DAYS[ecosystem];
  const cooldown = e.cooldown;
  if (!isMap(cooldown)) found.push("no cooldown mapping");
  else {
    const keys = Object.keys(cooldown);
    if (!keys.some((k) => days.includes(k)))
      found.push(`the cooldown holds none of ${days.join(", ")}`);
    for (const k of keys)
      if (!days.includes(k))
        found.push(`cooldown "${k}" is not read for ${ecosystem}`);
      else if (!atLeastOne(cooldown[k]))
        found.push(`cooldown ${k} is not a whole number of at least 1`);
  }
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
 * `consumer` says whether the consumer project is tracked (its manifest or its settings).
 */
export function dependabotProblems(
  doc: unknown,
  consumer: boolean,
): string | [string, string][] {
  if (!isMap(doc) || doc.version !== 2 || !Array.isArray(doc.updates))
    return "not a mapping with version 2 and an updates list";
  const entries = doc.updates.filter(isMap);
  const found: [string, string][] = Object.keys(doc)
    .filter((k) => k !== "version" && k !== "updates")
    .map((k) => ["SUP-07", `"${k}" is not read by the scan`]);
  const wanted: [string, string, string][] = [
    ["SUP-07", "npm", "/"],
    ["SUP-07", "github-actions", "/"],
    ...(consumer
      ? [["SUP-09", "npm", "/consumer"] as [string, string, string]]
      : []),
  ];
  for (const [id, ecosystem, folder] of wanted) {
    const covering = entries.filter(
      (e) =>
        e["package-ecosystem"] === ecosystem && folders(e).includes(folder),
    );
    if (!covering.length)
      found.push([id, `no ${ecosystem} entry covers ${folder}`]);
    for (const e of covering)
      found.push(
        ...entryProblems(e, ecosystem).map((m): [string, string] => [
          id,
          `${ecosystem} ${folder}: ${m}`,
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
/** A configuration covering `/` for npm and GitHub Actions and `/consumer` for npm; each argument bends one entry
 * (null leaves it out, an undefined value drops a key). */
const config = (npm: Bend = {}, actions: Bend = {}, consumer: Bend = {}) => ({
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
];
/** SUP-09's rows plant a clean consumer project, so they apply in a repository without one. */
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
  ] as [string, boolean, Record<string, string>][]
).map(([label, found, planted]) => [
  label,
  found,
  { ...CONSUMER_PROJECT, ...planted },
]);
