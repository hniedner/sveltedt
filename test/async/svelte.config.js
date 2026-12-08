// The Svelte config of test/async/ alone: its components compile with `experimental.async`, as an adopter's own
// compiler options may (#691). svelte-check takes the config nearest to each file, and vitest.async.config.ts loads
// this one, so both read the fixtures here as the async run compiles them
export default {
  compilerOptions: { runes: true, experimental: { async: true } },
};
