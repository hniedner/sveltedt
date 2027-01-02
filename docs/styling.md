# Styling guide

SvelteDT ships one stylesheet, `@coding_doc/sveltedt/styles.css`. It reads the tokens below and works without any of them:
each has a fallback.

## Import

In an application without Tailwind, import the stylesheet once, for example in the root layout,
`src/routes/+layout.svelte`:

<!-- quick start: consumer/plain/src/routes/+layout.svelte -->

```svelte
<script lang="ts">
  import type { Snippet } from "svelte";
  import "@coding_doc/sveltedt/styles.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
```

Import it after any framework or reset and before your own rules: a single-class rule of yours then ties with the
stylesheet's and wins by coming later (loaded before the stylesheet, it loses), and a rule of a class and an element
wins in any order (see "Classes").

Svelte scopes a component's `<style>` block to the elements that component renders, and the table's cells are not
among them. A rule there for a class you give the table, such as a column's `class`, reaches no cell, and Svelte drops
it from the build; write it as `:global(.your-class)`.

Beside Bootstrap 5.3, for example, import Bootstrap's CSS first, then the stylesheet, then your own CSS:

<!-- quick start: consumer/bootstrap/src/routes/+layout.svelte -->

```svelte
<script lang="ts">
  import type { Snippet } from "svelte";
  import "bootstrap/dist/css/bootstrap.min.css";
  import "@coding_doc/sveltedt/styles.css";
  import "../app.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
```

In a Tailwind 4 application, import it into the components layer of your main CSS file, after Tailwind:

<!-- quick start: consumer/src/app.css -->

```css
@import "tailwindcss";
@import "@coding_doc/sveltedt/styles.css" layer(components);
```

Inside that layer the stylesheet loses to Tailwind's utilities and to any unlayered CSS, yours or a third party's.

Two cases show what that means for a table, with the typography plugin added to your main CSS file (`@plugin "@tailwindcss/typography";`). An unlayered rule of your own, such as `th { text-align: left }`, wins over the
stylesheet, and over the typography plugin's rules too. The plugin's `prose` rules sit in the utilities layer, above the
components layer, so a table inside `<div class="prose">` takes the plugin's cell padding and header weight instead of the
stylesheet's. To keep the table's own look inside prose content, put it in a `not-prose` block:
`<div class="prose"> ... <div class="not-prose"><DataTable ... /></div> </div>`.

