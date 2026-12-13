// The Svelte config of the package, its tests and the site: runes only (PRD-K1, Svelte 5). The Vite plugin reads it
// (vitest.config.ts at the root; site/vite.config.ts names it), and svelte-check is pointed at it (`--config` in the
// `static` script), so every tool compiles the components the same way. `--config` also stops svelte-check from loading
// every vite.config in the repository, among them the consumer apps', whose imports are installed only there (#476).
// One folder has its own: test/async/svelte.config.js adds Svelte's experimental.async for the async unit run
// (vitest.async.config.ts, #691); tsconfig.json leaves that folder out and svelte-check checks it in its own run.
export default { compilerOptions: { runes: true } };
