<script lang="ts">
  import type { DataTableSearchOption } from "../types.js";
  import Choice from "./Choice.svelte";

  type Props = {
    options: readonly DataTableSearchOption[];
    // The setting each select shows: every option's id with one of its choices
    settings: Readonly<Record<string, string>>;
    // Gets the whole next record; the table's input check refuses options without it
    onsettings: ((next: Readonly<Record<string, string>>) => void) | undefined;
  };
  const { options, settings, onsettings }: Props = $props();
  // Ties each label to its select, unique per table on the page
  const id = $props.id();
</script>

<!-- The global search's options, each a select named by its visible label (#1737) -->
{#each options as option, i (option.id)}
  <label for="{id}-{i}">{option.label}</label>
  <Choice
    id="{id}-{i}"
    value={settings[option.id]}
    choices={option.choices}
    onchoose={(value: string) =>
      onsettings?.({ ...settings, [option.id]: value })}
  />
{/each}
