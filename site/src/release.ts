// The release list (spec/site.md, section 10): the version it describes and, in order, one entry per new feature with
// the example views that show it. The "New in this release" page is built from it; rewrite it for every release.

/** One example view of a feature: its link text, its site path and a text the view shows (NEW-03). */
export interface View {
  label: string;
  href: string;
  shows: string;
}
/** One new feature: its name, one sentence and its views. */
export interface Feature {
  name: string;
  sentence: string;
  views: View[];
}
export interface Release {
  version: string;
  features: Feature[];
}

// Each sentence is true of the views it links: where a test page only records a press, the sentence says so.
export const release: Release = {
  version: "0.16.0",
  features: [
    {
      name: "A grip in the column chooser drags a column to a new place",
      sentence:
        "Each entry of the column chooser, but a sticky column's, has a grip before its box that drags the column like the header's grip: on the columns page, press \"Columns\", press Date's grip and release it over Name's entry, and Date moves to the first place, in the chooser and in the table.",
      views: [
        {
          label: "The columns page, the chooser",
          href: "/columns.html",
          shows: "Item 1",
        },
      ],
    },
    {
      name: "A held column drag scrolls the table to a place out of view",
      sentence:
        "While a column's grip is dragged, holding the pointer near the table's left or right edge scrolls the table that way and the drop line follows: on the columns page with many columns, press Name's grip and hold it near the right edge, and the table scrolls to its last column.",
      views: [
        {
          label: "The columns page with many columns",
          href: "/columns.html?many=20",
          shows: "Extra 20",
        },
      ],
    },
    {
      name: "The drop line of a column drag is easier to see at the table's edges",
      sentence:
        "While a column's grip is dragged, the drop line takes the body text's colour, so it stands out from the table's border when a column is dragged to the first or last position: on the columns page, drag Name's grip over Date's header, the last column, and the line runs down Date's end edge.",
      views: [
        {
          label: "The columns page, a drag to the last column",
          href: "/columns.html",
          shows: "Item 1",
        },
      ],
    },
    {
      name: "Rows the application refuses to select",
      sentence:
        "With selection's new isSelectable, a refused row's box stays a Tab stop, is drawn dimmed and selects nothing when pressed, and the header box counts only the rows that can be selected: on the select page with Beta refused, press Beta's box and nothing is selected; press the header box and only alpha is.",
      views: [
        {
          label: "The select page, Beta refused",
          href: "/select.html?refuse=r1",
          shows: "Go Beta",
        },
      ],
    },
    {
      name: "The local source's search matches the text a cell shows",
      sentence:
        "Given the table's columns as tableColumns, the local source's search and text filters match each cell's text as the column's value gives it: on the local data page, type 37.50 in Search, and the three items whose shown amount holds it remain (37.50, 137.50 and 237.50), where the number's own text, 37.5, matched none.",
      views: [
        {
          label: "The local data page",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
    {
      name: "A token for the controls' muted marks",
      sentence:
        "The new --sdt-control-muted paints the search placeholder, a sort mark's muted triangles, the grips, the separators, the drag frame and the chooser's glyphs at rest, apart from the controls' borders; without it they take --sdt-control-border as before. The example page's two token sets define it at their border values, so the page looks as before; a theme can now quiet its borders without fading these marks.",
      views: [
        {
          label: "The example page",
          href: "/",
          shows: "Order 07",
        },
        {
          label: "The example page, dark tokens",
          href: "/?tokens=dark",
          shows: "Order 07",
        },
      ],
    },
  ],
};
