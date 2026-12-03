<script lang="ts">
  import { release, type Release } from "./release.ts";

  // The "New in this release" page (NEW-01); a test passes its own list
  const { list = release }: { list?: Release } = $props();
</script>

<main>
  <h1>New in this release</h1>
  {#each list.features as feature (feature.name)}
    <section>
      <h2>{feature.name}</h2>
      <p>{feature.sentence}</p>
      <ul>
        {#each feature.views as view (view.href)}
          <li><a href={view.href}>{view.label}</a></li>
        {/each}
      </ul>
    </section>
  {/each}
</main>
