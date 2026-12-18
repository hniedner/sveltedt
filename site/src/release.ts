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
  version: "0.20.0",
  features: [
    {
      name: "A filter button gives its state through its dialog",
      sentence:
        "A filter button no longer carries aria-expanded: its popovertarget and the dialog it opens give the open or closed state, so a screen reader hears it collapsed once the dialog is closed; the page shows only what the eye sees: on the filter page, open a column's filter dialog and its button keeps its marked border while the dialog is open, as before.",
      views: [
        {
          label: "The filter page",
          href: "/filters.html",
          shows: "Filters",
        },
      ],
    },
  ],
};
