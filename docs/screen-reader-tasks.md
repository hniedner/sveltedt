# Screen-reader task script

The written task script of PRD-A5: what a screen-reader user does with SvelteDT, and the key phrases the reader must
say for each task. The Windows workflow runs it with NVDA in Firefox, Chrome and Edge on a GitHub-hosted runner, driven
by Guidepup, on every push to main, on pull requests into main that change the component or the test site, and weekly
(`windows/nvda-tasks.ts`). A person follows the same rows by hand after the 1.0 release (PRD-A5).

## How to read a row

- **Page** is a page of the test site; **Keys** are NVDA's keys in browse mode, pressed from where the row before left
  the reader. The test holds the keys in its code; this column describes them for a person and is not read by it.
- **Phrases**: every phrase in backticks must be in the one announcement that row's last key produced, on word
  boundaries ("row 1" does not match "row 10"). The test reads its expected phrases from this table, so the two cannot
  differ.
- **Source** says why a phrase is right. Two kinds: the component's own text, from a statement of the
  [table specification](../spec/table.md) (a name, a message), and NVDA's own word for a role, state or position the
  statement requires ("button", "row 1", "current page"). NVDA's words in N1 to N3 were heard in the spike runs of
  decisions 009 and 010; those of N4 to N10 are first heard by the Windows workflow's first run, which fixes a word
  NVDA says differently for the same role or state. A newer NVDA that rewords one of its own words changes that phrase
  here; that is not a defect.
- **Mark** is empty, or `not run: #N` when the reader says the phrase wrongly or not at all. Such a row keeps its
  expected phrase, the test skips its check, and issue #N holds the fault. A phrase is never changed to match what a
  reader said wrongly.

## Tasks

| Id  | Page          | Task                                    | Keys                                                                    | Phrases                                                             | Source                                                                                                                                                    | Mark |
| --- | ------------- | --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| N1  | table-plain   | Find the table                          | T                                                                       | `Orders table` `region` `Orders, table, with 26 rows and 3 columns` | A11Y-09 (the region's name), A11Y-01 (the caption); NVDA's words for a region and a table's size                                                          |      |
| N2  | table-plain   | Enter the header row                    | Down Arrow                                                              | `row 1` `column 1` `Name`                                           | A11Y-02 (the column header); NVDA's words for the position                                                                                                |      |
| N3  | table-plain   | Go to the first data row                | Ctrl+Alt+Down Arrow                                                     | `row 2` `Beta`                                                      | NVDA's word for the row                                                                                                                                   |      |
| N4  | table-plain   | Go to the next cell and hear its header | Ctrl+Alt+Right Arrow                                                    | `Column 02` `column 2` `Beta 2`                                     | A11Y-02: a data cell is read with its column header (WCAG 1.3.1)                                                                                          |      |
| N5  | sort-plain    | Find the first sort button              | Tab                                                                     | `Code, button` `adds this column to the sort`                       | SORT-10 (the button's name), SORT-06 (its description at no order); NVDA's word for a button                                                              |      |
| N6  | sort-plain    | Sort by it and hear the new row count   | Enter; the page answers as a consumer that sets `busy` while it fetches | `25 rows displayed`                                                 | A11Y-05 (the live row count). A local data source that keeps its row count is not announced (#414)                                                        |      |
| N7  | sort-plain    | Hear the sort state of the button       | NVDA+Tab (report the focus)                                             | `sorted ascending. Shift plus click`                                | SORT-06 (the description at `[code asc]`); "plus" is NVDA's standard rendering of "+" in the component's own text, not a misreading                       |      |
| N8  | pager-plain   | Find the pager                          | D (next landmark): the reader starts in `main`                          | `Items pages` `navigation`                                          | PAGE-09 (the landmark's name); NVDA's word for a navigation landmark                                                                                      |      |
| N9  | pager-plain   | Hear that the previous page is blocked  | Tab, twice: First page, then Previous page                              | `Previous page` `unavailable`                                       | PAGE-05 (`aria-disabled` on the first page), PAGE-10 (the order); NVDA's word for a disabled button                                                       |      |
| N10 | pager-plain   | Hear which page is shown                | Down Arrow (browse mode), from Previous page                            | `Page 1` `current page`                                             | PAGE-04 (`aria-current="page"`), NVDA's word for it; PAGE-10: the next item after Previous page is Page 1, no blank stop between (#543)                   |      |
| N11 | pager-plain   | Read on to the last page button         | Down Arrow, seven times: Page 2 to 5, Page 10, Next page, Last page     | `Last page` `button`                                                | PAGE-01 (the `lastPage` message names the button). Any stop between Page 1 and Last page, such as a blank (#543), would leave the seventh key short of it |      |
| N12 | filter-dialog | Find a filter button                    | Tab                                                                     | `Filter Name` `button` `collapsed`                                  | FILT-29 (the button's name), FILT-11 (`aria-expanded`); NVDA's words for a button and its state                                                           |      |
| N13 | filter-dialog | Open its dialog                         | Enter                                                                   | `Name filter` `dialog` `Filter Name text` `edit`                    | FILT-02 (the dialog's name), FILT-12 (focus on its first field); NVDA's words for a dialog and a text field                                               |      |
| N14 | filter-dialog | Close it                                | Escape                                                                  | `Filter Name` `button` `collapsed`                                  | FILT-07 (focus back on the button), FILT-11                                                                                                               |      |
| N15 | filter-dialog | Open a filter with options              | Tab, then Enter                                                         | `Status filter` `dialog` `Active` `check box` `not checked`         | FILT-02, FILT-12, FILT-17 (the options); NVDA's words for a check box and its state                                                                       |      |
| N16 | filter-dialog | Choose an option                        | Space                                                                   | `checked`                                                           | FILT-04; NVDA's word for the new state                                                                                                                    |      |
| N17 | filter-dialog | Find the filter's badge                 | Escape, then Shift+Tab three times                                      | `Clear filter Status: Active` `button`                              | FILT-08 and FILT-22 (the badge's name)                                                                                                                    |      |
| N18 | filter-dialog | Remove the filter by its badge          | Enter                                                                   | `Filter Status` `button`                                            | FILT-09, FILT-24 (focus moves to the column's filter button)                                                                                              |      |

## Not in this script yet

Filters and the filter dialog; loading, Cancel and Try again; row selection; moving a column; the order of a sort
button with two sorted columns (SORT-06's rank); `aria-sort` on a sorted header heard through table navigation
(A11Y-03). VoiceOver is not driven in CI (PRD-A5); its keys differ, its tasks are these.
