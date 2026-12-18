---
"@coding_doc/sveltedt": patch
---

The table's scroll region is a Tab stop exactly while the user can scroll it, on either axis. If an application caps
the region's height, its rows scroll vertically and the region is now a Tab stop, so keyboard users can reach and
scroll it in Safari too. Before, it was a stop only while the table was wider than the region. A region that is no
scroll container, as without the package stylesheet, is no longer a Tab stop when the table is wider than it.
