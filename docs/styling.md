# Styling guide

SvelteDT ships one stylesheet, `@hniedner/sveltedt/styles.css`. It reads the tokens below and works without any of them:
each has a fallback.

## Tokens

Set a token on any ancestor of the table and the pager (or on `:root`) to change what it paints.

| Token                     | Paints                                                                                                           | Fallback     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| `--sdt-border`            | the divider between two data rows                                                                                | `GrayText`   |
| `--sdt-progress`          | the progress indicator's bar                                                                                     | `CanvasText` |
| `--sdt-control-border`    | the border of the buttons and fields of the table and the pager (not the sort buttons), and of the filter dialog | `CanvasText` |
| `--sdt-control-disabled`  | the text and border of the pager's step buttons that cannot move                                                 | `GrayText`   |
| `--sdt-dialog-background` | the filter dialog's background                                                                                   | `Canvas`     |
| `--sdt-dialog-text`       | the filter dialog's text                                                                                         | `CanvasText` |

The progress bar's default is the system text colour (`CanvasText`); a brand colour set on `--sdt-progress` should keep
3:1 against the background (WCAG 1.4.11), as should one set on `--sdt-control-border`.

Set the two dialog tokens together: a dark background with the fallback text colour, which is dark under a light
`color-scheme`, is unreadable.

The region's focus indicator is the browser's own focus ring: it has no token, and an application rule that removes
outlines removes it.

## Example token set

[`site/src/example-tokens.css`](../site/src/example-tokens.css) gives every token above a value, in a light and a dark
set; the test site uses it. Copy the file into your application, change the values, and set `data-theme="light"` or
`data-theme="dark"` on the page's root element or on any ancestor of the table. The package's stylesheet defines no
token itself, so a token your application leaves out takes its fallback.

## Classes

Seven classes are public, and removing one or moving it to another element is a breaking change: `sdt` (the
component's root element), `sdt-table`, `sdt-head-row`, `sdt-th`, `sdt-row`, `sdt-cell` and `sdt-pager` (the pager's
`nav`). For state, select on these attributes instead: `aria-sort` on the lead sorted header, `aria-busy` on the table
while it loads, and `aria-current="page"` on the pager's current page. Every other `sdt-*` class is internal and can
change in any release.

The stylesheet's selectors have one class at most, so a rule of a public class and an element beats them in any load
order. Restyle the controls that way:

| Controls                                                                 | Selector                                   |
| ------------------------------------------------------------------------ | ------------------------------------------ |
| the sort buttons and the filter buttons in the header                    | `.sdt-th button`                           |
| the filter badges, "Clear column filters", "Reset table" and "Try again" | `.sdt > button`                            |
| the search field and the filter dialogs' text and find fields            | `.sdt input[type="search"]`                |
| the pager's buttons and its page-size select                             | `.sdt-pager button`, `.sdt-pager select`   |
| the filter dialogs and their option labels                               | `.sdt-th [role="dialog"]`, `.sdt-th label` |

These selectors also reach controls of your own: `.sdt button` every button of your snippets inside the table, and
`.sdt > button` and `.sdt input[type="search"]` those your `heading`, `actions`, `criteria` and `panels` snippets put
directly in the table's root, and `.sdt-th label` every label of your own header content. Give such a control a class of your own and a more specific rule. "Cancel" has no such
selector yet.

## Filter dialog placement

A filter dialog opens under its button, or above it near the bottom of the window, and centred in the window when it
is too tall for either. This uses CSS anchor positioning (Chrome 133, Firefox 147, Safari 26); an older browser shows
the dialog centred in the window. Two limits: Chrome 129 to 132 recognise anchor positioning but not the dialog's link
to its button, so the dialog can open away from its button there; and Firefox keeps the dialog's place when the table
is scrolled sideways under the open dialog, so it can move past the window's edge.

## Reordering the parts

Reordering the table's parts with CSS (flex or grid `order`, grid placement) separates what is seen from the focus
and reading order (WCAG 1.3.2, 2.4.3) and is not supported. Spacing and alignment through the public classes are.
