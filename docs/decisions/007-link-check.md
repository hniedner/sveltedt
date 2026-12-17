# 007: The relative-link check of the docs

**Superseded, 2026-12-16:** lychee (`lycheeverse/lychee-action`, offline, fragments included) replaced
`scripts/check-links.ts` and REF-04 in CI's static job (the tooling cut-back, agreed with the reviewer). Not carried
over: links to this repository written as `https://github.com/hniedner/sveltedt/blob/main/...` (offline, lychee skips
them) and the rule that a link names a tracked file (CI's checkout holds only tracked files).

Library-first evaluation (method section 8) for PRD-D2's link part, issue #156. Facts were measured on 2026-12-03 on
main 6954c65 (MEASURED), fetched that day from the registry (FETCHED), or reasoned (INFERRED).

- **Need:** REF-04 of `spec/package.md`: every relative or own-repository link of a tracked Markdown file names a
  tracked file, and its fragment a heading or anchor of that file.
- **Constraints:** a development tool only, nothing reaches the package; offline; the docs are hand-wrapped at 120
  columns, so code spans and links cross lines.
- **Reuse check:** none of the owner's earlier projects checked links; nothing to port.

## Candidates

- **remark-cli 12 + remark-validate-links 13.1.0** (MIT, unified collective): the common tool for exactly this check,
  files and GitHub heading slugs, offline. 145 packages, 18 MB (MEASURED, `npm install --ignore-scripts` in scratch);
  last release 2025-02 (FETCHED). Its own CLI and reporter, which the gate's exit codes (G1) would wrap.
- **markdown-it 14.3.3** (MIT, a CommonMark parser): already in the tree as TypeDoc's dependency; adding it and
  `@types/markdown-it` as direct dev dependencies adds 3 packages, all type declarations (MEASURED, `pnpm add`). Its
  token stream gives every link and reference definition with its line, outside code blocks and code spans, by the
  CommonMark rules; the check of targets and the GitHub slug rule are ours (INFERRED: about 80 lines).
- **A regex script of our own** (the first probe): about 100 lines; reads the 73 links of today (MEASURED), but
  misses code spans that wrap, indented code, angle-bracket destinations and indented definitions, each a silent pass.

## Decision

markdown-it, driven by `scripts/check-links.ts`, run as a `node:test` file in `static`.

- It parses Markdown the way GitHub does (CommonMark), so no link is skipped or invented by our own parsing; the cost
  is 3 type packages, as its code is already installed for TypeDoc (until markdown-it 15: see the note of 2026-12-05
  at the end).
- remark-validate-links does the whole check, but at 145 packages for one rule set we can state in a few lines.
- Exit cost: one script. Upkeep: a markdown-it major is reviewed like any dev dependency; GitHub's slug rule changes
  rarely and is one function.

**2026-12-05, markdown-it 15** (Dependabot #491, the owner's decision to take it): markdown-it 15 ships its own type
declarations, so `@types/markdown-it` is removed, and `check-links.ts` reads `attrGet`'s string-or-number value as
text. TypeDoc stays on 14.3.3, so the link check no longer shares its copy: 15 adds 5 packages (markdown-it 15,
argparse 3.0.4 under PSF-2.0, linkify-it 6, uc.micro 3, entities 8) and drops the 3 type packages (MEASURED, the
lockfile). PSF-2.0 joined the licence list for it (decision 001).
