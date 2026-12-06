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
  version: "0.5.0",
  features: [
    {
      name: "Filters come back whole",
      sentence:
        "DataTable takes one onfilters in place of onfilter, onclearfilter and onclearfilters: a typed text, a toggled option, a badge press and \"Clear column filters\" each call it once with the whole next filters record, the other columns' entries as given and no key for a column whose filter applies nothing, so a page that holds its filters writes filters = next; the local page's filters run on it.",
      views: [
        {
          label: "The local page's filters",
          href: "/local.html",
          shows: "Filter Region",
        },
      ],
    },
  ],
};
