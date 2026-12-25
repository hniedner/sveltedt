<script lang="ts">
  // The local-rows guide's page of one user: with `perUser`, a `{#key}` block makes the part with the table anew for
  // another user, as the guide says; without it the same source stays
  import type { ComponentProps } from "svelte";
  import UserRows from "./UserRows.svelte";

  const {
    user,
    perUser,
    rows,
  }: { user: string; perUser: boolean } & ComponentProps<typeof UserRows> =
    $props();
</script>

{#key perUser ? user : ""}
  <UserRows {rows} />
{/key}
