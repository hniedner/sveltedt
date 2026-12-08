// DATA-05 to DATA-07 of spec/site.md: the synthetic-shape check (PRD-W3, method section 9, gates.md G11). Every file
// git tracks under test/fixtures/ keeps the reserved shapes: email domains and URL hosts, IP addresses, row ids and no
// absolute user or server path. Names cannot be checked; review keeps them synthetic.
import { readFileSync } from "node:fs";
import { BlockList, isIP } from "node:net";
import { basename, join } from "node:path";
import { errorCode, isResult, result, trackedFiles } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

interface Fixture {
  path: string;
  text: string;
}

const FIXTURES = "test/fixtures/";
const EXEMPT = /^(LICENSE|NOTICE)(\.(md|txt))?$|\.license$/;
const RESERVED = [
  /(^|\.)example\.(com|net|org)$/,
  /(^|\.)(example|test|invalid|localhost)$/,
];
/** The sources the fixtures cite, allowed as a URL's host only. */
const SOURCES = new Set([
  "github.com",
  "packagist.org",
  "pypi.org",
  "repo1.maven.org",
  "datatables.net",
]);
// The last label starts with a letter, so a package's version (left-pad@1.3.0, react@19.0.0-rc.1) is no email domain.
const EMAIL = /[\w.%+-]+@((?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*)/gi;
const URL_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>\\]+/gi;
// Not after a letter, a digit, `_` or a dot, nor after a slash or a hyphen that follows a letter or `_`, so a version
// (Chrome/120.0.0.0, v1.2.3.4) is no address, while a range (192.0.2.1-10.1.2.9) and //10.1.2.3 are read; a full
// stop may end the sentence after one.
const IPV4 = /(?<![\w.]|[A-Za-z_][/-])\d{1,3}(?:\.\d{1,3}){3}(?!\d|\.\d)/g;
const IPV6 = /(?<![\w:.])[0-9a-f]*:[0-9a-f:.]*(?![\w:])/gi;
const ROW_ID = /^[a-z]+[-_]?\d+$/;
const UTF8 = new TextDecoder("utf-8", { fatal: true });
// Not after a name, a dot or a hyphen, so a URL's path (https://x.example/home/) is no user path.
const USER_PATH =
  /(?<![\w.-])(\/Users\/|\/home\/|\/var\/www\/|[A-Za-z]:\\Users\\)/g;

const DOCUMENTATION = new BlockList();
for (const [net, prefix] of [
  ["192.0.2.0", 24],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["127.0.0.0", 8],
] as const)
  DOCUMENTATION.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["2001:db8::", 32],
  ["3fff::", 20],
  ["::1", 128],
] as const)
  DOCUMENTATION.addSubnet(net, prefix, "ipv6");

const reserved = (domain: string): boolean =>
  RESERVED.some((r) => r.test(domain.toLowerCase()));

/** The finding for an IP address outside the documentation and loopback ranges, if it is one. */
function ipFinding(ip: string): string | undefined {
  const version = isIP(ip);
  if (version === 0) return undefined;
  return DOCUMENTATION.check(ip, version === 4 ? "ipv4" : "ipv6")
    ? undefined
    : `rule 2: ${ip} is outside the documentation ranges`;
}

/** The text with each run of percent escapes decoded; in a run that does not decode as UTF-8, each ASCII escape is
 * decoded alone and the others stay as they are. */
const percentDecoded = (text: string): string =>
  text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run.replace(/%([0-7][0-9A-Fa-f])/g, (_, hex: string) =>
        String.fromCharCode(parseInt(hex, 16)),
      );
    }
  });

