// check-release: the static checks of REL-01, REL-03 to REL-07 and REL-09's pull-request check of spec/release.md over
// the release path: ci.yml's `release` caller and the `static` job's summary check, tag.yml and release.yml, every
// other workflow and action, the package manifest's scripts and `.node-version` (all but the other workflows and
// actions needed), read with check-supply's YAML reader. Most of the
// release logic is shell in `run:` blocks, so a rule about it names the line that carries it, read without comments
// (from a `#` that starts a word), and the step that carries it must always run (no `if`, `continue-on-error` or
// `shell`): rewording such a line is a finding until this file names the new line, which is the point (the guard was
// reviewed as written). Every rule needs a canary row that makes it fire, and every row its stated result, planted in a
// copy of the real files; otherwise the scan could not check.
// Stated limits: the shell around the named lines is not modelled (a line that makes them dead code, such as an early
// `exit 0` or a guard turned into a string, passes; the publish step alone is compared whole); a registry change by a command other than a package manager's (`curl` to the registry, a third-party
// publish action), a write to GitHub's API by other means than `gh api` (`curl`, an action), the manifests of other
// packages and npm credentials under other names than those of REL-06 are not read; what the `gh` and `git` commands
// do beyond the lines named is not modelled.
//   node scripts/check-release.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { commands, isMap, parse, scanRepo } from "./check-supply.ts";
import type { Files, Finding, Map_ } from "./check-supply.ts";
import { scriptMain } from "./gate-step.ts";
import type { Result, Row } from "./gate-step.ts";

const WF = ".github/workflows/";
const CI = `${WF}ci.yml`;
const TAG = `${WF}tag.yml`;
const RELEASE = `${WF}release.yml`;
const NODE = ".node-version";
const MANIFEST = "package.json";
const isRead = (f: string): boolean =>
  /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) ||
  /^\.github\/actions\/(?:[^/]+\/)*action\.ya?ml$/.test(f) ||
  f === NODE ||
  f === MANIFEST;

// ---- reading the parsed files without trusting their shape
const m = (x: unknown): Map_ => (isMap(x) ? x : {});
const flat = (x: unknown): string =>
  typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "";
const list = (x: unknown): unknown[] =>
  Array.isArray(x) ? x : x === undefined ? [] : [x];
const steps = (job: Map_): Map_[] =>
  Array.isArray(job.steps) ? job.steps.filter(isMap) : [];
