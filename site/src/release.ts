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
  version: "1.4.2",
  features: [
    {
      name: "A search that leaves out many words answers at once",
      sentence:
        'Type words with a "!" in front, such as !a1 !b2 !c3, into the search field: the rows that hold none of them stay, however many you type.',
      views: [
        {
          label: "A table with rows in the browser",
          href: "/local.html",
          shows: "Local data",
        },
      ],
    },
  ],
};
