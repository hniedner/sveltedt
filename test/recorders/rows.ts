// Writes PRD-W3's first 1,000 synthetic rows, the six people columns and the id, to <folder>/rows.json, the rows a
// recorder container loads (PRD-W11): `node test/recorders/rows.ts test/recorders/ssp`. The file is not checked in;
// the generator makes the same rows on every machine. 1,000 rows are 100 pages of 10, so paging, a sort and a search
// are the backend's work, not one page's.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { syntheticRows } from "../../site/src/dataset.ts";

const folder = process.argv[2];
if (folder === undefined) throw new Error("usage: rows.ts <recorder folder>");
const rows = syntheticRows(1000).map(
  ({ id, name, position, office, age, start, salary }) => ({
    id,
    name,
    position,
    office,
    age,
    start,
    salary,
  }),
);
writeFileSync(join(folder, "rows.json"), JSON.stringify(rows));
