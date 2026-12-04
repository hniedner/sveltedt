<script lang="ts">
  import type { Snippet } from "svelte";
  import "bootstrap/dist/css/bootstrap.min.css";
  import "@coding_doc/sveltedt/styles.css";
  import "../app.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
