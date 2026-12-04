<script lang="ts">
  import type { Snippet } from "svelte";
  import "@coding_doc/sveltedt/styles.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
