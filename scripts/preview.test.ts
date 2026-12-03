// PREV-01 and PREV-02 (spec/site.md, section 10): the preview builds the site from the tarball and names its version.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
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
import { childEnv, isResult } from "./gate-step.ts";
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
test("PREV-01: the build takes the scripts and the stylesheet from the tarball", () => {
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
});

// A scratch repository with one commit, tagged with `tags`; its short commit id
function repo(name: string, tags: string[]): { dir: string; commit: string } {
  const dir = join(scratch, name);
  const git = (...args: string[]) =>
    spawnSync("git", ["-C", dir, ...args], {
      encoding: "utf8",
      env: childEnv(),
    });
  spawnSync("git", ["init", "-q", dir], { env: childEnv() });
  writeFileSync(join(dir, "a.txt"), "a\n");
  git("add", "a.txt");
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-q",
    "-m",
    "a",
  );
  for (const tag of tags) git("tag", tag);
  return { dir, commit: git("rev-parse", "--short", "HEAD").stdout.trim() };
}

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
  const bare = repo("bare", ["other"]);
  assert.equal(
    versionLine(bare.dir, "0.1.0"),
    `The release preview of commit ${bare.commit} (no version tag); the list is for v0.1.0.`,
  );
  const refused = versionLine(repo("next", ["v0.2.0"]).dir, "0.1.0");
  assert.ok(typeof refused !== "string" && isResult(refused), "a refusal");
  assert.equal(refused.code, CANNOT);
  assert.equal(refused.summary, "The list is for v0.1.0, HEAD is v0.2.0.");
});
