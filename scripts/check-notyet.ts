// DOC-02 of spec/package.md: every PRD must that no test names is listed on the page docs/not-yet.md, so the list of
// what is missing cannot drift.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { childEnv } from "./gate-step.ts";

export interface NotYetInput {
  prd: string;
  specs: Readonly<Record<string, string>>;
  tests: Readonly<Record<string, string>>;
  stylesheet: string;
  page: string;
}

const PRD_ID = /PRD-[A-Z]+\d+/g;
const STATEMENT = /^\*\*([A-Z][A-Z0-9]*-\d+)\*\*/;

/**
 * Each PRD requirement's id and whether its priority is must, in PRD order, and a problem for each `#### PRD-` heading
 * that is not a bare id or whose section lacks a `- **Priority:**` line of must, should or later.
 */
function priorities(prd: string): {
  musts: Map<string, boolean>;
  problems: string[];
} {
  const musts = new Map<string, boolean>();
  const problems: string[] = [];
  for (const section of prd.split(/^#### /m).slice(1)) {
    const heading = section.split("\n")[0] ?? "";
    if (!heading.startsWith("PRD-")) continue;
    const id = /^(PRD-[A-Z]+\d+)\s*$/.exec(heading)?.[1];
    const priority = /^- \*\*Priority:\*\* (must|should|later)\s*$/m.exec(
      section,
    )?.[1];
    if (!id)
      problems.push(
        `docs/PRD.md: "#### ${heading}" is not a requirement heading`,
      );
    else if (!priority)
      problems.push(
        `${id}: no "- **Priority:**" line of must, should or later`,
      );
    else musts.set(id, priority === "must");
  }
  return { musts, problems };
}

/** The statements whose `- Traces:` line names each PRD id. */
function traced(
  specs: Readonly<Record<string, string>>,
): Map<string, string[]> {
  const byPrd = new Map<string, string[]>();
  for (const text of Object.values(specs)) {
    let statement: string | undefined;
    for (const line of text.split("\n")) {
      const id = STATEMENT.exec(line)?.[1];
      if (id) statement = id;
      else if (line.startsWith("#")) statement = undefined;
      else if (statement && line.startsWith("- Traces:"))
        for (const prd of line.match(PRD_ID) ?? [])
          byPrd.set(prd, [...(byPrd.get(prd) ?? []), statement]);
    }
  }
  return byPrd;
}

/** DOC-02's findings; none means the not-yet page accounts for every untested must. */
export function notYet(input: NotYetInput): string[] {
  const findings: string[] = [];
  const named = new Set(input.page.match(PRD_ID) ?? []);
  const tests = Object.values(input.tests).join("\n");
  const isTested = (id: string): boolean =>
    new RegExp(`\\b${id}\\b`).test(tests) ||
    input.stylesheet.includes(`/* @spec("${id}") */`);
  const { musts, problems } = priorities(input.prd);
  findings.push(...problems);
  const byPrd = traced(input.specs);
  for (const [id, must] of musts)
    if (must && !(byPrd.get(id) ?? []).some(isTested) && !named.has(id))
      findings.push(`${id}: a must with no test, not on docs/not-yet.md`);
  return findings;
}

/** The real repository's documents, specs and tracked test files (DOC-02's test file excluded). */
export function repoInput(root: string): NotYetInput {
  const read = (file: string): string => readFileSync(join(root, file), "utf8");
  const tracked = execFileSync("git", ["ls-files"], {
    cwd: root,
    encoding: "utf8",
    env: childEnv(),
  }).split("\n");
  const pick = (keep: (f: string) => boolean): Record<string, string> =>
    Object.fromEntries(tracked.filter(keep).map((f) => [f, read(f)]));
  return {
    prd: read("docs/PRD.md"),
    specs: pick((f) => /^spec\/[^/]+\.md$/.test(f)),
    tests: pick(
      (f) =>
        /\.(?:test|spec)\.[cm]?[jt]s$/.test(f) &&
        !f.startsWith("scripts/canaries/") &&
        f !== "scripts/check-notyet.test.ts",
    ),
    stylesheet: read("src/lib/styles.css"),
    page: read("docs/not-yet.md"),
  };
}
