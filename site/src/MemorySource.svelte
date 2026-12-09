<script lang="ts">
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import type { Person } from "./dataset.ts";
  import { hold, KEYS, onerror, rows } from "./memory-page.ts";

  // The local data source of PRD-P4's memory page (memory-page.ts), created as this component initialises, as an
  // application creates it, and held by the page
  hold(
    createLocalSource<Person>({
      rows: () => rows,
      columns: Object.fromEntries(KEYS.map((key) => [key, {}])),
      locale: "en",
      query: { limit: 1000 },
      onerror,
    }),
  );
</script>
