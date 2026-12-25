<script lang="ts">
  import type { ComponentProps } from "svelte";
  import AddressPage from "../url-query/+page.svelte";

  const props: ComponentProps<typeof AddressPage> = $props();
</script>

<AddressPage {...props} />
