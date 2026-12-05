# A button that opens a panel

The table keeps no open state for its `panels` snippet and moves no focus for it: the application does both. The test
site's panels page (`/panels.html`, its source in [site/src/PanelsPage.svelte](../../site/src/PanelsPage.svelte)) shows
one way, proved by keyboard in Chromium, Firefox and WebKit (`spec/site.md`, section 9):

- the button in the `actions` snippet is a plain `<button type="button">` with `aria-expanded` (`"true"` while the
  panel shows) and `aria-controls` naming the panel's `id`, as the WAI-ARIA disclosure pattern describes; Enter and
  Space press it, and focus stays on it;
- the panel in the `panels` snippet is a block element, so it takes the table's width, and it stays in the document
  with the `hidden` attribute while closed, so `aria-controls` always names an element;
- a control inside the panel that closes it moves focus back to the button: without it, focus does not return to the
  button, and where it goes differs by browser.
