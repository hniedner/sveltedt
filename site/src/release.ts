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
  version: "1.0.0",
  features: [
    {
      name: "A stable interface",
      sentence:
        "1.0.0 is the stable release: from now on a breaking change (removing or renaming a prop, callback, snippet, message key, token or public class, among the others the contributing guide lists) comes only in a major release, and an application on 0.20.0 changes nothing; the list page shows the table as 0.20.0 did.",
      views: [
        {
          label: "The list page",
          href: "/",
          shows: "Order 07",
        },
      ],
    },
    {
      name: "Tokens set by a hook class",
      sentence:
        "The styling guide now says which tokens a row class or a cell class reaches, beside how Tailwind finds a hook class's name, cascade layers and the properties the table sets inline; on the host page the first row's class sets its surface, text and cell padding tokens, and the second row's Name cell's class sets its padding, which that cell alone takes (the surface and text tokens it also sets change nothing on a cell).",
      views: [
        {
          label: "The host page with token hook classes",
          href: "/host-none-app.html?token",
          shows: "Item 1",
        },
      ],
    },
  ],
};