Tailwind writes a rule only for a class name it finds, whole, in a file its build scans. A utility you give the table
as a hook class (a column's `class` or `headerClass`, `rowClass` or `cellClass`) must be written out as a complete
literal: `row.overdue ? "bg-amber-200" : undefined` gets its rule, while a name put together at run time, such as
`` `bg-${tone}-100` ``, gets none, and the class does nothing. A name that is in no scanned file, such as one your data
picks, is forced with `@source inline(...)` in your main CSS file: `@source inline("bg-lime-300");` (Tailwind's
[detecting classes in source files](https://tailwindcss.com/docs/detecting-classes-in-source-files)).

If your application's own CSS sits in cascade layers, import the stylesheet into a layer declared before yours (the
Tailwind import above does this with the components layer): `@layer reset, sdt, app;` first, then
`@import "@coding_doc/sveltedt/styles.css" layer(sdt);`. A rule in a later layer then wins over the stylesheet in any
load order, a single class included, and so does an unlayered rule of yours. Imported without a layer, the stylesheet
wins over every rule of yours that sits in a layer, whatever its selector.

## Tokens

Set a token on any ancestor of the table and the pager (or on `:root`) to change what it paints.

| Token                               | Paints                                                                                                                                                                                                                                                                                                                                                                                                                                             | Fallback                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `--sdt-surface`                     | the body rows' surface, a message row's included; also the focused skip link's, the sticky header row's and the header and footer rows' of a table with sticky columns                                                                                                                                                                                                                                                                             | `Canvas`                                                      |
| `--sdt-text`                        | the text on each of those surfaces, set with `--sdt-surface`, and a column drag's drop line                                                                                                                                                                                                                                                                                                                                                        | `CanvasText`                                                  |
| `--sdt-stripe`                      | the surface of every other data row, from the first, with `striped`                                                                                                                                                                                                                                                                                                                                                                                | `color-mix(in srgb, CanvasText 4%, Canvas)`                   |
| `--sdt-hover`                       | the surface of the data row under the pointer, with `hover`, and of the row `pointedRow` names                                                                                                                                                                                                                                                                                                                                                     | `color-mix(in srgb, CanvasText 8%, Canvas)`                   |
| `--sdt-sorted-1`                    | the body cells of the lead sorted column, with `orderColumn`                                                                                                                                                                                                                                                                                                                                                                                       | `color-mix(in srgb, CanvasText 7%, Canvas)`                   |
| `--sdt-sorted-2`                    | the body cells of the second sorted column, with `orderColumn`                                                                                                                                                                                                                                                                                                                                                                                     | `color-mix(in srgb, CanvasText 6.5%, Canvas)`                 |
| `--sdt-sorted-3`                    | the body cells of the third and every later sorted column, with `orderColumn`                                                                                                                                                                                                                                                                                                                                                                      | `color-mix(in srgb, CanvasText 6%, Canvas)`                   |
| `--sdt-selected`                    | the surface of a selected data row                                                                                                                                                                                                                                                                                                                                                                                                                 | `color-mix(in srgb, CanvasText 10%, Canvas)`                  |
| `--sdt-selected-text`               | the text of a selected data row, set with `--sdt-selected`                                                                                                                                                                                                                                                                                                                                                                                         | `CanvasText`                                                  |
| `--sdt-border`                      | the divider between two body rows, a row and its open detail row too, and the cell borders                                                                                                                                                                                                                                                                                                                                                         | `color-mix(in srgb, CanvasText 15%, Canvas)`                  |
| `--sdt-header-border`               | the rule below the header cells and below the last body row                                                                                                                                                                                                                                                                                                                                                                                        | `color-mix(in srgb, CanvasText 30%, Canvas)`                  |
| `--sdt-focus`                       | the focus ring of the component's controls, the region, the table and a row                                                                                                                                                                                                                                                                                                                                                                        | `--sdt-text`, else `CanvasText`                               |
| `--sdt-progress`                    | the progress indicator's bar                                                                                                                                                                                                                                                                                                                                                                                                                       | `CanvasText`                                                  |
| `--sdt-control-border`              | the border of the buttons and fields of the table and the pager (not the sort buttons; of the filter and chooser icon buttons only under the pointer, on focus and while open; of the pager's buttons only the current page's and the hovered one), and of the filter dialogs and the column chooser                                                                                                                                               | `color-mix(in srgb, CanvasText 55%, Canvas)`                  |
| `--sdt-control-muted`               | the controls' muted marks: the search box's placeholder text, a sort mark's muted triangles, and, until in use, a column's grip, separator and drag frame and the column chooser's glyphs; it needs 4.5:1 against the page (the placeholder is text) and 3:1 against the surface and the dialog's background; wherever it is unset, `--sdt-control-border` paints them, so set it, and the borders alone can go quieter, down to the 3:1 they need | `--sdt-control-border`                                        |
| `--sdt-control-disabled`            | the text of the pager's step buttons that cannot move, the glyph, at half opacity, of the column chooser's move buttons that cannot move and of its width buttons at a bound, and the label of its box that cannot be cleared (the last shown column's)                                                                                                                                                                                            | `GrayText`                                                    |
| `--sdt-button-background`           | the surface of the table's buttons in its root (the line above the region, and "Try again") and of the pager's current page                                                                                                                                                                                                                                                                                                                        | `color-mix(in srgb, CanvasText 5%, Canvas)`                   |
| `--sdt-button-text`                 | the text of the table's buttons in its root and of the pager's current page, set with `--sdt-button-background`                                                                                                                                                                                                                                                                                                                                    | `CanvasText`                                                  |
| `--sdt-dialog-background`           | the filter dialogs' and the column chooser's background                                                                                                                                                                                                                                                                                                                                                                                            | `Canvas`                                                      |
| `--sdt-dialog-text`                 | the filter dialogs' and the column chooser's text                                                                                                                                                                                                                                                                                                                                                                                                  | `CanvasText`                                                  |
| `--sdt-dialog-shadow`               | the colour of the shadow below the filter dialogs and the column chooser                                                                                                                                                                                                                                                                                                                                                                           | `color-mix(in srgb, CanvasText 18%, transparent)`             |
| `--sdt-body-font-size`              | the body cells' font size                                                                                                                                                                                                                                                                                                                                                                                                                          | `inherit` (the container's)                                   |
| `--sdt-header-font-size`            | the header cells' font size, their filter dialogs' included                                                                                                                                                                                                                                                                                                                                                                                        | `inherit` (the container's)                                   |
| `--sdt-cell-padding-inline`         | the inline padding of the header, body and footer cells                                                                                                                                                                                                                                                                                                                                                                                            | `0.625rem`                                                    |
| `--sdt-cell-padding-block`          | the block padding of the header, body and footer cells                                                                                                                                                                                                                                                                                                                                                                                             | `0.5rem` on body and footer cells, `0.625rem` on header cells |
| `--sdt-compact-cell-padding-inline` | the inline padding of the header, body and footer cells with `density 'compact'`                                                                                                                                                                                                                                                                                                                                                                   | `0.25rem`                                                     |
| `--sdt-compact-cell-padding-block`  | the block padding of the header, body and footer cells with `density 'compact'`                                                                                                                                                                                                                                                                                                                                                                    | `0.25rem`                                                     |
| `--sdt-row-min-height`              | the body cells' minimum height (their `height`; taller content still grows the row)                                                                                                                                                                                                                                                                                                                                                                | `0`                                                           |
| `--sdt-radius`                      | the corner radius of the region, the buttons and the fields                                                                                                                                                                                                                                                                                                                                                                                        | `0` on the region, `0.25rem` on buttons and fields            |
| `--sdt-sort-mark-size`              | the sort mark's width; each triangle is 5/8 of it tall                                                                                                                                                                                                                                                                                                                                                                                             | `0.5rem`                                                      |
| `--sdt-header-align`                | the header cells' vertical alignment (a `vertical-align` keyword)                                                                                                                                                                                                                                                                                                                                                                                  | `inherit` (the row's; `middle` by default)                    |
| `--sdt-input-padding-inline`        | the inline padding of the fields (the search box, the search options, the filter fields and the page-size select)                                                                                                                                                                                                                                                                                                                                  | `0.625rem`                                                    |

Each colour token's fallback is a CSS system colour, a mix of system colours (or of one with `transparent`), or
another token that ends in one, which takes the page's `color-scheme` (set
`color-scheme: light dark` to follow the user's light or dark preference) and the user's forced-colours palette, so the
table is readable with no token set. The progress bar's default is the system text colour (`CanvasText`).

Set the two dialog tokens together, the two button tokens, `--sdt-selected-text` with `--sdt-selected`, and
`--sdt-text` with the surface, the stripe, the hover surface and the three sorted-column surfaces: a dark background
with the fallback text colour, which is dark under a light `color-scheme`, is unreadable. A bare name is
the body rows'; a part's token starts with the part's name (`--sdt-dialog-text`).

The body rows paint their own surface. On a page that is dark by its own colours, without `color-scheme: dark`, the
fallbacks are light, so the body shows as a light block with dark text: set `color-scheme: dark` on the page, or the
row tokens.

The size tokens take any length; their fallbacks are in `rem`, so the table follows the user's font size, and the
font sizes inherit, so the table takes its container's. `density 'compact'` swaps the cell padding pair for the compact
pair and changes nothing else.

The component draws its own focus ring on its controls, the region, the table and a row that takes focus: a solid 2 px outline in `--sdt-focus`,
1 px outside the control (a column separator's inside its own box; the table's ring is drawn around the region, whose
cells would cover one inside the table; keep a few pixels between the region and the edge of the viewport, or of a
container that clips its overflow, or that side of the ring is cut). Without the token the ring takes `--sdt-text`, else
`CanvasText`. Set `--sdt-focus` with your other colour tokens: a page that is dark by its own colours, without
`color-scheme: dark` and without `--sdt-focus`, gets the body text's light colour as the ring, and on a light page under
the header and the toolbar that is about 1.1:1. Your own controls in the table's cells, actions and panels keep the
browser's ring; to give them the table's, reuse the token with its fallback (without it, an unset token removes their
ring):

```css
.my-cell-action:focus-visible {
  outline: 2px solid var(--sdt-focus, var(--sdt-text, CanvasText));
  outline-offset: 1px;
}
```

## Token pairs

A colour you set on a token should keep at least this contrast ratio against its background (WCAG 1.4.3 for text,
1.4.11 for the rest):

| Foreground role                                                                               | Foreground token       | Background role                | Background token          | Ratio |
| --------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------ | ------------------------- | ----- |
| body text                                                                                     | `--sdt-text`           | the surface                    | `--sdt-surface`           | 4.5   |
| body text                                                                                     | `--sdt-text`           | the stripe                     | `--sdt-stripe`            | 4.5   |
| body text                                                                                     | `--sdt-text`           | the hover surface              | `--sdt-hover`             | 4.5   |
| body text                                                                                     | `--sdt-text`           | the sorted column, rank 1      | `--sdt-sorted-1`          | 4.5   |
| body text                                                                                     | `--sdt-text`           | the sorted column, rank 2      | `--sdt-sorted-2`          | 4.5   |
| body text                                                                                     | `--sdt-text`           | the sorted column, rank 3      | `--sdt-sorted-3`          | 4.5   |
| the selected text                                                                             | `--sdt-selected-text`  | the selected surface           | `--sdt-selected`          | 4.5   |
| a checked row box's accent square (the browser's)                                             | none                   | the selected surface           | `--sdt-selected`          | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the surface                    | `--sdt-surface`           | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the stripe                     | `--sdt-stripe`            | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the hover surface              | `--sdt-hover`             | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the selected surface           | `--sdt-selected`          | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the page                       | none                      | 3     |
| the focus ring                                                                                | `--sdt-focus`          | the filter dialog's background | `--sdt-dialog-background` | 3     |
| a row box's border and its checked mark (the browser's)                                       | none                   | the surface                    | `--sdt-surface`           | 3     |
| a row box's border and its checked mark (the browser's)                                       | none                   | the stripe                     | `--sdt-stripe`            | 3     |
| a row box's border and its checked mark (the browser's)                                       | none                   | the hover surface              | `--sdt-hover`             | 3     |
| a details button's border                                                                     | `--sdt-control-border` | the surface                    | `--sdt-surface`           | 3     |
| a details button's border                                                                     | `--sdt-control-border` | the stripe                     | `--sdt-stripe`            | 3     |
| a details button's border                                                                     | `--sdt-control-border` | the hover surface              | `--sdt-hover`             | 3     |
| a details button's border                                                                     | `--sdt-control-border` | the selected surface           | `--sdt-selected`          | 3     |
| a column drag's drop line                                                                     | `--sdt-text`           | the selected surface           | `--sdt-selected`          | 3     |
| the progress indicator                                                                        | `--sdt-progress`       | the page                       | none                      | 3     |
| a column drag's drop line, over the header row                                                | `--sdt-text`           | the page                       | none                      | 3     |
| the border of a button or a field (not the sort buttons; "Cancel" and "Try again" among them) | `--sdt-control-border` | the page                       | none                      | 3     |
| a button's text, on the line above the region, "Try again" or the current page                | `--sdt-button-text`    | a button's surface             | `--sdt-button-background` | 4.5   |
| the border of such a button                                                                   | `--sdt-control-border` | a button's surface             | `--sdt-button-background` | 3     |
| the filter dialog's text                                                                      | `--sdt-dialog-text`    | the filter dialog's background | `--sdt-dialog-background` | 4.5   |
| the filter dialog's border                                                                    | `--sdt-control-border` | the filter dialog's background | `--sdt-dialog-background` | 3     |
| the search box's placeholder text                                                             | `--sdt-control-muted`  | the page                       | none                      | 4.5   |
| a column chooser's glyph at rest                                                              | `--sdt-control-muted`  | the filter dialog's background | `--sdt-dialog-background` | 3     |
| a sort mark's muted triangle, a grip or a column separator at rest, or a drag's frame         | `--sdt-control-muted`  | the page                       | none                      | 3     |
| a sort mark's muted triangle, a grip or a column separator at rest, or a drag's frame         | `--sdt-control-muted`  | the surface                    | `--sdt-surface`           | 3     |
| a filter button's border under the pointer, on focus or while its dialog is open (sticky)     | `--sdt-control-border` | the surface                    | `--sdt-surface`           | 3     |