const ESCAPED: Record<string, string> = {
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};
/** The text with each JSON escape (`\\n`, `\\uXXXX` and the others) decoded. */
const jsonUnescaped = (text: string): string =>
  text.replace(/\\(u[0-9A-Fa-f]{4}|["\\/bfnrt])/g, (_, e: string) =>
    e.length === 5
      ? String.fromCharCode(parseInt(e.slice(1), 16))
      : (ESCAPED[e] ?? e),
  );

/** Rules 1, 2 and 4 over one text. */
function scan(text: string, findings: Set<string>): void {
  for (const [, domain] of text.matchAll(EMAIL))
    if (!reserved(domain))
      findings.add(`rule 1: the email domain ${domain} is not reserved`);
  for (const [found] of text.matchAll(URL_TEXT)) {
    let host: string;
    try {
      host = new URL(found).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    } catch {
      findings.add(`rule 1: the URL ${found} has no host that can be read`);
      continue;
    }
    if (host === "") continue; // file:///path: rule 4 reads the path
    const ip = ipFinding(host);
    if (ip) findings.add(ip);
    else if (!isIP(host) && !reserved(host) && !SOURCES.has(host))
      findings.add(`rule 1: the URL host ${host} is not reserved`);
  }
  // An IPv4 address with leading zeros (010.001.002.003) is read as its numbers.
  for (const [found] of text.matchAll(IPV4)) {
    const ip = ipFinding(found.split(".").map(Number).join("."));
    if (ip) findings.add(ip);
  }
  for (const [found] of text.matchAll(IPV6)) {
    const ip = ipFinding(found.replace(/\.+$/, ""));
    if (ip) findings.add(ip);
  }
  for (const [found] of text.matchAll(USER_PATH))
    findings.add(`rule 4: the absolute path ${found}`);
}

/** Every string of a JSON value, keys included, so a `@` escape is read as `@`. */
function strings(value: unknown, out: string[]): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      strings(v, out);
    }
  return out;
}

/** Rule 3: each `id` or `DT_RowId` of an object that is an element of an array under a `data` or `rows` key. */
function rowIds(value: unknown, findings: Set<string>): void {
  if (Array.isArray(value)) for (const v of value) rowIds(v, findings);
  else if (value && typeof value === "object")
    for (const [key, v] of Object.entries(value)) {
      if ((key === "data" || key === "rows") && Array.isArray(v))
        for (const row of v)
          for (const name of ["id", "DT_RowId"])
            if (row && typeof row === "object" && name in row) {
              const id = String((row as Record<string, unknown>)[name]);
              if (!ROW_ID.test(id))
                findings.add(
                  `rule 3: the row ${name} "${id}" is not a sequence id`,
                );
            }
      rowIds(v, findings);
    }
}

/** The check over the files: pass, a finding per value outside the reserved shapes, or could not check. */
export function syntheticShape(files: readonly Fixture[]): Result {
  if (files.length === 0) return result(CANNOT, "no fixture to check");
  const details: string[] = [];
  const cannot: string[] = [];
  let exempt = 0;
  for (const { path, text } of files) {
    if (EXEMPT.test(basename(path))) {
      exempt += 1;
      continue;
    }
    const findings = new Set<string>();
    let texts = [text];
    if (path.toLowerCase().endsWith(".json")) {
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch {
        cannot.push(`${path}: not valid JSON`);
        continue;
      }
      rowIds(value, findings);
      texts = texts.concat(strings(value, []));
    }
    // A JSON-like file of another name (.jsonl) hides no value behind an escape (`\u0040`, `\n`) either.
    texts.push(jsonUnescaped(text));
    for (const t of texts) {
      scan(t, findings);
      scan(percentDecoded(t), findings);
    }
    for (const f of findings) details.push(`${path}: ${f}`);
  }
  if (files.length === exempt)
    return result(CANNOT, "every fixture is exempt; nothing checked");
  const checked = `${files.length - exempt} files checked, ${exempt} exempt`;
  if (cannot.length > 0)
    return result(CANNOT, `${cannot.length} files are not valid JSON`, [
      ...cannot,
      ...details,
    ]);
  return details.length > 0
    ? result(
        FINDING,
        `${details.length} values outside the reserved shapes; ${checked}`,
        details,
      )
    : result(PASS, checked);
}

/** Every file git tracks under test/fixtures/, with its text, or the result that stops the check: a tracked file
 * that is not a file in the working tree, or not UTF-8 text, cannot be checked. */
export function repoInput(root: string): Fixture[] | Result {
  const tracked = trackedFiles(root);
  if (isResult(tracked)) return tracked;
  const files: Fixture[] = [];
  for (const path of tracked.filter((p) => p.startsWith(FIXTURES))) {
    let bytes: Buffer;
    try {
      bytes = readFileSync(join(root, path));
    } catch (e) {
      const code = errorCode(e as NodeJS.ErrnoException);
      if (code === "ENOENT" || code === "EISDIR")
        return result(
          CANNOT,
          `${path}: tracked, but no file to read (${code})`,
        );
      throw e;
    }
    let text: string | undefined;
    try {
      text = bytes.includes(0) ? undefined : UTF8.decode(bytes);
    } catch {
      text = undefined;
    }
    if (text === undefined) return result(CANNOT, `${path}: not UTF-8 text`);
    files.push({ path, text });
  }
  return files;
}
