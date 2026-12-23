// The README's Size table is held to the sizes measured (#1807): what counts as a finding
import assert from "node:assert/strict";
import { test } from "node:test";
import { sizeTable } from "./size-table.ts";

const readme = (rows: string) =>
  `# T\n\n## Size\n\n| Import | Size |\n| --- | --- |\n${rows}\n\n## Next\n\n| c | 9.9 kB |\n`;

test("no finding while each figure is within 300 bytes of its size", () => {
  const text = readme("| a | 23.1 kB |\n| b   |  3.2 kB |");
  assert.deepEqual(sizeTable(text, { a: 23_400, b: 2_900 }), []);
});

test("a figure further off, a row missing and a row nothing measures are findings", () => {
  const text = readme("| a | 23.1 kB |\n| old | 1.0 kB |");
  assert.deepEqual(sizeTable(text, { a: 23_401, b: 100 }), [
    '"a" says 23100 B, measured 23401 B',
    'no row "b"',
    'nothing measures the row "old"',
  ]);
});

test("a size that was not measured is a finding, never a pass", () => {
  assert.deepEqual(sizeTable(readme("| a | 1.0 kB |"), { a: Number.NaN }), [
    '"a" says 1000 B, measured NaN B',
  ]);
});

test("a row whose figure cannot be read and a row given twice are findings", () => {
  const text = readme("| a | 1.0 kB |\n| a | 1.0 kB |\n| b | < 0.1 kB |");
  assert.deepEqual(sizeTable(text, { a: 1000 }), [
    'the row "| a | 1.0 kB |" is given twice',
    'the row "| b | < 0.1 kB |" has no figure such as 1.2 kB',
  ]);
});

test("a README without the section has no row", () => {
  assert.deepEqual(sizeTable("# T\n", { a: 1 }), ['no row "a"']);
});