The table paints its body rows and its buttons. Everything else, the progress indicator and the controls outside the
table among it, stands on the page: your page's background (`Canvas` unless you set one), so check those pairs against
it. Where `--sdt-control-muted` is not set, `--sdt-control-border` paints the muted marks too, the search box's
placeholder text among them, so it then needs 4.5:1 against the page, not the border's 3:1.

The header row paints no surface of its own: its marks and the filter buttons' borders stand on the page, and on the
surface under a sticky header or sticky columns. Where your page paints a surface on the header row (two of the
gallery's examples do), check the muted marks against that surface too, at 3:1. The third sorted column's surface is
also every later one's.

## Variants

Two props change the body rows' look, each `true` by default, as DataTables' `display` class:

- `striped`: every other data row, from the first, shows `--sdt-stripe`. The count starts on each page; the empty
  and the stopped message are not counted, nor is an open detail row, so the rows after it keep their stripes.
- `hover`: the data row under the pointer shows `--sdt-hover`, only where the device can hover (not on a touch
  screen).

Pass `false` to turn one off; `null` or leaving it out keeps the default.

`pointedRow` names one row to draw with the hover surface, for a record pointed at in a second view. It shows with
`hover` off and on a touch screen too.

`cellBorders`, `false` by default as in DataTables, draws a border in `--sdt-border` on each side a header or body
cell shares with another cell: between the columns, beside the dividers between rows and the rule below the header.
Pass `true` to turn it on. Cell borders are decoration and are not held to a contrast ratio.

`orderColumn`, `false` by default, paints the body cells of each sorted column by its rank in the order:
`--sdt-sorted-1` for the lead column, `--sdt-sorted-2` for the second, `--sdt-sorted-3` for the third and later; a
hidden column keeps its place in the order. The header cells are not painted.

A selected row shows `--sdt-selected` with its text in `--sdt-selected-text`, with no prop. Each body cell shows one
opaque surface, the first that applies of: the selected surface, the hover surface, the sorted-column surface, the
stripe and the surface. So a sorted column shows no stripe, and the row under the pointer and a selected row show no
sorted column. The sorted-column fallbacks lie between the stripe's and the hover surface's, so the pointer never
weakens a sorted cell's tint (in a dark scheme the stronger tint is the lighter one); keep that order when you set
the tokens.

## Example token set

[`site/src/example-tokens.css`](../site/src/example-tokens.css) gives every token above a value, in a light and a dark
set; the test site uses it. Copy the file into your application, change the values, and set `data-theme="light"` or
`data-theme="dark"` on the page's root element or on any ancestor of the table. The package's stylesheet defines no
token itself, so a token your application leaves out takes its fallback.

## Classes

Ten classes are public, and removing one or moving it to another element is a breaking change: `sdt` (the
component's root element), `sdt-above` (with `stickyHeader="region"` only: the element that holds what stands above the
region), `sdt-table`, `sdt-head-row`, `sdt-th`, `sdt-row`, `sdt-cell`, `sdt-pager` (the pager's
`nav`), `sdt-control` (the header and body cells of the selection column and the details column) and `sdt-box` (the
label around each row's selection box and around the header box). For state, select on these attributes instead: `aria-sort` on the lead sorted header, `aria-busy` on the table
while it loads, and `aria-current="page"` on the pager's current page. Every other `sdt-*` class is internal and can
change in any release.

The stylesheet's selectors have one class at most, so a rule of a public class and an element beats them in any load
order. Restyle the controls that way:

| Controls                                                                            | Selector                                       |
| ----------------------------------------------------------------------------------- | ---------------------------------------------- |
| the sort buttons and the filter buttons in the header                               | `.sdt-th button`                               |
| the filter badges, "Clear column filters", "Reset table", "Try again" and "Columns" | `:is(.sdt, .sdt-above) > button`               |
| the search field and the filter dialogs' text and find fields                       | `.sdt input[type="search"]`                    |
| the search options' selects, beside the search field                                | `:is(.sdt, .sdt-above) > div > label + select` |
| the pager's buttons and its page-size select                                        | `.sdt-pager button`, `.sdt-pager select`       |
| `PageSize`'s select, placed in the table's `actions`                                | `:is(.sdt, .sdt-above) > label select`         |
| the filter dialogs and their option labels                                          | `.sdt-th [role="dialog"]`, `.sdt-th label`     |

With `stickyHeader="region"` the controls above the region lie in `sdt-above`, not directly in the root, so a rule on
`.sdt > button` alone reaches only "Try again" there; the selectors with `:is` hold in every layout.

The page-size select has a fixed height (the line, the padding and the border, or 24 px: WebKit ignores a minimum
height on a select). A rule that gives it more padding or a thicker border sets `block-size: auto` too, or the text is
squeezed.

Four of these selectors also reach controls of your own: the one for the search options reaches a select beside its
`label` in a `div` that your snippet puts directly in the table's root, the one for `PageSize`'s select reaches a select
your snippet puts in a `label` directly in the table's root, `.sdt input[type="search"]` reaches a search field at any
depth in the table, a cell snippet's included, and the one for the badges reaches a button your `heading`, `actions`,
`criteria` or `panels` snippet puts directly in the table's root. No selector above reaches a button in a cell snippet,
and a header holds only the column's `label` text. Give such a control a class of your own and a more specific rule.
"Cancel" has no such selector yet.

## Column classes and alignment

A column's `class` adds its classes, as given, to the column's header cell, to each of its body cells and to its footer
cell, beside the table's own; `headerClass` adds classes to the header cell only, after `class`. A column's `align`,
`"start"` (the default), `"center"` or `"end"`, sets the inline alignment of its header cell, body cells and footer
cell; `"start"` and `"end"` follow the text direction. With `Order` the type of your
rows, `total` a number in it:

```ts
const columns: DataTableColumn<Order>[] = [
  { id: "name", label: "Name", value: ({ row }) => row.name },
  {
    id: "total",
    label: "Total",
    value: ({ row }) => row.total.toFixed(2),
    class: "num",
    align: "end",
  },
];
```

A rule for such a class follows the load-order rule under "Import".

## Footer row

While a shown column has a `footer`, the table ends with a footer row: a `tfoot` holding one `td` per column, bold, with
the body cells' padding. It has no public class; select it through the table's own class, `.sdt-table > tfoot`, and its
cells as `.sdt-table > tfoot td`. Such a rule beats the stylesheet's in any load order. A column's `class` reaches its
footer cell too, so a rule for that class styles the column's footer with its body cells.

## Row header cells

A column with `rowHeader: true` renders its body cells as `th scope="row"`, so a screen reader names the row by that
cell as it moves across the row. They keep a body cell's hooks and look: `sdt-cell`, the column's `class`, `cellClass`
and `align`, never `sdt-th`, and the stylesheet undoes the browser's bold, centred `th`. `.sdt-row > .sdt-cell`
selects every body cell, row headers included; `.sdt-row > th` selects the row headers alone. More than one column may
be a row header. Give the row header the text that `selection.name` and `detailName` use for the row, so the row has
one name wherever it is read.

## Row and cell classes

`rowClass({ row })` gives classes for a body row's `tr`, and `cellClass({ row, column })` for a body cell (`td`, or `th`
for a row header), after the column's `class`; `column` is the column definition, the same object a `cell` snippet
gets. Each returns a string of classes, or `undefined` or `null` for none, and the table's own classes stay. The table
calls them again when a row is a new object or reactive state they read changes, so a row whose data changed is passed
as a new object.

```ts
const rowClass = ({ row }: { row: Order }) =>
  row.overdue ? "overdue" : undefined;
const cellClass = ({
  row,
  column,
}: {
  row: Order;
  column: DataTableColumn<Order>;
}) => (column.id === "total" && row.total < 0 ? "negative" : undefined);
```

A background your row class sets reaches the row's cells, and replaces the stripe, the hover and the selected surface
on that row (a selected row then shows its state by its box alone). It does not reach a cell of a sorted column with
`orderColumn`, which keeps its sorted-column surface; a cell class of yours wins over both.
Make it opaque (a translucent one will show what lies under a sticky cell), and set the text colour with it if it
needs one. With Tailwind, import the stylesheet in the components layer (see "Import"), so the utility wins.

A hook class can set tokens instead of properties, and that is the safe route: the stylesheet sets no token, so a
token rule wins in any load order. A token set by a row class reaches the row and its cells (the surface, the stripe,
the text and the cell padding among them). One set by a cell class reaches only what the stylesheet reads on the cell
itself, such as the cell padding: the surface and text tokens are read on the row, so a cell class that sets them
changes nothing; set the cell's `background-color` and `color` instead.

Return class names your application picks, as above, not values taken from the data: a value such as a status text
lands as classes and can name any class on the page.

A hook must only read the row and state, never change them, and it runs where the table renders, on the server too.
One that is not a function shows the invalid-input alert and logs `classInvalid`. Where one throws, that row or cell goes without its class, and the console names the row's place. Anything else it returns is read as text, and nothing for null.

## Properties set inline

The table sets a few properties on its elements through the CSSOM, which a strict content-security policy allows, and
keeps them in step with its props: a sticky column's cells' `inset-inline-start` (their offset), the sticky header's
`top` (`stickyTop`, or 0 with `stickyHeader="region"`), and, while the columns are resizable, the `width` of the header cells and the table
(`columnState.widths`, and 40 px for the box and details columns). Such a value beats every rule of a class or an
element; only `!important` overrides it, and the table then no longer follows its props there. Change these through the
props, and restyle a hook class through tokens.

## Layout

The table's root (`sdt`) is a flex box that wraps. The search field and the table's buttons ("Clear filter" badges,
"Clear column filters", "Reset table", "Columns") share the line above the table, at its end, in document order, and
wrap at a narrow width; every other part takes a line of its own. What your `heading`, `actions`, `criteria` and
`panels` snippets put directly in the root follows the same rule: an `a`, `button`, `input`, `label`, `select` or
`span` joins the line above the table at its place in document order, and any other element, such as a `div` or a heading,
takes a line of its own. Wrap a snippet's controls in a `div` to give them a line of their own. Each of them is a flex
item, not part of a block flow: text placed directly in the root becomes an item of its own, and an inline element keeps
its place on the line but is laid out as a block (`display: inline` no longer applies), so content that relied on the
root's earlier block flow lays out differently. `PageSize`, the rows-per-page select on its own, is the exception:
placed first in `actions`, it starts the line above the table, where DataTables shows its length menu, and the rest
stays at the end. "Try again" sits at the
end of its line, below the table. The pager (`sdt-pager`) is a flex box too: the information at the start of its line,
the page buttons at the end.

## A table in a pane

By default the table is as long as its rows and the page scrolls. Since 1.5.0, `stickyHeader="region"` scrolls the rows
inside the table's own region instead, below its header row. Give the table's root a height, in your stylesheet:

```css
/* At most as tall as the window without what stands around the table; shorter with few rows */
@media screen and (min-width: 40rem) and (min-height: 36rem) {
  .orders .sdt {
    max-block-size: calc(100dvh - 12rem);
  }
}
```

- **The height goes on the root**, the class `sdt`, not on the region: the search field, the buttons and your snippets
  above the region take their part of it, and the region the rest. With `max-block-size` the table is as tall as its
  rows up to that height, with `block-size` it fills the height.
- **The region keeps 16rem**, or its table's height if that is less. In a smaller root it overflows the root downwards,
  over what follows the table, such as the pager. So the rules give the root a height only in a window that has room for
  it: **`min-width: 40rem` and `min-height: 36rem`** leave out a phone, where the buttons above the rows take several
  lines, and a page zoomed far in. There the table is as long as its rows and the page scrolls. Raise them if more
  stands above or around the rows, or if your stylesheet makes the root font larger than the browser's: these two count
  in the browser's own font size, the heights in yours. Give a pane that is lower than the window a condition of its
  own.
- **`@media screen`** keeps the height off paper, where the table then prints whole.
- **In a flex column with the pager**, let the root take what the pager leaves:

```css
@media screen and (min-width: 40rem) and (min-height: 36rem) {
  .pane {
    display: flex;
    flex-direction: column;
    block-size: 100%;
  }

  .pane > .sdt {
    flex: 1;
    min-block-size: 0;
  }
}
```

**A long table that is wider than its region is quicker in a pane.** Without one, Chromium paints every row of the page
again for each step of a scroll and each ticked box, also those far out of view; in a pane it paints the rows near the
view. With 1,000 rows of 15 columns, in Chromium on a processor slowed to a quarter, scrolling took 86 % less time in a
pane, ticking a box 78 % and the next page 21 %. Where the page must scroll, `stickyHeader={true}` with a sticky column
helped too: 63 % for scrolling and 75 % for ticking a box. Fewer rows on a page help with everything.

**`stickyHeader={true}` on a phone.** Chrome on Android zooms a page out as far as its widest part, and a table wider
than the screen is one there: the header and the sticky columns then stick to that wider page, out of view, as those of
a plain HTML table do. Say in your page's head that it does not zoom out below its own size, which leaves zooming in as
it was:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, minimum-scale=1"
/>
```

The pane, `stickyHeader="region"`, and a table without `stickyHeader` do not need it. Give your page's fields a font of
16 px or more too: Safari on the iPhone zooms in on a smaller one when it takes focus, and the table's fields have the
page's font.

The header sticks while it takes at most half of the region's height. A row your page brings into view with
`scrollIntoView` can end under the header: give the rows a `scroll-margin-block-start` of the header's height. Switching
between the layouts while the table is shown draws the parts around the region anew: a text typed in the search field and
not yet searched for is lost, so choose the layout once.

## Column widths

A column without a width of its own is 150 px wide while `columnState.widths` is given. A header with a sort button, a
grip and a filter button wraps in that width for all but a short label, so start with `widths` for your columns, as
`{ hidden: [], widths: { name: 260 } }` (`hidden` is required), not with `{}`, or the separators sit on different lines.

While `columnState.widths` and `oncolumnstate` are given, the table has a fixed layout (`sdt-fixed`), is as wide as its
shown columns' widths together, plus 40 px for each of the box column and the details column, which are 40 px wide, and
wraps every cell's text inside its cell, a long word included. The widths are set on the header cells and the table
through the CSSOM, which a strict content-security policy allows; before a server-rendered table hydrates, its columns
are equal at the region's width. The box and details cells drop their inline padding and centre their control, so the 34
px details button keeps room for its focus ring (3 px on each side: its width and offset); a rule that gives them inline
padding again, such as one on `.sdt-table .sdt-cell`, crowds the control out of its 40 px. Each data column's header
cell ends with a separator (`sdt-separator`), a 24 by 24 px target over the cell's end padding, after the cell's last
part; its `margin-inline-end` is the negative of the cell's inline padding token (`--sdt-cell-padding-inline`, or
`--sdt-compact-cell-padding-inline` with `density 'compact'`), so set the token, not a padding rule, to keep the
separator at the cell's edge. The separator shows the `col-resize` cursor and takes sideways touch
drags for itself (`touch-action: pan-y`), while a swipe up or down that starts on it scrolls the page; during a drag its column is drawn at the dragged width through the same CSSOM route. Two
limits: the separator shortens the line it ends by 14 px, so an end-aligned header sits 14 px (a centred one 7 px) off
its data; and Chrome and Edge 114 to 117 place it by a `dir="rtl"` around the table, not by a direction set in CSS
alone.

In the column chooser, the line an entry's "More actions" opens (`sdt-option sdt-sizes`, one entry's at a time) then
holds "Narrower" and "Wider", after "Move to start" and "Move to end" where the column is not sticky, at the dialog's
inline end, wrapping in a narrow dialog.

`sdt-control` marks the cells of both control columns and does not tell the selection column from the details column; it
is not one of the `--sdt-control-*` tokens, which are about buttons and fields. A width rule on it, such as
`td.sdt-control, th.sdt-control { inline-size: 4rem }`, sets those columns' width while the columns are not resizable;
with resizable columns the component pins both columns to its own 40 px and your rule does not move them.

`sdt-box` is the label around a selection box: `.sdt-box > input` reaches the box itself. The label is the box's pointer
target, at least 24 by 24 px, so a rule that shrinks it gives up the target size the accessibility statement claims
(WCAG 2.5.8).

**What takes the width without `widths`.** Since 1.4.1, sticky columns stick only while together, with the box and
details columns, they take at most 70 % of the width they stick in, the region's or, with `stickyHeader`, the browser
window's: past that they scroll with the others, so on a phone keep them few and narrow. A long text without a space
makes any column as wide as itself, unless its `class` lets it break ([what a cell does with any
value](guides/cells-and-filters.md#what-a-cell-does-with-any-value)).

## Filter dialog placement

A filter dialog opens under its button, or above it near the bottom of the window, and centred in the window when it is
too tall for either. The column chooser opens the same way, with its end at the end of "Columns". This uses CSS anchor
positioning (Chrome 133, Firefox 147, Safari 26); an older browser shows the dialog centred in the window. Two limits:
Chrome 129 to 132 recognise anchor positioning but not the dialog's link to its button, so the dialog can open away from
its button there; and Firefox keeps the dialog's place when the table is scrolled sideways under the open dialog, so it
can move past the window's edge.

## Reordering the parts

Reordering the table's parts with CSS (flex or grid `order`, grid placement) separates what is seen from the focus
and reading order (WCAG 1.3.2, 2.4.3) and is not supported. Spacing and alignment through the public classes are.
