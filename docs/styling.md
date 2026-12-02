# Styling guide

SvelteDT ships one stylesheet, `@hniedner/sveltedt/styles.css`. It reads the tokens below and works without any of them:
each has a fallback.

## Tokens

Set a token on any ancestor of the table (or on `:root`) to change what it paints.

| Token            | Paints                            | Fallback     |
| ---------------- | --------------------------------- | ------------ |
| `--sdt-border`   | the divider between two data rows | `GrayText`   |
| `--sdt-progress` | the progress indicator's bar      | `CanvasText` |

The progress bar's default is the system text colour (`CanvasText`); a brand colour set on `--sdt-progress` should keep
3:1 against the background (WCAG 1.4.11).

The region's focus indicator is the browser's own focus ring: it has no token, and an application rule that removes
outlines removes it.

## Example token set

[`site/src/example-tokens.css`](../site/src/example-tokens.css) gives every token above a value, in a light and a dark
set; the test site uses it. Copy the file into your application, change the values, and set `data-theme="light"` or
`data-theme="dark"` on the page's root element or on any ancestor of the table. The package's stylesheet defines no
token itself, so a token your application leaves out takes its fallback.