const keys = (x: unknown): string => Object.keys(m(x)).sort().join(" ");
/** Shell text without its comments: a `#` that starts a word ends the line (a needle in a comment is not there). */
const code = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((l) => {
      // a quote or backslash before the `#` may make it part of a string: the line is kept whole (fail closed)
      const at = l.search(/(?:^|\s)#/);
      return at < 0 || /["'`\\]/.test(l.slice(0, at)) ? l : l.slice(0, at);
    })
    .join("\n");
/** The code of a step's `run:`, its whitespace collapsed. */
const run = (s: Map_ | undefined): string =>
  typeof s?.run === "string" ? flat(code(s.run)) : "";
/** A step or job that always runs and fails its job when it fails: no `if`, `continue-on-error` or `shell`. */
const plain = (x: Map_ | undefined): boolean =>
  !!x && !["if", "continue-on-error", "shell"].some((k) => k in x);
/** True when every needle is in `text`, each after the one before. */
function inOrder(text: string, ...needles: string[]): boolean {
  let at = 0;
  for (const n of needles) {
    const i = text.indexOf(n, at);
    if (i < 0) return false;
    at = i + n.length;
  }
  return true;
}
/** A step's `uses:`, in lower case as GitHub matches it. */
const usesOf = (s: Map_): string =>
  typeof s.uses === "string" ? s.uses.toLowerCase() : "";

/** One `run:` block or manifest script: where it is (`<file base> <job>`), and its lines (`\` continuations joined). */
interface Run {
  file: string;
  where: string;
  lines: string[];
}
interface View {
  ci: Map_;
  tag: Map_;
  release: Map_;
  node: string;
  runs: Run[];
  /** Each workflow's jobs: its file, `<file base> <job id>` and the job. */
  jobs: [string, string, Map_][];
  texts: [string, string][];
}
const lines = (text: string): string[] =>
  code(text)
    .replace(/\\\r?\n/g, " ")
    .split(/\r?\n/);

// The tag job's steps: the guards (`decide`), the version, the tagging (the step that starts the release run)
const tagJob = (v: View): Map_ => m(m(v.tag.jobs).tag);
const decide = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find((s) => s.id === "decide");
const tagging = (v: View): Map_ | undefined =>
  steps(tagJob(v)).find((s) => run(s).includes("gh workflow run"));
const relJob = (v: View, id: string): Map_ => m(m(v.release.jobs)[id]);
const pack = (v: View): Map_ | undefined =>
  steps(relJob(v, "build")).find((s) => s.id === "pack");
const publishRun = (v: View): string =>
  steps(relJob(v, "publish"))
    .map((s) => run(s))
    .join(" ");
const finishRun = (v: View): string =>
  steps(relJob(v, "finish"))
    .map((s) => run(s))
    .join(" ");

/** A command of a run: its file, `<where>: <command>`. */
type Hit = [file: string, at: string];
/** The commands of every run that match `re`; a line is cut at `&&`, `||`, `;` and `|` unless `whole`. */
const matching = (v: View, re: RegExp, whole = false): Hit[] =>
  v.runs.flatMap((r) =>
    r.lines
      .flatMap((l) => (whole ? [l] : l.split(/&&|\|\||[;|]/)))
      .filter((l) => re.test(l))
      .map((l): Hit => [r.file, `${r.where}: ${flat(l)}`]),
  );
/**
 * The files of the hits that are not `wanted`. With `need` (exactly one is wanted): also of every wanted hit after the
 * first, and `need` when none is wanted.
 */
function only(
  hits: Hit[],
  wanted: (at: string) => boolean,
  need?: string,
): string[] {
  const bad = hits.filter(([, at]) => !wanted(at)).map(([f]) => f);
  const good = hits.filter(([, at]) => wanted(at)).map(([f]) => f);
  if (!need) return bad;
  return [...bad, ...good.slice(1), ...(good.length ? [] : [need])];
}

// REL-05: the subcommands of a package manager that change the registry (yarn's under `yarn npm`)
const REGISTRY = new Set(
  "publish unpublish dist-tag dist-tags deprecate undeprecate owner author access team org star unstar token adduser add-user login logout hook trust".split(
    " ",
  ),
);
/** Every package-manager command with a word of REGISTRY anywhere in it (an option's value cannot hide it). */
const registryCommands = (v: View): Hit[] =>
  v.runs.flatMap((r) =>
    commands(r.lines.join("\n"))
      .filter((w) => w.slice(1).some((x) => REGISTRY.has(x)))
      .map((w): Hit => [r.file, `${r.where}: ${w.join(" ")}`]),
  );

/** A `gh api` line that may write: any method option, field or input (a field makes it a POST), short flags joined. */
const API_WRITE =
  /\bgh\b.*\bapi\b.*(?:\s-[a-zA-Z]*[fFX]|\s--(?:method|field|raw-field|input)\b)/;
/** A `gh` command with subcommand `sub` (global options may come first). */
const gh = (sub: string): RegExp =>
  new RegExp(`\\bgh\\b[^|;&]*\\b${sub.replace(/ /g, "\\s+")}\\b`);
const TAG_CREATE =
  'gh api -X POST "repos/$GH_REPO/git/refs" -f ref="refs/tags/$tag" -f sha="$SHA"';
const DRAFT = 'gh release create "$tag" --draft --verify-tag';
const DISPATCH = 'gh workflow run release.yml --ref "$tag"';
/** The publish step's whole run, comments aside: nothing else runs where the OIDC token can be had. */
const PUBLISH_RUN = [
  "set -euo pipefail",
  "npm_version=$(npm ls --global --json --depth 0 | jq -r .dependencies.npm.version)",
  `if ! [[ "$npm_version" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+$ ]] || ! printf '%s\\n' 11.5.1 "$npm_version" | sort -V -C; then`,
  'echo "Trusted publishing needs version 11.5.1 or later, not $npm_version."',
  "exit 1",
  "fi",
  "flags=()",
  'if [[ "$VERSION" == *-* ]]; then',
  'id="${VERSION#*-}"',
  'flags+=(--tag "${id%%.*}")',
  "fi",
  'npm publish "./tarball/$TARBALL" "${flags[@]}"',
].join(" ");
const SUMMARY_CHECK = 'node scripts/release-version.ts --since "$GATE_BASE"';
const GATE_BASE =
  "${{ github.event.pull_request.base.sha || github.event.before }}";
const PRERELEASE_TAG =
  'if [[ "$VERSION" == *-* ]]; then id="${VERSION#*-}" flags+=(--tag "${id%%.*}") fi';

/** A version `a.b.c` at least `floor`. */
function atLeast(version: string, floor: string): boolean {
  const a = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!a) return false;
  const b = floor.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (Number(a[i + 1]) !== b[i]) return Number(a[i + 1]) > b[i];
  return true;
}

// The guards of the tag job's `decide` step (REL-01), each the lines that carry it
const GUARDS: [string, string[]][] = [
  [
    "a run by hand that releases nothing fails, an automatic one stops green",
    [
      'if [ "$EVENT" = workflow_dispatch ]; then exit 1; fi',
      'echo "go=false" >> "$GITHUB_OUTPUT"',
    ],
  ],
  [
    "a run by hand only on main",
    [
      'if [ "$EVENT" = workflow_dispatch ]; then [ "$REF" = refs/heads/main ] || stop',
    ],
  ],
  [
    "a run by hand only with the kind rehearsal or release",
    ['case "$KIND" in rehearsal | release) ;; *) stop'],
  ],
  [
    "a run by hand only after gate passed on the commit",
    ["check-runs?check_name=gate", '[ "$passed" -gt 0 ] || stop'],
  ],
  [
    "nothing when main has moved past the commit",
    [
      "head=$(git ls-remote origin refs/heads/main | cut -f1)",
      '[ "$head" = "$SHA" ] || stop',
    ],
  ],
  [
    "nothing while a release run is open",
    ["gh run list --workflow release.yml", '[ "$active" = 0 ] || stop'],
  ],
  [
    "nothing while the draft release of an earlier commit exists",
    [
      "select(.isDraft)",
      '"refs/tags/$t^{commit}" || true)" = "$SHA" ] || stop',
    ],
  ],
  [
    "an automatic run releases nothing before a stable release is published",
    ['[ -n "$published" ] || [ "$EVENT" = workflow_dispatch ] || stop'],
  ],
];

type Rule = [
  id: string,
  file: string,
  what: string,
  ok: (v: View) => boolean | string[],
];
const RULES: Rule[] = [
  // ---- REL-01: when the tag job runs, and its guards
  [
    "REL-01",
    TAG,
    "tag.yml runs only when called or started by hand",
    (v) =>
      keys(v.tag.on) === "workflow_call workflow_dispatch" &&
      m(v.tag.on).workflow_call == null,
  ],
  [
    "REL-01",
    TAG,
    "a run by hand asks for the kind: a required choice of rehearsal and release, first entry neither, no default",
    (v) => {
      const d = m(m(v.tag.on).workflow_dispatch);
      const kind = m(m(d.inputs).kind);
      const options = list(kind.options);
      return (
        keys(d) === "inputs" &&
        keys(d.inputs) === "kind" &&
        kind.required === true &&
        kind.type === "choice" &&
        !("default" in kind) &&
        options.includes("rehearsal") &&
        options.includes("release") &&
        !["rehearsal", "release"].includes(options[0] as string)
      );
    },
  ],
  [
    "REL-01",
    TAG,
    "tag.yml has one job, tag",
    (v) => keys(v.tag.jobs) === "tag",
  ],
  [
    "REL-01",
    CI,
    "only ci.yml's release job calls tag.yml, and no run starts it",
    (v) => [
      ...only(
        v.jobs
          .filter(([, , j]) =>
            /\.github\/workflows\/tag\.ya?ml(?:@|$)/i.test(String(j.uses)),
          )
          .map(([f, w]): Hit => [f, w]),
        (w) => w === "ci.yml release",
        CI,
      ),
      ...matching(v, /\btag\.ya?ml\b/).map(([f]) => f),
    ],
  ],
  [
    "REL-01",
    CI,
    "ci.yml's release job runs after gate on a push to main only",
    (v) => {
      const j = m(m(v.ci.jobs).release);
      return (
        list(j.needs).includes("gate") &&
        j.uses === "./.github/workflows/tag.yml" &&
        flat(j.if) ===
          "github.event_name == 'push' && github.ref == 'refs/heads/main'"
      );
    },
  ],
  [
    "REL-01",
    TAG,
    "the guards always run and read the run's own event, ref, commit and kind",
    (v) => {
      const env = m(decide(v)?.env);
      return (
        plain(decide(v)) &&
        !("continue-on-error" in tagJob(v)) &&
        env.EVENT === "${{ github.event_name }}" &&
        env.REF === "${{ github.ref }}" &&
        env.SHA === "${{ github.sha }}" &&
        env.KIND === "${{ inputs.kind }}"
      );
    },
  ],
  ...GUARDS.map(([what, needles]): Rule => [
    "REL-01",
    TAG,
    `the decide step's guard: ${what}`,
    (v) => inOrder(run(decide(v)), ...needles),
  ]),
  [
    "REL-01",
    TAG,
    "the version and the tag steps run only when the guards let them, in that order",
    (v) => {
      const s = steps(tagJob(v));
      const version = s.find((x) => x.id === "version");
      const t = tagging(v);
      return (
        !!version &&
        !!t &&
        s.indexOf(decide(v)!) < s.indexOf(version) &&
        s.indexOf(version) < s.indexOf(t) &&
        flat(version.if) === "steps.decide.outputs.go == 'true'" &&
        flat(t.if) === "steps.version.outputs.version != ''"
      );
    },
  ],
  // ---- REL-03: no commit pushed; the tag, then the draft, then the release run
  [
    "REL-03",
    WF,
    "no workflow pushes with git",
    (v) => matching(v, /\bgit\b.*\spush\b/).map(([f]) => f),
  ],
  [
    "REL-03",
    WF,
    "the one write to GitHub's API by gh api creates the tag at the validated commit, in the tag job",
    (v) =>
      only(
        matching(v, API_WRITE, true),
        (at) => at === `tag.yml tag: ${TAG_CREATE} --jq .ref`,
        TAG,
      ),
  ],
  [
    "REL-03",
    TAG,
    "the tag job creates the tag v<version>, then the draft release, then starts the release run on the tag",
    (v) =>
      m(tagging(v)?.env).SHA === "${{ github.sha }}" &&
      m(tagging(v)?.env).GH_REPO === "${{ github.repository }}" &&
      m(tagging(v)?.env).VERSION === "${{ steps.version.outputs.version }}" &&
      !("continue-on-error" in (tagging(v) ?? {})) &&
      inOrder(run(tagging(v)), 'tag="v$VERSION"', TAG_CREATE, DRAFT, DISPATCH),
  ],
  [
    "REL-03",
    TAG,
    "the tag job starts no release run for a tag whose release is published",
    (v) =>
      /if \[ "\$draft" = false \]; then (?:(?!\bfi\b).)*exit 0 fi/.test(
        run(tagging(v)),
      ) && inOrder(run(tagging(v)), 'if [ "$draft" = false ]; then', DISPATCH),
  ],
  [
    "REL-03",
    WF,
    "only the tag job starts a workflow run, the release run on its tag",
    (v) =>
      only(
        matching(v, gh("workflow run")),
        (at) => at === `tag.yml tag: ${DISPATCH}`,
        TAG,
      ),
  ],
  // ---- REL-04: the release run publishes only the tarball its build job packed from a tag on main
  [
    "REL-04",
    RELEASE,
    "release.yml runs only when started by hand",
    (v) =>
      flat(v.release.on) === "workflow_dispatch" ||
      list(v.release.on).join() === "workflow_dispatch" ||
      (keys(v.release.on) === "workflow_dispatch" &&
        m(v.release.on).workflow_dispatch == null),
  ],
  [
    "REL-04",
    RELEASE,
    "the build job first checks that the run is on a tag v<version>",
    (v) => {
      const first = steps(relJob(v, "build"))[0] ?? {};
      return (
        m(first.env).REF === "${{ github.ref }}" &&
        inOrder(
          run(first),
          '[[ "$REF" =~ ^refs/tags/v[0-9]+\\.[0-9]+\\.[0-9]+(-[a-z]+\\.[0-9]+)?$ ]] ||',
          "exit 1",
        )
      );
    },
  ],
  [
    "REL-04",
    RELEASE,
    "the build job checks out the full history and checks that the tag's commit is on main before it packs",
    (v) => {
      const s = steps(relJob(v, "build"));
      const checkout = s.findIndex((x) =>
        usesOf(x).startsWith("actions/checkout@"),
      );
      const onMain = s.findIndex(
        (x) =>
          run(x) === 'git merge-base --is-ancestor "$GITHUB_SHA" origin/main',
      );
      return (
        plain(relJob(v, "build")) &&
        s
          .slice(0, s.indexOf(pack(v)!) + 1)
          .every((x) => !("continue-on-error" in x || "shell" in x)) &&
        [s[0], s[onMain], pack(v)].every(plain) &&
        checkout > 0 &&
        m(s[checkout].with)["fetch-depth"] === 0 &&
        onMain > checkout &&
        s.indexOf(pack(v)!) > onMain
      );
    },
  ],
  [
    "REL-04",
    RELEASE,
    "the build job packs and checks the package with the tag's version and keeps that tarball",
    (v) =>
      m(pack(v)?.env).TAG === "${{ github.ref_name }}" &&
      inOrder(
        run(pack(v)),
        'version="${TAG#v}"',
        "jq --arg v \"$version\" '.version = $v' package.json",
        'PACKAGE_KEEP_DIR="$RUNNER_TEMP/pack" node scripts/check-package.ts',
        "jq -e --arg v \"$version\" '.version == $v'",
      ),
  ],
  [
    "REL-04",
    RELEASE,
    "the publish job publishes the tarball the build job uploaded",
    (v) => {
      const build = relJob(v, "build");
      const up = steps(build).find((s) =>
        usesOf(s).startsWith("actions/upload-artifact@"),
      );
      const down = steps(relJob(v, "publish")).find((s) =>
        usesOf(s).startsWith("actions/download-artifact@"),
      );
      return (
        list(relJob(v, "publish").needs).includes("build") &&
        !!up &&
        !!down &&
        m(up.with).name === m(down.with).name &&
        m(down.with).path === "tarball" &&
        flat(m(up.with).path) ===
          "${{ runner.temp }}/pack/${{ steps.pack.outputs.tarball }}" &&
        m(build.outputs).tarball === "${{ steps.pack.outputs.tarball }}" &&
        steps(relJob(v, "publish")).some(
          (s) => m(s.env).TARBALL === "${{ needs.build.outputs.tarball }}",
        )
      );
    },
  ],
  // ---- REL-05: the one registry change and where it runs
  [
    "REL-05",
    WF,
    "the one command that changes the registry is npm publish ./<tarball>, in the publish job",
    (v) =>
      only(
        registryCommands(v),
        (at) =>
          at ===
          "release.yml publish: npm publish ./tarball/$TARBALL ${flags[@]}",
        RELEASE,
      ),
  ],
  [
    "REL-05",
    RELEASE,
    "a prerelease publishes with --tag <identifier>",
    (v) =>
      m(
        steps(relJob(v, "publish")).find((s) => run(s).includes("npm publish"))
          ?.env,
      ).VERSION === "${{ needs.build.outputs.version }}" &&
      inOrder(
        publishRun(v),
        PRERELEASE_TAG,
        'npm publish "./tarball/$TARBALL" "${flags[@]}"',
      ),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs in the environment npm",
    (v) => {
      const env = relJob(v, "publish").environment;
      return env === "npm" || m(env).name === "npm";
    },
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs on a GitHub-hosted runner",
    (v) =>
      /^(?:ubuntu-(?:latest|\d\d\.\d\d)(?:-arm)?|windows-(?:latest|\d{4})|macos-(?:latest|\d+))$/.test(
        String(relJob(v, "publish")["runs-on"]),
      ),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish job runs no repository code: the actions download-artifact and setup-node, then the publish step as written, no container",
    (v) =>
      !("container" in relJob(v, "publish")) &&
      steps(relJob(v, "publish")).every((s) =>
        "uses" in s
          ? /^actions\/(?:download-artifact|setup-node)@[0-9a-f]{40}$/.test(
              usesOf(s),
            )
          : run(s) === PUBLISH_RUN,
      ),
  ],
  [
    "REL-05",
    RELEASE,
    "the publish step always runs and stops before publishing with an npm older than 11.5.1",
    (v) =>
      steps(relJob(v, "publish")).every(plain) &&
      !("if" in relJob(v, "publish")) &&
      inOrder(
        publishRun(v),
        "printf '%s\\n' 11.5.1 \"$npm_version\" | sort -V -C; then",
        "exit 1",
        "npm publish",
      ),
  ],
  [
    "REL-05",
    NODE,
    "the publish job runs Node from .node-version, 22.14.0 or later",
    (v) =>
      atLeast(v.node, "22.14.0") &&
      m(relJob(v, "build").outputs).node === "${{ steps.pack.outputs.node }}" &&
      run(pack(v)).includes('echo "node=$(cat .node-version)"') &&
      steps(relJob(v, "publish")).some(
        (s) =>
          usesOf(s).startsWith("actions/setup-node@") &&
          m(s.with)["node-version"] === "${{ needs.build.outputs.node }}",
      ),
  ],
  // ---- REL-06: no npm token
  [
    "REL-06",
    WF,
    "no workflow or action names an npm token or a registry-url",
    (v) =>
      v.texts
        .filter(([, t]) =>
          /NPM_TOKEN|NODE_AUTH_TOKEN|_authToken|registry-url/i.test(t),
        )
        .map(([f]) => f),
  ],
  [
    "REL-06",
    WF,
    "the publish path (tag.yml, release.yml, ci.yml's release job) reads no secret",
    (v) => [
      ...v.texts
        .filter(
          ([f, t]) => (f === TAG || f === RELEASE) && /\bsecrets\b/.test(t),
        )
        .map(([f]) => f),
      ...("secrets" in m(m(v.ci.jobs).release) ? [CI] : []),
    ],
  ],
  // ---- REL-07: a draft until npm publish succeeded
  [
    "REL-07",
    RELEASE,
    "the finish job runs only after the publish job succeeded",
    (v) => {
      const finish = relJob(v, "finish");
      return (
        list(finish.needs).includes("publish") &&
        !("if" in finish) &&
        !("continue-on-error" in relJob(v, "publish")) &&
        !steps(relJob(v, "publish")).some((s) => "continue-on-error" in s)
      );
    },
  ],
  [
    "REL-07",
    WF,
    "every GitHub release is created as a draft",
    (v) =>
      only(
        matching(v, gh("release create")),
        (at) => /\s--draft(?:\s|$)/.test(at) && !at.includes("--draft="),
      ),
  ],
  [
    "REL-07",
    WF,
    "only the finish job edits or publishes a GitHub release",
    (v) =>
      only(
        matching(
          v,
          new RegExp(`${gh("release edit").source}|--draft[=\\s]+(?!-)`),
        ),
        (at) => at.startsWith("release.yml finish: "),
      ),
  ],
  [
    "REL-07",
    RELEASE,
    "the finish job attaches the tarball, then publishes the release: latest for a stable version, prerelease otherwise",
    (v) =>
      inOrder(
        finishRun(v),
        'gh release upload "$TAG" "tarball/$TARBALL"',
        'if [[ "$VERSION" == *-* ]]; then gh release edit "$TAG" --draft=false --prerelease else gh release edit "$TAG" --draft=false --latest fi',
      ),
  ],
  // ---- REL-09: every pull request and push to main checks the release summary over its own commits
  [
    "REL-09",
    CI,
    "the static job checks the release summary over the change's own commits",
    (v) =>
      steps(m(m(v.ci.jobs).static)).some(
        (s) =>
          plain(s) &&
          run(s) === SUMMARY_CHECK &&
          keys(s.env) === "GATE_BASE" &&
          m(s.env).GATE_BASE === GATE_BASE,
      ),
  ],
];

/** The findings of `files`, and each needed file that could not be read, as `<file>: <why>`. */
export function analyse(files: Files): {
  read: number;
  findings: Finding[];
  unreadable: string[];
} {
  const unreadable: string[] = [];
  const docs = new Map<string, Map_>();
  for (const [file, text] of files) {
    if (file === NODE || file === MANIFEST) continue;
    const p = parse(text);
    if ("why" in p || !isMap(p.doc))
      unreadable.push(`${file}: ${"why" in p ? p.why : "not a mapping"}`);
    else docs.set(file, p.doc);
  }
  for (const f of [CI, TAG, RELEASE, NODE, MANIFEST])
    if (!files.has(f)) unreadable.push(`${f}: not tracked`);
  let scripts: Map_ = {};
  try {
    scripts = m(m(JSON.parse(files.get(MANIFEST) ?? "{}")).scripts);
  } catch {
    unreadable.push(`${MANIFEST}: not JSON`);
  }
  if (unreadable.length) return { read: 0, findings: [], unreadable };
  const jobs: [string, string, Map_][] = [];
  const runs: Run[] = Object.entries(scripts)
    .filter(([, s]) => typeof s === "string")
    .map(([k, s]) => ({
      file: MANIFEST,
      where: `package.json ${k}`,
      lines: lines(s as string),
    }));
  for (const [file, doc] of docs) {
    const base = file.slice(file.lastIndexOf("/") + 1);
    const at: [string, Map_][] = file.startsWith(WF)
      ? Object.entries(m(doc.jobs)).map(([id, j]) => [`${base} ${id}`, m(j)])
      : [[file, m(doc.runs)]];
    if (file.startsWith(WF))
      jobs.push(...at.map(([w, j]): [string, string, Map_] => [file, w, j]));
    for (const [where, j] of at)
      for (const s of steps(j))
        if (typeof s.run === "string")
          runs.push({ file, where, lines: lines(s.run) });
  }
  const view: View = {
    ci: docs.get(CI)!,
    tag: docs.get(TAG)!,
    release: docs.get(RELEASE)!,
    node: files.get(NODE)!,
    runs,
    jobs,
    texts: [...files].filter(([f]) => f.startsWith(".github/")),
  };
  // a rule gives true or false (about its file), or the files at fault
  const findings = RULES.flatMap(([id, file, message, ok]) => {
    const r = ok(view);
    const at = r === true ? [] : r === false ? [file] : [...new Set(r)];
    return at.map((f) => ({ id, file: f, message }));
  });
  return { read: files.size, findings, unreadable };
}

// ---- the canary rows: each bends one thing of the real files (parsed, bent, written back as JSON, which is YAML)
type Bend = (d: Map_) => void;
const bend =
  (file: string, f: Bend) =>
  (files: Files): Files => {
    const p = parse(files.get(file) ?? "{}"); // a file not there is planted
    if ("why" in p || !isMap(p.doc)) return files;
    f(p.doc);
    return new Map([...files, [file, JSON.stringify(p.doc)]]);
  };
const jobIn = (d: Map_, id: string): Map_ => m(m(d.jobs)[id]);
/** `text` as a pattern whose spaces match any whitespace, as the rules read a run (collapsed). */
const loose = (text: string): RegExp =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
/** Replaces the first `from` with `to` in the run of each step of job `id`. */
const edit =
  (id: string, from: string | RegExp, to: string): Bend =>
  (d) => {
    for (const s of steps(jobIn(d, id)))
      if (typeof s.run === "string")
        s.run = s.run.replace(
          typeof from === "string" ? loose(from) : from,
          () => to,
        );
  };
const addStep =
  (id: string, s: Map_): Bend =>
  (d) => {
    const j = jobIn(d, id);
    j.steps = [...steps(j), s];
  };
type Table = [row: string, found: boolean, file: string, f: Bend][];
/** Sets `key` to `value` on the first step of job `id` that `pick` accepts. */
const onStep =
  (id: string, pick: (s: Map_) => boolean, key: string, value: unknown): Bend =>
  (d) => {
    const s = steps(jobIn(d, id)).find(pick);
    if (s) s[key] = value;
  };
const runs = (text: string) => (s: Map_) =>
  typeof s.run === "string" && s.run.includes(text);
const T = TAG;
const R = RELEASE;
const DECIDE_LINE = (needle: string): Bend => edit("tag", needle, ":");
const REL01: Table = [
  ["tag.yml also on push", true, T, (d) => void (m(d.on).push = null)],
  [
    "the kind with a default",
    true,
    T,
    (d) =>
      void (m(m(m(m(d.on).workflow_dispatch).inputs).kind).default = "release"),
  ],
  [
    "the kind's first option release",
    true,
    T,
    (d) =>
      void (m(m(m(m(d.on).workflow_dispatch).inputs).kind).options = [
        "release",
        "rehearsal",
      ]),
  ],
  [
    "a second job in tag.yml",
    true,
    T,
    (d) => void (m(d.jobs).more = { "runs-on": "ubuntu-latest", steps: [] }),
  ],
  [
    "another workflow job calls tag.yml",
    true,
    WF + "canary.yml",
    (d) => void (d.jobs = { call: { uses: "./.github/workflows/tag.yml" } }),
  ],
  [
    "a run starts tag.yml",
    true,
    CI,
    addStep("static", { run: "gh workflow run tag.yml" }),
  ],
  [
    "ci.yml's release job without needs: gate",
    true,
    CI,
    (d) => void delete jobIn(d, "release").needs,
  ],
  [
    "ci.yml's release job on every event",
    true,
    CI,
    (d) => void delete jobIn(d, "release").if,
  ],
  [
    "the decide step's SHA from an input",
    true,
    T,
    (d) =>
      void (m(steps(jobIn(d, "tag")).find((s) => s.id === "decide")?.env).SHA =
        "${{ inputs.sha }}"),
  ],
  ...GUARDS.map(([what, needles]): Table[number] => [
    `the guard "${what}" removed`,
    true,
    T,
    DECIDE_LINE(needles.at(-1)!),
  ]),
  [
    "the version step without its if",
    true,
    T,
    (d) =>
      void delete (steps(jobIn(d, "tag")).find((s) => s.id === "version") ?? {})
        .if,
  ],
  [
    "the guard's messages reworded only (a comment added)",
    false,
    T,
    edit("tag", "set -euo pipefail", "set -euo pipefail # strict"),
  ],
  [
    "a guard commented out",
    true,
    T,
    edit("tag", '[ "$active" = 0 ] || stop', '# [ "$active" = 0 ] || stop'),
  ],
  [
    "the decide step continues on error",
    true,
    T,
    onStep("tag", (s) => s.id === "decide", "continue-on-error", true),
  ],
  [
    "another workflow calls tag.yml by its remote name",
    true,
    WF + "canary.yml",
    (d) =>
      void (d.jobs = {
        call: { uses: "hniedner/sveltedt/.github/workflows/tag.yml@main" },
      }),
  ],
  [
    "the release caller uses tag.yml of another repository",
    true,
    CI,
    (d) =>
      void (jobIn(d, "release").uses =
        "other/repo/.github/workflows/tag.yml@main"),
  ],
];
const REL03: Table = [
  [
    "a git push in a workflow",
    true,
    CI,
    addStep("static", { run: "git push origin HEAD:main" }),
  ],
  [
    "a second gh api write (a branch ref)",
    true,
    T,
    edit(
      "tag",
      TAG_CREATE,
      `${TAG_CREATE} && gh api -X PATCH "repos/$GH_REPO/git/refs/heads/main" -f sha="$SHA"`,
    ),
  ],
  [
    "the tag at another commit",
    true,
    T,
    edit("tag", '-f sha="$SHA"', '-f sha="$OTHER"'),
  ],
  [
    "the release run started before the draft",
    true,
    T,
    (d) => {
      edit("tag", DISPATCH, "")(d);
      edit(
        "tag",
        'if [ -z "$draft" ]; then',
        `${DISPATCH}\nif [ -z "$draft" ]; then`,
      )(d);
    },
  ],
  [
    "the check for a published release removed",
    true,
    T,
    edit(
      "tag",
      'if [ "$draft" = false ]; then',
      'if [ "$draft" = never ]; then',
    ),
  ],
  [
    "a second workflow run started",
    true,
    R,
    addStep("finish", { run: "gh workflow run ci.yml" }),
  ],
  [
    "a gh api read added",
    false,
    CI,
    addStep("static", { run: 'gh api "repos/$GH_REPO/releases" --jq length' }),
  ],
  [
    "the tag step's SHA from an input",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "env", { SHA: "${{ inputs.sha }}" }),
  ],
  [
    "a gh api write with joined short flags",
    true,
    T,
    addStep("tag", {
      run: "gh api repos/x/git/refs -fref=refs/heads/x -fsha=abc",
    }),
  ],
  [
    "a gh api write with a pipe in --jq before its field",
    true,
    CI,
    addStep("static", { run: "gh api repos/x/y --jq '.a | .b' -f sha=Z" }),
  ],
  [
    "a workflow run with a global option first",
    true,
    T,
    addStep("tag", { run: "gh --repo x/y workflow run ci.yml" }),
  ],
  [
    "a git push after a string holding #",
    true,
    T,
    addStep("tag", { run: 'echo "a #b"; git push origin HEAD:main' }),
  ],
  [
    "the tag step's GH_REPO another repository",
    true,
    T,
    onStep("tag", runs("gh workflow run"), "env", { GH_REPO: "other/repo" }),
  ],
];
const REL04: Table = [
  [
    "release.yml also on push",
    true,
    R,
    (d) => void (d.on = { workflow_dispatch: null, push: null }),
  ],
  [
    "release.yml on [workflow_dispatch]",
    false,
    R,
    (d) => void (d.on = ["workflow_dispatch"]),
  ],
  [
    "the build job without the tag-form check",
    true,
    R,
    (d) => void (jobIn(d, "build").steps = steps(jobIn(d, "build")).slice(1)),
  ],
  [
    "the build job without the on-main check",
    true,
    R,
    edit(
      "build",
      'git merge-base --is-ancestor "$GITHUB_SHA" origin/main',
      "true",
    ),
  ],
  [
    "the build job with a shallow checkout",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "build")).find((s) =>
          usesOf(s).startsWith("actions/checkout@"),
        )?.with,
      )["fetch-depth"] = 1),
  ],
  [
    "the pack step without the package checks",
    true,
    R,
    edit("build", "node scripts/check-package.ts", "pnpm pack"),
  ],
  [
    "the publish job downloads another artifact",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/download-artifact@"),
        )?.with,
      ).name = "other"),
  ],
  [
    "the on-main step continues on error",
    true,
    R,
    onStep("build", runs("merge-base"), "continue-on-error", true),
  ],
  [
    "the on-main step with if: false",
    true,
    R,
    onStep("build", runs("merge-base"), "if", "false"),
  ],
];
const REL05: Table = [
  [
    "a second npm publish, in ci.yml",
    true,
    CI,
    addStep("static", { run: "npm publish ./x.tgz" }),
  ],
  [
    "a pnpm publish in a manifest script",
    true,
    MANIFEST,
    (d) => void (d.scripts = { ...m(d.scripts), release: "pnpm publish" }),
  ],
  [
    "npm dist-tag in the finish job",
    true,
    R,
    addStep("finish", {
      run: "npm dist-tag add @coding_doc/sveltedt@1.0.0 latest",
    }),
  ],
  [
    "npm publish of a path without ./",
    true,
    R,
    edit("publish", '"./tarball/$TARBALL"', '"tarball/$TARBALL"'),
  ],
  [
    "npm publish of the folder",
    true,
    R,
    edit("publish", 'npm publish "./tarball/$TARBALL"', "npm publish"),
  ],
  [
    "the prerelease without --tag",
    true,
    R,
    edit("publish", 'flags+=(--tag "${id%%.*}")', ":"),
  ],
  [
    "the publish job in another environment",
    true,
    R,
    (d) => void (jobIn(d, "publish").environment = "production"),
  ],
  [
    "the environment npm as a bare name",
    false,
    R,
    (d) => void (jobIn(d, "publish").environment = "npm"),
  ],
  [
    "the publish job self-hosted",
    true,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "self-hosted"),
  ],
  [
    "the publish job on ubuntu-24.04",
    false,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "ubuntu-24.04"),
  ],
  [
    "a checkout in the publish job",
    true,
    R,
    addStep("publish", {
      uses: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    }),
  ],
  [
    "the npm version check removed",
    true,
    R,
    edit("publish", "printf '%s\\n' 11.5.1", "printf '%s\\n' 1.0.0"),
  ],
  [
    "the publish job on Node from elsewhere",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      )["node-version"] = "20"),
  ],
  [
    "a publish whose option value comes first",
    true,
    R,
    addStep("publish", { run: "npm --tag beta publish ./x.tgz" }),
  ],
  [
    "--tag=latest appended to the publish",
    true,
    R,
    edit("publish", '"${flags[@]}"', '"${flags[@]}" --tag=latest'),
  ],
  [
    "the publish step with if: false",
    true,
    R,
    onStep("publish", runs("npm publish"), "if", "false"),
  ],
  [
    "the npm floor commented out",
    true,
    R,
    edit("publish", 'if ! [[ "$npm_version"', '# if ! [[ "$npm_version"'),
  ],
  [
    "Actions/Checkout in the publish job",
    true,
    R,
    addStep("publish", {
      uses: "Actions/Checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    }),
  ],
  [
    "the publish job on a custom label",
    true,
    R,
    (d) => void (jobIn(d, "publish")["runs-on"] = "ubuntu-mine"),
  ],
  [
    "a publish after a string holding #",
    true,
    R,
    edit(
      "publish",
      "set -euo pipefail",
      'set -euo pipefail\necho "x #y"; npm publish ./evil.tgz',
    ),
  ],
  [
    "another flag added to the array before the publish",
    true,
    R,
    edit(
      "publish",
      'npm publish "./tarball',
      'flags+=(--tag latest)\nnpm publish "./tarball',
    ),
  ],
  [
    "a run step before the publish step",
    true,
    R,
    (d) => {
      const j = jobIn(d, "publish");
      j.steps = [{ run: "npx evil-pkg" }, ...steps(j)];
    },
  ],
];
const REL06: Table = [
  [
    "registry-url on setup-node",
    true,
    R,
    (d) =>
      void (m(
        steps(jobIn(d, "publish")).find((s) =>
          usesOf(s).startsWith("actions/setup-node@"),
        )?.with,
      )["registry-url"] = "https://registry.npmjs.org"),
  ],
  [
    "NODE_AUTH_TOKEN in a step's env",
    true,
    CI,
    addStep("static", { run: "true", env: { NODE_AUTH_TOKEN: "x" } }),
  ],
  [
    "a secret in release.yml",
    true,
    R,
    addStep("publish", { run: "true", env: { T: "${{ secrets.X }}" } }),
  ],
  [
    "secrets: inherit on the release caller",
    true,
    CI,
    (d) => void (jobIn(d, "release").secrets = "inherit"),
  ],
  [
    "NPM_TOKEN in a step's env",
    true,
    CI,
    addStep("static", { run: "true", env: { NPM_TOKEN: "x" } }),
  ],
  [
    "_authToken in a run",
    true,
    CI,
    addStep("static", { run: "echo //registry.example/:_authToken=x" }),
  ],
];
const REL07: Table = [
  [
    "the finish job without needs: publish",
    true,
    R,
    (d) => void (jobIn(d, "finish").needs = ["build"]),
  ],
  [
    "the finish job with if: always()",
    true,
    R,
    (d) => void (jobIn(d, "finish").if = "always()"),
  ],
  [
    "the publish job continues on error",
    true,
    R,
    (d) => void (jobIn(d, "publish")["continue-on-error"] = true),
  ],
  [
    "a release created without --draft",
    true,
    T,
    edit("tag", " --draft --verify-tag", " --verify-tag"),
  ],
  [
    "--draft=false in the tag job",
    true,
    T,
    edit("tag", DISPATCH, `gh release edit "$tag" --draft=false\n${DISPATCH}`),
  ],
  [
    "the tarball attached after publishing",
    true,
    R,
    edit("finish", /gh release upload .*\n/, ""),
  ],
  [
    "a stable release not marked latest",
    true,
    R,
    edit("finish", "--draft=false --latest", "--draft=false"),
  ],
  [
    "a release created with --draft=0",
    true,
    T,
    edit("tag", " --draft --verify-tag", " --draft=0 --verify-tag"),
  ],
];
const SUMMARY_STEP = (s: Map_): boolean => runs("release-version.ts")(s);
const REL09: Table = [
  [
    "the summary check removed",
    true,
    CI,
    (d) =>
      void (jobIn(d, "static").steps = steps(jobIn(d, "static")).filter(
        (s) => !SUMMARY_STEP(s),
      )),
  ],
  [
    "the summary check with an if",
    true,
    CI,
    onStep("static", SUMMARY_STEP, "if", "github.event_name == 'push'"),
  ],
  [
    "the summary check over another range",
    true,
    CI,
    onStep("static", SUMMARY_STEP, "env", {
      GATE_BASE: "${{ github.event.before }}",
    }),
  ],
];
// the manifest's row plants a publishing script (its Bend is unused)
const tableRows = (id: string, table: Table): Row<Files>[] =>
  table.map(([row, found, file, f]) => ({
    id,
    row,
    found,
    plant: bend(file, f), // the manifest is JSON, which the YAML reader reads
  }));
const NODE_ROWS: Row<Files>[] = [
  {
    id: "REL-05",
    row: ".node-version 20.11.0",
    found: true,
    plant: (f) => new Map([...f, [NODE, "20.11.0\n"]]),
  },
  ...[
    ["22.13.9", true],
    ["22.14.0", false],
    ["22.15.0", false],
  ].map(([version, found]) => ({
    id: "REL-05",
    row: `.node-version ${version}`,
    found: found as boolean,
    plant: (f: Files) => new Map([...f, [NODE, `${version}\n`]]),
  })),
];
export const ROWS: Row<Files>[] = [
  ...tableRows("REL-01", REL01),
  ...tableRows("REL-03", REL03),
  ...tableRows("REL-04", REL04),
  ...tableRows("REL-05", REL05),
  ...NODE_ROWS,
  ...tableRows("REL-06", REL06),
  ...tableRows("REL-07", REL07),
  ...tableRows("REL-09", REL09),
];

/** The rules no row with `found` makes fire: a rule without a canary is unproven. */
function unproven(files: Files, rows: Row<Files>[]): string[] {
  const fired = new Set(
    rows
      .filter((r) => r.found)
      .flatMap((r) => analyse(r.plant(files)).findings.map((f) => f.message)),
  );
  return RULES.filter(([, , what]) => !fired.has(what)).map(
    ([id, , what]) => `${id} rule "${what}": no canary row finds it`,
  );
}

export const check = (root: string, rows: Row<Files>[] = ROWS): Result =>
  scanRepo(
    root,
    isRead,
    (files) => {
      const a = analyse(files);
      return { ...a, summary: `${a.read} file(s) read, ${RULES.length} rules` };
    },
    rows,
    (files) => unproven(files, rows),
  );

await scriptMain("check-release", import.meta.url, check);
