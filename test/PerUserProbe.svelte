<script lang="ts">
  // The connection guide's page of one user: with `perUser`, a `{#key}` block makes the part with the table anew for
  // another user, as the guide says; without it the same helper stays
  import type { ConnectionOptions } from "../src/lib/connection/index.ts";
  import ConnectionProbe from "./ConnectionProbe.svelte";

  const {
    user,
    options,
    perUser,
  }: { user: string; options: ConnectionOptions; perUser: boolean } = $props();
</script>

{#key perUser ? user : ""}
  <ConnectionProbe {options} onconnect={() => {}} />
{/key}
