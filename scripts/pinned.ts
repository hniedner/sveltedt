// What the gate scripts share: the exit codes of every check (G1) and the binary to run for a tool.

export const PASS = 0,
  FINDING = 1,
  USAGE = 2,
  CANNOT = 3;

/** The binary to run for `name`: the test seam `<NAME>_BIN` when it is set and not empty, else `name` on PATH. */
export const binaryOf = (name: string): string =>
  process.env[`${name.toUpperCase()}_BIN`] || name;
