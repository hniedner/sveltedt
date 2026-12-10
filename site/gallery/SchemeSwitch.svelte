<script lang="ts">
  // The scheme switch of the gallery's frame (spec/site.md, section 14): a select that sets the page's scheme
  import { applyScheme, storedScheme, type Scheme } from "./scheme.ts";

  let scheme = $state<Scheme>(storedScheme());
</script>

<p>
  <label>
    Colour scheme
    <select
      class="scheme-select"
      value={scheme}
      onchange={(event) => {
        scheme = event.currentTarget.value as Scheme;
        applyScheme(scheme);
      }}
    >
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>
</p>
