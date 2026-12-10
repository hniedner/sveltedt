// The second fixed list of the full page (spec/site.md section 6): 30 rows r1 to r30, sorted by no column. Name holds
// 10 values three times each, r1 and r2 the smallest ("Ash"); Code one of five values; Date a day of April 2026, each
// once; r2's Code cell shows four more lines under its code (`lines`), five lines in all
export interface FullRow {
  id: string;
  name: string;
  code: string;
  date: string;
  lines: string[];
}

const NAMES = [
  "Ash",
  "Ash",
  "Oak",
  "Elm",
  "Maple",
  "Beech",
  "Yew",
  "Fir",
  "Cedar",
  "Larch",
  "Hazel",
  "Elm",
  "Ash",
  "Oak",
  "Beech",
  "Cedar",
  "Yew",
  "Maple",
  "Fir",
  "Hazel",
  "Larch",
  "Beech",
  "Oak",
  "Elm",
  "Fir",
  "Cedar",
  "Hazel",
  "Maple",
  "Larch",
  "Yew",
];

export const CODES = ["K-1", "K-2", "K-3", "K-4", "K-5"];

export const fullList: FullRow[] = NAMES.map((name, index) => {
  const k = index + 1;
  return {
    id: `r${k}`,
    name,
    // Not in the list's order, so a sort by Code among equal Names moves rows
    code: CODES[(k * 2) % 5] ?? "",
    // 7 and 30 share no factor: each day once, not in the list's order
    date: `2026-04-${String(((k * 7) % 30) + 1).padStart(2, "0")}`,
    lines: k === 2 ? ["Line 2", "Line 3", "Line 4", "Line 5"] : [],
  };
});
