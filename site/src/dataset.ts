// PRD-W3's synthetic dataset (spec/site.md, section 13): `syntheticRows(count)` builds the rows from one stream of
// numbers seeded with a fixed seed and drawn in row order, so a smaller count gives the first rows of a larger one.
// Integer and text arithmetic and one division by 10 (no Date, no locale formatting, no Math.random), so every
// machine and time zone gets the same rows. Every word comes from a fixed list; addresses use RFC 2606's example domains.
import { FIRST, LAST, OFFICES, POSITIONS } from "./staff.ts";

export interface Person {
  id: string;
  name: string;
  position: string;
  office: string;
  age: number;
  start: string;
  salary: number;
  email: string;
  department: string;
  status: string;
  team: string;
  region: string;
  rating: number;
  extension: number;
  note: string;
  label: string;
}

// Every field of a Person in the order of the interface, for a page that shows or keeps all of them as columns
export const PERSON_KEYS: readonly (keyof Person)[] = [
  "id",
  "name",
  "position",
  "office",
  "age",
  "start",
  "salary",
  "email",
  "department",
  "status",
  "team",
  "region",
  "rating",
  "extension",
  "note",
  "label",
];

const SEED = 0x5d7d_2026;
const MAX_COUNT = 100_000;

export const DEPARTMENTS = [
  "Engineering",
  "Finance",
  "Legal",
  "Marketing",
  "Operations",
  "Research",
  "Sales",
  "Support",
];
const STATUSES = ["active", "on leave", "left"];
const TEAMS = [
  "Amber",
  "Birch",
  "Cedar",
  "Delta",
  "Ember",
  "Fjord",
  "Garnet",
  "Harbor",
];
const REGIONS = [
  "Central",
  "Coastal",
  "East",
  "Highland",
  "North",
  "South",
  "West",
];
const DOMAINS = ["example.com", "example.org", "example.net"];
const WORDS = [
  "alpha",
  "bramble",
  "copper",
  "drift",
  "ember",
  "falcon",
  "granite",
  "hollow",
  "ivory",
  "juniper",
  "kestrel",
  "lumen",
  "meadow",
  "nimbus",
  "orchard",
  "pebble",
  "quill",
  "river",
  "sable",
  "thistle",
  "umber",
  "velvet",
  "willow",
  "zephyr",
];
// Texts that look like markup and must be shown as text
const MARKUP = [
  "<b>Amara</b>",
  "a &amp; b",
  "<img src=x onerror=alert(1)>",
  "{@html x}",
  "<script>x</script>",
  "&lt;em&gt;",
  '<a href="https://example.com">link</a>',
];

// mulberry32 (public domain): a 32-bit stream; `below(n)` gives an integer from 0 to n - 1
function stream(seed: number): (n: number) => number {
  let state = seed >>> 0;
  return (n) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

const two = (n: number): string => String(n).padStart(2, "0");
const capital = (word: string): string =>
  (word[0] ?? "").toUpperCase() + word.slice(1);

/** PRD-W3's first `count` rows (an integer from 0 to 100,000), the same on every call. */
export function syntheticRows(count: number): readonly Person[] {
  if (!Number.isInteger(count) || count < 0 || count > MAX_COUNT)
    throw new RangeError(
      `count must be an integer from 0 to ${String(MAX_COUNT)}`,
    );
  const below = stream(SEED);
  const pick = (list: readonly string[]): string =>
    list[below(list.length)] ?? "";
  const rows: Person[] = [];
  for (let i = 0; i < count; i++) {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const position = pick(POSITIONS);
    const office = pick(OFFICES);
    const age = 18 + below(53);
    const start = `${String(2000 + below(26))}-${two(1 + below(12))}-${two(1 + below(28))}`;
    const salary = 30_000 + below(441) * 500;
    const email = `${name.toLowerCase().replace(" ", ".")}.${String(i + 1)}@${pick(DOMAINS)}`;
    const department = pick(DEPARTMENTS);
    const status = pick(STATUSES);
    const team = pick(TEAMS);
    const region = pick(REGIONS);
    const rating = below(51) / 10;
    const extension = 1000 + below(9000);
    let note: string;
    if (i % 97 === 0) {
      // One unbroken text of 120 to 400 letters: capitalised words run together
      const length = 120 + below(281);
      note = "";
      while (note.length < length) note += capital(pick(WORDS));
      note = note.slice(0, length);
    } else note = `${capital(pick(WORDS))} ${pick(WORDS)} ${pick(WORDS)}`;
    const label = i % 13 === 0 ? pick(MARKUP) : pick(WORDS);
    rows.push({
      id: `p${String(i + 1).padStart(6, "0")}`,
      name,
      position,
      office,
      age,
      start,
      salary,
      email,
      department,
      status,
      team,
      region,
      rating,
      extension,
      note,
      label,
    });
  }
  return rows;
}
