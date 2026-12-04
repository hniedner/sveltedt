// DOC-01 and DOC-03 of spec/package.md: each code block that a document marks with `<!-- quick start: <file> -->`
// equals that file of the consumer project, so the quick start and the server section cannot drift from the project the
// consumer test runs. DOC-04: the plain app's list page and list equal the quick start's.
type Rows = readonly (readonly [doc: string, file: string])[];

export const DOC_01: Rows = [
  ["README.md", "consumer/src/app.css"],
  ["README.md", "consumer/src/routes/+layout.svelte"],
  ["README.md", "consumer/src/routes/+page.svelte"],
  ["README.md", "consumer/src/lib/orders.ts"],
  ["README.md", "consumer/src/routes/connection/+page.svelte"],
  ["README.md", "consumer/src/routes/connection/orders/+server.ts"],
  ["docs/styling.md", "consumer/src/app.css"],
];

// DOC-03: the plain app's root layout, which holds the import line for an application without Tailwind
export const DOC_03: Rows = [
  ["README.md", "consumer/plain/src/routes/+layout.svelte"],
  ["docs/styling.md", "consumer/plain/src/routes/+layout.svelte"],
];

// One table for the checker: a marker that no row lists for its document is a finding, so the two are read together
export const QUICK_START: Rows = [...DOC_01, ...DOC_03];

// DOC-04: each plain app file equals the Tailwind app's file that the README's quick start shows (DOC-01)
export const DOC_04: readonly (readonly [plain: string, shown: string])[] = [
  [
    "consumer/plain/src/routes/+page.svelte",
    "consumer/src/routes/+page.svelte",
  ],
  ["consumer/plain/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
];

/** DOC-04's findings: each file that `read` finds missing (undefined), and each pair whose two files differ. */
export function sameFiles(
  read: (file: string) => string | undefined,
  pairs = DOC_04,
): string[] {
  return pairs.flatMap(([plain, shown]) => {
    const [a, b] = [read(plain), read(shown)];
    const missing = [plain, shown]
      .filter((_, i) => [a, b][i] === undefined)
      .map((file) => `${file} is missing`);
    if (missing.length) return missing;
    return a === b ? [] : [`${plain} differs from ${shown}`];
  });
}

const MARKER = /^<!-- quick start: (\S+) -->$/;
const NEAR = /<!--\s*quick start/i;
const FENCE = /^(`{3,})[\w-]*$/;

/** The text of the fenced block whose opening fence is the first non-blank line from `from`, or undefined. */
function blockAt(lines: readonly string[], from: number): string | undefined {
  let open = from;
  while (lines[open] === "") open++;
  const fence = FENCE.exec(lines[open] ?? "")?.[1];
  if (fence === undefined) return undefined;
  const close = lines.indexOf(fence, open + 1);
  if (close === -1) return undefined;
  return lines.slice(open + 1, close).join("\n") + "\n";
}

/** DOC-01's findings for the given documents' texts, reading each listed file through `read`. */
export function quickStart(
  docs: Readonly<Record<string, string>>,
  read: (file: string) => string,
  list = QUICK_START,
): string[] {
  const findings: string[] = [];
  for (const [doc, text] of Object.entries(docs)) {
    const listed = new Set(list.filter(([d]) => d === doc).map(([, f]) => f));
    const seen = new Set<string>();
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      const at = `${doc}:${index + 1}`;
      const file = MARKER.exec(line)?.[1];
      if (file === undefined) {
        if (NEAR.test(line))
          findings.push(`${at}: the line is not a well-formed marker`);
        return;
      }
      if (!listed.has(file)) {
        findings.push(
          `${at}: the marker names ${file}, which DOC-01 and DOC-03 do not list for ${doc}`,
        );
        return;
      }
      seen.add(file);
      const block = blockAt(lines, index + 1);
      if (block === undefined)
        findings.push(
          `${at}: the marker for ${file} is not followed by a code block`,
        );
      else if (block !== read(file))
        findings.push(`${at}: the block after the marker differs from ${file}`);
    });
    for (const file of listed)
      if (!seen.has(file)) findings.push(`${doc} has no block marked ${file}`);
  }
  return findings;
}
