## What changed for adopters

- Focus hand-offs under Svelte's `experimental.async`: when "Cancel" or "Try again" goes while it has focus, focus moves to the `table` element, and when `expanded` closes a detail row while focus is inside it, focus moves to that row's details button. Until now, a table compiled with `compilerOptions.experimental.async` on left focus on the page body in all three cases. An application's own compiler options apply to this package's components, and SvelteKit's remote functions need that option. Under async, Svelte updates `{#if}` and `{#each}` blocks before `$effect.pre`, so the element was gone before focus moved. The table now hands focus over before it lets the change remove the element, whichever order Svelte runs them in. Without the option nothing changes.

## Upgrade impact

Not breaking. A table compiled without `experimental.async` behaves as before. One limit stays, in both compiles: a detail row whose row moves in the same change (another row now before it) still loses focus to the page body.

## Security

None.
