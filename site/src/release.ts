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
  version: "0.8.1",
  features: [
    {
      name: "Focus kept when a control goes, also under experimental.async",
      sentence:
        'When "Try again" goes while it has focus, focus moves to the table, not to the page body, and the same holds for "Cancel" and for a detail row that closes while focus is inside it, now also when the application compiles with Svelte\'s experimental.async: on the failing connection page, press "Try again" with the keyboard; this site is compiled without that option, which the unit tests cover.',
      views: [
        {
          label: "Try again on the failing connection page",
          href: "/connection.html?fail",
          shows: "The data could not be loaded.",
        },
      ],
    },
  ],
};
