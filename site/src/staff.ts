// The example page's 48 synthetic staff rows (spec/site.md, section 12), the shape of DataTables' zero-configuration
// example with values of our own. For row i (0 to 47) each field steps through its fixed list by a step coprime to the
// list's length; the first names (16), positions (9) and offices (7) have lengths that do not divide each other, so no
// field follows another. The 48 names are distinct, as are the 48 salaries.
export interface Staff {
  id: string;
  name: string;
  position: string;
  office: string;
  age: number;
  start: string;
  salary: number;
}

export const FIRST = [
  "Aiko",
  "Amara",
  "Ben",
  "Carlos",
  "Chen",
  "Dana",
  "Elif",
  "Farah",
  "Ines",
  "Jonas",
  "Kofi",
  "Lena",
  "Mateo",
  "Nora",
  "Omar",
  "Priya",
];
export const LAST = [
  "Ashford",
  "Brooks",
  "Castillo",
  "Dalton",
  "Ellison",
  "Fischer",
  "Haddad",
  "Kimura",
  "Lindqvist",
  "Mensah",
  "Novak",
  "Okafor",
];
export const POSITIONS = [
  "Accountant",
  "Data Analyst",
  "Designer",
  "Marketing Lead",
  "Office Manager",
  "Product Owner",
  "Sales Manager",
  "Software Engineer",
  "Support Lead",
];
export const OFFICES = [
  "Berlin",
  "London",
  "New York",
  "Singapore",
  "Sydney",
  "Tokyo",
  "Toronto",
];

const two = (n: number): string => String(n).padStart(2, "0");

export const staff: readonly Staff[] = Array.from({ length: 48 }, (_, i) => ({
  id: `s${two(i + 1)}`,
  name: `${FIRST[(i * 5) % 16] ?? ""} ${LAST[(i * 7) % 12] ?? ""}`,
  position: POSITIONS[(i * 4) % 9] ?? "",
  office: OFFICES[(i * 3) % 7] ?? "",
  age: 22 + ((i * 17) % 43),
  start: `${String(2014 + ((i * 7) % 12))}-${two(1 + ((i * 5) % 12))}-${two(1 + ((i * 11) % 28))}`,
  salary: 48000 + ((i * 37) % 48) * 3000,
}));
