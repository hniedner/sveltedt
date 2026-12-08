// The Svelte config of the package, its tests and the site: runes only (PRD-K1, Svelte 5). The Vite plugin reads it
// (vitest.config.ts at the root; site/vite.config.ts names it), and svelte-check takes the config nearest to each file,
// so every tool compiles the components the same way. One folder has its own: test/async/svelte.config.js adds Svelte's
// experimental.async for the async unit run (vitest.async.config.ts, #691).
export default { compilerOptions: { runes: true } };
