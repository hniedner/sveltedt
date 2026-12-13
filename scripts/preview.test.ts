// PREV-01 and PREV-02 (spec/site.md, section 10): the preview builds the site from the tarball and names its version.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { packed } from "./check-package.ts";
import { childEnv } from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";
import { build, versionLine } from "./preview.ts";

const ROOT = join(import.meta.dirname, "..");
const scratch = mkdtempSync(join(tmpdir(), "sdt-preview-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const text = (folder: string, ending: string): string =>
  readdirSync(folder)
    .filter((f) => f.endsWith(ending))
    .map((f) => readFileSync(join(folder, f), "utf8"))
    .join("\n");

// @spec("PREV-01")
test("PREV-01: the build takes the scripts and the stylesheet from the tarball, the documents from the checkout", () => {
  const made = packed(ROOT, join(scratch, "pack"));
  assert.ok(
    typeof made !== "string",
    `could not check: ${typeof made === "string" ? made : ""}`,
  );
  const contents = new Map(made.contents);
  const css = contents.get("dist/styles.css");
  const messages = contents.get("dist/messages.js");
  assert.ok(
    css && messages,
    "could not check: the tarball holds no dist/styles.css or dist/messages.js",
  );
  contents.set(
    "dist/styles.css",
    Buffer.from(`${String(css)}\n:root{--sdt-preview-marker:1}\n`),
  );
  const words = String(messages);
  assert.ok(
    words.includes('"Try again"'),
    'could not check: no "Try again" in dist/messages.js',
  );
  contents.set(
    "dist/messages.js",
    Buffer.from(words.replace('"Try again"', '"Try again (preview marker)"')),
  );
  const folder = build(ROOT, join(scratch, "build"), contents);
  assert.ok(
    typeof folder === "string",
    `the build failed: ${JSON.stringify(folder)}`,
  );
  assert.match(
    readFileSync(join(folder, "sdt", "styles.css"), "utf8"),
    /--sdt-preview-marker/,
  );
  assert.match(text(join(folder, "assets"), ".css"), /--sdt-preview-marker/);
  assert.match(
    text(join(folder, "assets"), ".js"),
    /Try again \(preview marker\)/,
  );
  const head = spawnSync("git", ["-C", ROOT, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).stdout.trim();
  assert.match(head, /^[0-9a-f]{40}$/, "could not check: no HEAD commit");
  assert.ok(
    readFileSync(
      join(folder, "gallery", "docs", "index.html"),
      "utf8",
    ).includes(
      `<a href="https://github.com/hniedner/sveltedt/blob/${head}/README.md">Source of this page</a>`,
    ),
  );
});

// A scratch repository with one commit, tagged with `tags`; its short commit id
function repo(name: string, tags: string[]): { dir: string; commit: string } {
  const dir = join(scratch, name);
  // Set up without the developer's signing, hooks or templates; a step that fails is "could not check"
  const git = (...args: string[]): string => {
    const r = spawnSync("git", ["-C", dir, ...args], {
      encoding: "utf8",
      env: childEnv(),
    });
    assert.equal(
      r.status,
      0,
      `could not check: git ${args.join(" ")}: ${r.stderr}`,
    );
    return r.stdout.trim();
  };
  mkdirSync(dir);
  git("init", "-q", "--template=");
  writeFileSync(join(dir, "a.txt"), "a\n");
  git("add", "a.txt");
  const config = [
    "user.name=t",
    "user.email=t@example.com",
    "commit.gpgsign=false",
    "tag.gpgsign=false",
    "core.hooksPath=/dev/null",
  ];
  git(...config.flatMap((c) => ["-c", c]), "commit", "-q", "-m", "a");
  for (const tag of tags) git(...config.flatMap((c) => ["-c", c]), "tag", tag);
  return { dir, commit: git("rev-parse", "--short", "HEAD") };
}

// The refusal's summary, failing when versionLine gave a line
function refusal(line: ReturnType<typeof versionLine>): string {
  assert.ok(
    typeof line !== "string",
    `a refusal, not "${typeof line === "string" ? line : ""}"`,
  );
  assert.equal(line.code, CANNOT);
  return line.summary;
}
const dirty = (dir: string): string => {
  writeFileSync(join(dir, "a.txt"), "changed\n");
  return dir;
};

// @spec("PREV-02")
test("PREV-02: the preview names the version HEAD carries and refuses a list for another", () => {
  assert.equal(
    versionLine(repo("tagged", ["v0.1.0"]).dir, "0.1.0"),
    "The release preview of v0.1.0.",
  );
  assert.equal(
    versionLine(repo("rehearsal", ["v0.1.0-rehearsal.0"]).dir, "0.1.0"),
    "The release preview of v0.1.0-rehearsal.0.",
  );
  assert.equal(
    versionLine(repo("two", ["v0.0.9", "v0.1.0"]).dir, "0.1.0"),
    "The release preview of v0.1.0.",
  );
  const bare = repo("bare", ["other"]);
  assert.equal(
    versionLine(bare.dir, "0.1.0"),
    `The release preview of commit ${bare.commit} (no version tag); the list is for v0.1.0.`,
  );
  const changed = repo("changed", []);
  assert.equal(
    versionLine(dirty(changed.dir), "0.1.0"),
    `The release preview of commit ${changed.commit} (no version tag, uncommitted changes); the list is for v0.1.0.`,
  );
  assert.equal(
    refusal(versionLine(repo("next", ["v0.2.0"]).dir, "0.1.0")),
    "The list is for v0.1.0, HEAD is v0.2.0.",
  );
  assert.equal(
    refusal(versionLine(dirty(repo("edited", ["v0.1.0"]).dir), "0.1.0")),
    "HEAD is v0.1.0, but tracked files have uncommitted changes.",
  );
});
