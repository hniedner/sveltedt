<script lang="ts">
  // An `await` in the template: compiles only with Svelte's `experimental.async` (compile-mode.test.ts)
  const answer = Promise.resolve("compiled with async");
</script>

<p>{await answer}</p>
