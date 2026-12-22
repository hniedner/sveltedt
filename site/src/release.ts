// The release list: the version it describes and, in order, one entry per new feature with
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
  version: "1.1.1",
  features: [
    {
      name: "Clearer filter dialogs",
      sentence:
        "The text of a filter dialog is no longer bold like the column header it belongs to, and a long option without spaces, such as the address in the Status filter, wraps instead of making the dialog scroll sideways.",
      views: [
        {
          label: "The filter dialog page, with a long option in Status",
          href: "/filter-dialog.html?longoption",
          shows: "Filter dialog",
        },
      ],
    },
  ],
};
