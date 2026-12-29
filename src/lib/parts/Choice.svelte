<script lang="ts">
  import { keepFormOnEnter } from "./popover.svelte.js";

  type Props = {
    id?: string;
    // The value shown, one of the choices'
    value: string;
    choices: readonly Readonly<{ value: string; label: string }>[];
    onchoose: (value: string) => void;
  };
  const { id, value, choices, onchoose }: Props = $props();

  let select: HTMLSelectElement;
  // `selected` below is what the server's HTML shows; the browser no longer follows it once a choice was made. Written
  // here rather than as the select's `value` in the markup, for which Svelte ships 0.4 kB of its own
  $effect(() => {
    select.value = value;
  });
  // The select shows `value` again until another is given, so a choice the application ignores or refuses shows
  // nothing it did not apply (PAGE-22, #1737)
  function choose(): void {
    const chosen = select.value;
    select.value = value;
    onchoose(chosen);
  }
</script>

<select
  bind:this={select}
  {id}
  class="sdt-field"
  onchange={choose}
  onkeydown={(event) => keepFormOnEnter(event)}
>
  {#each choices as choice (choice.value)}
    <option value={choice.value} selected={choice.value === value}>
      {choice.label}
    </option>
  {/each}
</select>
