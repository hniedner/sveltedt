## What changed for adopters

- Large pages under Svelte's `experimental.async`: when `rows` changes to more than 250 rows the table has not drawn, it draws the first 250 at once and adds the rest in parts of 250, one after each frame, as it does without the option. Until now, a table compiled with `compilerOptions.experimental.async` on drew every new row and then removed all but the first 250 again in the same update, the long update the parts are there to avoid. An application's own compiler options apply to this package's components, and SvelteKit's remote functions need that option. Under async, Svelte updates `{#each}` blocks before `$effect.pre`; the table now works out the first part from the given rows themselves, whichever order Svelte runs them in. A mount, and a table rendered on the server, behave as before.

## Upgrade impact

Not breaking. A table compiled without `experimental.async` draws the same rows at the same steps as before.

## Security

None.
