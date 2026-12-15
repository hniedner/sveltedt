// DOC-01, DOC-03 and DOC-05 of spec/package.md: each code block that a document marks with
// `<!-- quick start: <file> -->` equals that file of the consumer project, so the quick start and the guides
// cannot drift from the project the consumer test runs. DOC-04 and DOC-06: the plain and Bootstrap apps' list page and
// list equal the quick start's.
type Rows = readonly (readonly [doc: string, file: string])[];

export const DOC_01: Rows = [
  ["README.md", "consumer/src/app.css"],
  ["README.md", "consumer/src/routes/+layout.svelte"],
  ["README.md", "consumer/src/routes/+page.svelte"],
  ["README.md", "consumer/src/lib/orders.ts"],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/connection/+page.svelte",
  ],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/connection/orders/+server.ts",
  ],
  ["docs/guides/connect-a-server.md", "consumer/src/lib/first-page.ts"],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/first-page/+page.server.ts",
  ],
  ["docs/guides/connect-a-server.md", "consumer/src/lib/first-answer.ts"],
  ["docs/guides/connect-a-server.md", "consumer/src/lib/url-query.ts"],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/url-query/+page.svelte",
  ],
  ["docs/guides/connect-a-server.md", "consumer/src/lib/column-state.ts"],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/column-state/+page.server.ts",
  ],
  [
    "docs/guides/connect-a-server.md",
    "consumer/src/routes/column-state/state/+server.ts",
  ],
  [
    "docs/guides/cells-and-filters.md",
    "consumer/src/routes/cells/+page.svelte",
  ],
  [
    "docs/guides/cells-and-filters.md",
    "consumer/src/lib/restored-selection.ts",
  ],
  ["docs/guides/cells-and-filters.md", "consumer/src/lib/GuardedTable.svelte"],
  ["docs/guides/local-rows.md", "consumer/src/routes/local/+page.svelte"],
  ["docs/guides/own-server.md", "consumer/src/routes/transport/+page.svelte"],
  [
    "docs/guides/own-server.md",
    "consumer/src/routes/transport/orders/+server.ts",
  ],
  ["docs/styling.md", "consumer/src/app.css"],
];

// DOC-03: the plain app's root layout, which holds the import line for an application without Tailwind
export const DOC_03: Rows = [
  ["README.md", "consumer/plain/src/routes/+layout.svelte"],
  ["docs/styling.md", "consumer/plain/src/routes/+layout.svelte"],
];

// DOC-05: the Bootstrap app's root layout, which shows the import order the styling guide advises beside a framework
export const DOC_05: Rows = [
  ["docs/styling.md", "consumer/bootstrap/src/routes/+layout.svelte"],
];

// One table for the checker: a marker that no row lists for its document is a finding, so the three are read together
export const QUICK_START: Rows = [...DOC_01, ...DOC_03, ...DOC_05];

type Pairs = readonly (readonly [app: string, shown: string])[];

// DOC-04: each plain app file equals the Tailwind app's file that the README's quick start shows (DOC-01)
export const DOC_04: Pairs = [
  [
    "consumer/plain/src/routes/+page.svelte",
    "consumer/src/routes/+page.svelte",
  ],
  ["consumer/plain/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
];

// DOC-06: each Bootstrap app file equals the Tailwind app's file that the README's quick start shows (DOC-01)
export const DOC_06: Pairs = [
  [
    "consumer/bootstrap/src/routes/+page.svelte",
    "consumer/src/routes/+page.svelte",
  ],
  ["consumer/bootstrap/src/lib/orders.ts", "consumer/src/lib/orders.ts"],
];

/** DOC-04's or DOC-06's findings: each file that `read` finds missing (undefined), and each pair whose two files differ. */
export function sameFiles(
  read: (file: string) => string | undefined,
  pairs: Pairs,
): string[] {
  return pairs.flatMap(([app, shown]) => {
    const [a, b] = [read(app), read(shown)];
    const missing = [app, shown]
      .filter((_, i) => [a, b][i] === undefined)
      .map((file) => `${file} is missing`);
    if (missing.length) return missing;
    return a === b ? [] : [`${app} differs from ${shown}`];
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
          `${at}: the marker names ${file}, which DOC-01, DOC-03 and DOC-05 do not list for ${doc}`,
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
