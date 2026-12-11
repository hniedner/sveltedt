// GATE-06 of spec/gate.md: the survivors job of the mutation run, run as Actions runs it (`bash -e`, the step's own
// script from mutation.yml) on small reports, with a stand-in `gh` that records each call. A run stopped before it
// finished leaves only Stryker's partial incremental report (partial.json, mutation.json's schema); a full run leaves
// both files.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { parse } from "yaml";
import { HERE } from "./gate-step.ts";

interface Step {
  run?: string;
  uses?: string;
  if?: string;
  with?: { path?: string };
}
interface Job {
  if?: string;
  "timeout-minutes"?: number;
  steps: Step[];
}
const wf = parse(
  readFileSync(join(HERE, "..", ".github/workflows/mutation.yml"), "utf8"),
) as { jobs: Record<string, Job> };
const script = wf.jobs.survivors?.steps.find((s) =>
  s.run?.includes('title="Mutation survivors"'),
)?.run;
const TMP = mkdtempSync(join(tmpdir(), "sdt-survivors-"));
after(() => rmSync(TMP, { recursive: true, force: true }));
const RUN_URL = "https://github.com/o/r/actions/runs/1";

type Entry = [file: string, status: string];
const report = (entries: Entry[]): string => {
  const files: Record<string, { mutants: object[] }> = {};
  entries.forEach(([file, status], i) =>
    (files[file] ??= { mutants: [] }).mutants.push({
      id: String(i),
      mutatorName: "ConditionalExpression",
      location: { start: { line: i + 1, column: 1 } },
      status,
    }),
  );
  return JSON.stringify({ schemaVersion: "2", files });
};

