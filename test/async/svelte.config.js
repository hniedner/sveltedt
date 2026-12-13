// The Svelte config of test/async/ alone: its components compile with `experimental.async`, as an adopter's own
// compiler options may (#691). svelte-check checks this folder in its own run (test/async/tsconfig.json), which takes
// this file, so it reads the fixtures here as vitest.async.config.ts compiles them, with the same options written out
// there
export default {
  compilerOptions: { runes: true, experimental: { async: true } },
};
