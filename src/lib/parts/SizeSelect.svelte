<script lang="ts">
  import type { PageSizeMessages } from "../types.js";
  import Choice from "./Choice.svelte";

  type Props = {
    // Checked by the pager, or by `PageSize` on its own
    limit: number;
    sizes: readonly number[] | null | undefined;
    onsize: ((size: number) => void) | undefined;
    words: Pick<PageSizeMessages, "sizeLabel" | "sizeOption">;
  };
  const { limit, sizes, onsize, words }: Props = $props();
</script>

<!-- sdt-size is internal: the stylesheet puts this label at the start of the line above the table (THEME-60) -->
{#if sizes?.length}
  <label class="sdt-size">
    {words.sizeLabel}
    <Choice
      value={String(limit)}
      choices={sizes.map((size) => ({
        value: String(size),
        label: words.sizeOption(size),
      }))}
      onchoose={(size: string) =>
        // Stryker disable next-line OptionalChaining: unreachable, sizes without a handler are a fault
        onsize?.(Number(size))}
    />
  </label>
{/if}
