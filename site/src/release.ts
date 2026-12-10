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
  version: "0.13.0",
  features: [
    {
      name: 'A "Skip past table" link',
      sentence:
        "Every table's first Tab stop is a link, hidden until it has focus and then shown over the table's first corner; a press moves focus to the end of the table without a navigation, so the next Tab reaches the first control after it: on the full page, press Tab once, then Enter, then Tab, and focus is on the pager after the table.",
      views: [
        {
          label: "The full page",
          href: "/full.html",
          shows: "Full page",
        },
      ],
    },
    {
      name: "Move a column to the start or the end in one press",
      sentence:
        "Each movable column's entry in the column chooser holds Move to start and Move to end, on the line its new More actions button opens, and every button of the chooser shows a glyph, its words as its tooltip; one press puts the column first or last among the columns that can move and is announced with its new position: on the columns page, open Columns, press More actions Name, then Move to end Name.",
      views: [
        {
          label: "The columns page",
          href: "/columns.html",
          shows: "Columns",
        },
      ],
    },
    {
      name: "The live row count answers each search, filter and sort",
      sentence:
        "After a search, a filter or a sort the table's hidden live count is spoken once, 400 ms after the last change, also when the number stays the same: on the local data page, press Name to sort by it, and a screen reader says 10 rows displayed 400 ms later, though the page still shows 10 rows.",
      views: [
        {
          label: "The local data page",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
    {
      name: "The live count says where the rows shown stand",
      sentence:
        "A table given its page position through the new pageInfo prop speaks the pager's own line in place of the row count, 400 ms after a change of the page or the page size as after a search, a filter or a sort: on the full page with three rows per page, press Next page, and a screen reader says Showing 4 to 6 of 30 rows 400 ms later.",
      views: [
        {
          label: "The full page, three rows per page",
          href: "/full.html?pageSize=3",
          shows: "Full page",
        },
      ],
    },
  ],
};
