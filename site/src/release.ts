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
  version: "0.4.0",
  features: [
    {
      name: "Hidden columns and the column chooser",
      sentence:
        'DataTable\'s columnState hides the columns it lists and puts them in its order, and with oncolumnstate the button "Columns" opens a dialog of one checkbox and the buttons "Move earlier" and "Move later" per column, and a grip in each header cell drags a column to the place of another by mouse or touch, marking where it will land, each move announced, and the parts of each header stand apart; the local page stores each choice, and while the sorted column is hidden the order is stated in words before the table and the rows keep it.',
      views: [
        {
          label: "The local page's column chooser and grips",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
    {
      name: "A finished default look",
      sentence:
        "With the stylesheet alone and no token set, the table fills its region, its header stands over a stronger rule than the light row dividers and a like rule closes the last row, the search field and the table's buttons share one line above it, at its end, and the pager holds the information at the start of its line and its page buttons at the end, only the current page bordered; on the local page the rows-per-page select, a part of its own, starts the line above the table.",
      views: [
        {
          label: "The list page with no token set",
          href: "/?tokens=none",
          shows: "Order 07",
        },
        {
          label: "The local page, its rows-per-page select above the table",
          href: "/local.html",
          shows: "Showing 1 to 10 of 25 rows",
        },
      ],
    },
  ],
};
