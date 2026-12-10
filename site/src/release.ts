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
  version: "0.12.0",
  features: [
    {
      name: "A 24 px target for every selection box",
      sentence:
        "Each row's box and the header box sit in a label (class sdt-box) across the selection cell's width and at least 24 px tall, so a press anywhere on that band selects, as WCAG 2.5.8 asks, while the box keeps its size (and, on a line of 24 px or more, its place); in a table without resizable columns the box and details columns are now only as wide as their content (44 and 54 px on the selection page, where they were 111 and 181 px in Chromium) and the data columns get the space, Name, Code and Date there about 20 % wider; in Firefox a Shift press on the band outside the box gives no range, so Shift-click the box itself: on the full page, a press beside a row's box selects the row.",
      views: [
        {
          label: "The full page",
          href: "/full.html",
          shows: "Full page",
        },
        {
          label: "The selection page, without resizable columns",
          href: "/select.html",
          shows: "Go Beta",
        },
      ],
    },
    {
      name: "Sorted columns painted by rank, and selected rows painted",
      sentence:
        "With orderColumn the body cells of each sorted column show the surface of its rank, --sdt-sorted-1 for the lead, --sdt-sorted-2 for the second, --sdt-sorted-3 for the third and later, and a selected row now shows --sdt-selected with its text in --sdt-selected-text; each cell shows one opaque surface, the first of selected, hover, sorted column, stripe and surface; with no token the ranks lie between the stripe and the hover surface, so the pointer never weakens a sorted cell's tint: on the full page with orderColumn, press Name, then Code and Date with Shift, and select a row.",
      views: [
        {
          label: "The full page with orderColumn",
          href: "/full.html?orderColumn",
          shows: "Full page",
        },
      ],
    },
    {
      name: "A readable and writable query for the connection helper",
      sentence:
        "createConnection returns query: reading it gives the current sort, filters, search, offset and limit as one object that stays the same until the query changes, and writing a whole query sends one request for it (an equal one does nothing, a write before mount only sets it, and one with a field its type does not allow, such as a sort direction other than asc and desc from a crafted link, is refused through onerror); no page of the site writes a query, so the connection page shows the helper this belongs to, and the connection guide shows the code.",
      views: [
        {
          label: "The connection page",
          href: "/connection.html",
          shows: "Order 07",
        },
      ],
    },
    {
      name: "A readable and writable query for the local data source",
      sentence:
        "createLocalSource returns query too: reading it gives the query held, the same object until it changes, and writing a whole query answers it at once, in the component's script and on the server as well (an equal one does nothing, an offset at or past the total starts at the first page, and one the rows cannot answer, such as a sort direction other than asc and desc from a crafted link, is refused through onerror); no page of the site writes a query, so the local page shows the source this belongs to, and the local data guide shows how.",
      views: [
        { label: "The local page", href: "/local.html", shows: "Item 22" },
      ],
    },
  ],
};