// Runs the step in a fresh directory: `full` becomes mutation.json, `partial` partial.json; `open` is the number
// `gh issue list` answers. Returns the exit code, the output and each gh call's arguments.
let n = 0;
const runStep = (o: { full?: Entry[]; partial?: Entry[]; open?: number }) => {
  assert.ok(script, "the survivors job has no step titled Mutation survivors");
  const dir = join(TMP, String(n++));
  mkdirSync(join(dir, "reports/mutation"), { recursive: true });
  mkdirSync(join(dir, "bin"));
  if (o.full)
    writeFileSync(join(dir, "reports/mutation/mutation.json"), report(o.full));
  if (o.partial)
    writeFileSync(
      join(dir, "reports/mutation/partial.json"),
      report(o.partial),
    );
  const log = join(dir, "gh.log");
  writeFileSync(log, "");
  writeFileSync(
    join(dir, "bin/gh"),
    [
      "#!/bin/bash",
      `{ printf '%s\\037' "$@"; printf '\\036'; } >> '${log}'`,
      `if [ "$1 $2" = "issue list" ]; then echo '${o.open ?? ""}'; fi`,
      `if [ "$1 $2" = "issue create" ]; then echo 'https://github.com/o/r/issues/42'; fi`,
      "",
    ].join("\n"),
  );
  chmodSync(join(dir, "bin/gh"), 0o755);
  writeFileSync(join(dir, "step.sh"), script);
  const r = spawnSync("bash", ["-e", "step.sh"], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH ?? ""}`,
      GH_TOKEN: "t",
      GH_REPO: "o/r",
      RUN_URL,
    },
  });
  assert.ok(!r.error, `bash could not run: ${String(r.error)}`);
  const calls = readFileSync(log, "utf8")
    .split("\x1e")
    .filter(Boolean)
    .map((c) => c.split("\x1f").slice(0, -1));
  return { code: r.status, out: r.stdout + r.stderr, calls };
};
const verb = (c: string[]): string => c.slice(0, 2).join(" ");
const writes = (calls: string[][]): string[][] =>
  calls.filter((c) => verb(c) !== "issue list");
const bodyOf = (c: string[]): string => c[c.indexOf("--body") + 1] ?? "";

const MIXED: Entry[] = [
  ["src/lib/a.ts", "Survived"],
  ["src/lib/a.ts", "NoCoverage"],
  ["src/lib/b.svelte", "Killed"],
];

// @spec("GATE-06")
test.describe("GATE-06: the survivors job files a full run's survivors in the issue body and closes it when none is left", () => {
  test("a full report: the body lists the survived and the uncovered mutant, not the killed one", () => {
    const r = runStep({ full: MIXED, open: 7 });
    assert.equal(r.code, 0, r.out);
    const [edit, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(edit?.slice(0, 3), ["issue", "edit", "7"]);
    const body = bodyOf(edit ?? []);
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:1` ConditionalExpression \(Survived\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:2` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.doesNotMatch(body, /b\.svelte|Partial/);
  });

  test("a full report with no survivor closes the open issue", () => {
    const r = runStep({ full: [["src/lib/a.ts", "Killed"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(
      writes(r.calls).map((c) => c.slice(0, 3)),
      [["issue", "close", "7"]],
    );
  });

  test("a full run also leaves the incremental file: the full report wins, so the issue closes and nothing is commented", () => {
    const r = runStep({
      full: [["src/lib/a.ts", "Killed"]],
      partial: [["src/lib/a.ts", "Survived"]],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(
      writes(r.calls).map((c) => c.slice(0, 3)),
      [["issue", "close", "7"]],
    );
  });

  test("a full run also leaves the incremental file: the full report's survivors replace the body, nothing is commented", () => {
    const r = runStep({
      full: [["src/lib/a.ts", "Survived"]],
      partial: [["src/lib/a.ts", "Killed"]],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const calls = writes(r.calls);
    assert.deepEqual(
      calls.map((c) => c.slice(0, 3)),
      [["issue", "edit", "7"]],
    );
    assert.match(bodyOf(calls[0] ?? []), /\(Survived\)$/m);
  });

  test("an entry outside src/lib reaches the issue only as the placeholder line", () => {
    const r = runStep({ full: [["../evil.ts", "Survived"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    const body = bodyOf(writes(r.calls)[0] ?? []);
    assert.match(
      body,
      /^- an entry in an unexpected form: see the report artifact$/m,
    );
    assert.doesNotMatch(body, /evil/);
  });
});

// @spec("GATE-06")
test.describe("GATE-06: a run stopped before it finished comments the survivors found so far and how many mutants it ran", () => {
  // Stryker's partial report also holds the early results (NoCoverage, Ignored) of the whole library, given before
  // any test runs: only the mutants whose tests ran count
  test("a partial report: one comment on the open issue, the body untouched, the issue not closed", () => {
    const r = runStep({
      partial: [
        ...MIXED,
        ["src/lib/c.ts", "Ignored"],
        ["src/lib/c.ts", "Timeout"],
        ["src/lib/c.ts", "NoCoverage"],
      ],
      open: 7,
    });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    const body = bodyOf(comment ?? []);
    assert.ok(
      body.startsWith(
        `Partial run ${RUN_URL} (G8): the run stopped before it finished, after running the tests of 3 mutants; ` +
          "mutants it did not reach are untested. Survived or uncovered so far:\n\n",
      ),
      body,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:1` ConditionalExpression \(Survived\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/a\.ts:2` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.match(
      body,
      /^- `src\/lib\/c\.ts:6` ConditionalExpression \(NoCoverage\)$/m,
    );
    assert.doesNotMatch(body, /b\.svelte|Ignored|Timeout/);
  });

  test("a partial report with no open issue opens one with the partial list", () => {
    const r = runStep({ partial: MIXED });
    assert.equal(r.code, 0, r.out);
    const [create, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(create?.slice(0, 2), ["issue", "create"]);
    const body = bodyOf(create ?? []);
    assert.match(
      body,
      /^Partial run .*untested\. Survived or uncovered so far:$/m,
    );
    assert.match(body, /\(Survived\)$/m);
  });

  // An unfinished run is always visible on the issue: the next full run closes it as usual
  const NONE =
    /^Partial run \S+ \(G8\): the run stopped before it finished, after running the tests of 1 mutants; none of them survived, and mutants it did not reach are untested\.$/;
  test("a partial report with no survivor comments so and leaves the issue open", () => {
    const r = runStep({ partial: [["src/lib/a.ts", "Killed"]], open: 7 });
    assert.equal(r.code, 0, r.out);
    const [comment, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(comment?.slice(0, 3), ["issue", "comment", "7"]);
    assert.match(bodyOf(comment ?? []), NONE);
  });

  test("a partial report with no survivor and no open issue still opens the issue", () => {
    const r = runStep({ partial: [["src/lib/a.ts", "Killed"]] });
    assert.equal(r.code, 0, r.out);
    const [create, ...rest] = writes(r.calls);
    assert.deepEqual(rest, []);
    assert.deepEqual(create?.slice(0, 2), ["issue", "create"]);
    assert.match(bodyOf(create ?? []), NONE);
  });

  test("thousands of survivors: the text stays within GitHub's limit, in both modes", () => {
    const many: Entry[] = Array.from({ length: 3000 }, () => [
      "src/lib/a.ts",
      "Survived",
    ]);
    for (const r of [
      runStep({ partial: many, open: 7 }),
      runStep({ full: many, open: 7 }),
    ]) {
      assert.equal(r.code, 0, r.out);
      const body = bodyOf(writes(r.calls)[0] ?? []);
      assert.ok(
        body.length > 50000 && body.length <= 60000,
        String(body.length),
      );
    }
  });

  test("no report at all: the step fails, names both files and writes nothing", () => {
    const r = runStep({ open: 7 });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /reports\/mutation\/mutation\.json/);
    assert.match(r.out, /reports\/mutation\/partial\.json/);
    assert.deepEqual(writes(r.calls), []);
  });

  test("timeout stops Stryker before the job's limit; its incremental file is the one the survivors job reads, uploaded", () => {
    const { mutation, survivors } = wf.jobs;
    const steps = mutation?.steps ?? [];
    const stryker = steps.find(
      (s) => s.run?.startsWith("timeout ") && s.run.includes(".bin/stryker"),
    )?.run;
    assert.ok(stryker, "no Stryker step under timeout");
    const t = stryker.trim().split(/\s+/);
    const bin = t.indexOf("node_modules/.bin/stryker");
    const opts = t.slice(1, bin);
    // --foreground: without it, timeout signals Stryker and then its process group, so Stryker sees a second
    // SIGTERM while saving and force-exits with no report (measured, #851)
    assert.ok(opts.includes("--foreground"), stryker);
    assert.ok(opts.includes("--signal=TERM"), stryker);
    const kill = opts
      .map((o) => /^--kill-after=(\d+)m$/.exec(o)?.[1])
      .find(Boolean);
    const limit = /^(\d+)m$/.exec(opts.at(-1) ?? "")?.[1];
    assert.ok(kill && limit, stryker);
    assert.ok(
      Number(kill) + Number(limit) < (mutation?.["timeout-minutes"] ?? 0),
      "the step's limit leaves the job time to upload",
    );
    const args = t.slice(bin + 1);
    assert.equal(args[0], "run");
    assert.ok(args.includes("--incremental"), stryker);
    const file = args[args.indexOf("--incrementalFile") + 1] ?? "";
    assert.equal(/^partial=(\S+)$/m.exec(script ?? "")?.[1], file);
    const upload = steps.find((s) =>
      s.uses?.startsWith("actions/upload-artifact@"),
    );
    assert.equal(upload?.if, "${{ !cancelled() }}");
    assert.ok(file.startsWith(upload?.with?.path ?? "-"), upload?.with?.path);
    assert.equal(survivors?.if, "${{ !cancelled() }}");
  });
});
