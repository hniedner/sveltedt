# Styling guide

SvelteDT ships one stylesheet, `@hniedner/sveltedt/styles.css`. It reads the tokens below and works without any of them:
each has a fallback.

## Tokens

Set a token on any ancestor of the table and the pager (or on `:root`) to change what it paints.

| Token                  | Paints                                                                                 | Fallback     |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------ |
| `--sdt-border`         | the divider between two data rows                                                      | `GrayText`   |
| `--sdt-progress`       | the progress indicator's bar                                                           | `CanvasText` |
| `--sdt-control-border` | the border of the buttons and fields of the table and the pager (not the sort buttons) | `CanvasText` |

The progress bar's default is the system text colour (`CanvasText`); a brand colour set on `--sdt-progress` should keep
3:1 against the background (WCAG 1.4.11), as should one set on `--sdt-control-border`.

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

| Controls                                                                 | Selector                                 |
| ------------------------------------------------------------------------ | ---------------------------------------- |
| the sort buttons and the filter buttons in the header                    | `.sdt-th button`                         |
| the filter badges, "Clear column filters", "Reset table" and "Try again" | `.sdt > button`                          |
| the search field and the filter dialogs' text and find fields            | `.sdt input[type="search"]`              |
| the pager's buttons and its page-size select                             | `.sdt-pager button`, `.sdt-pager select` |

These selectors also reach controls of your own: `.sdt button` every button of your snippets inside the table, and
`.sdt > button` and `.sdt input[type="search"]` those your `heading`, `actions`, `criteria` and `panels` snippets put
directly in the table's root. Give such a control a class of your own and a more specific rule. "Cancel" has no such
selector yet.
