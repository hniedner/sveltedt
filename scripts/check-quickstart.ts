// DOC-01 of spec/package.md: each code block that a document marks with `<!-- quick start: <file> -->` equals that
// file of the consumer project, so the quick start and the server section cannot drift from the project the consumer
// test runs.
export const QUICK_START: readonly (readonly [doc: string, file: string])[] = [
  ["README.md", "consumer/src/app.css"],
  ["README.md", "consumer/src/routes/+layout.svelte"],
  ["README.md", "consumer/src/routes/+page.svelte"],
  ["README.md", "consumer/src/lib/orders.ts"],
  ["README.md", "consumer/src/routes/connection/+page.svelte"],
  ["README.md", "consumer/src/routes/connection/orders/+server.ts"],
  ["docs/styling.md", "consumer/src/app.css"],
];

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
          `${at}: the marker names ${file}, which DOC-01 does not list for ${doc}`,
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
