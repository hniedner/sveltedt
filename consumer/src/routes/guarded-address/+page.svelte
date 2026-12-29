<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { beforeNavigate, goto } from "$app/navigation";
  import AddressPage from "../url-query/+page.svelte";

  const props: ComponentProps<typeof AddressPage> = $props();

  let unsaved = $state(false);

  // A guard for unsaved work asks only where the reader would leave the page: the table's own changes of the address
  // are shallow, and cancelled they would leave the address behind the table
  beforeNavigate((navigation) => {
    if (unsaved && !navigation.shallow) navigation.cancel();
  });
</script>

<label><input type="checkbox" bind:checked={unsaved} /> Unsaved work</label>
<!-- As an application shows a record's own address while its dialog is open over the list -->
<button type="button" onclick={() => void goto("/status", { shallow: true })}>
  Show a record
</button>
<AddressPage {...props} />
