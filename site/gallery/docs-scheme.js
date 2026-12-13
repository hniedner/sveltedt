// The scheme chosen in the gallery (scheme.ts keeps it in the session's storage) on a documentation page, as the root
// element's data-scheme, which docs.css honours (SITEDOC-03); "system" or no choice leaves the browser's.
// Storage a browser blocks throws: the page then shows the browser's scheme.
try {
  const scheme = sessionStorage.getItem("sveltedt-gallery-scheme");
  if (scheme === "light" || scheme === "dark")
    document.documentElement.dataset.scheme = scheme;
} catch {
  // The browser's scheme stays
}
