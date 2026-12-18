---
"@coding_doc/sveltedt": minor
---

`sdt-control` and `sdt-box` are public classes now, nine in all. `sdt-control` is on the header and body cells of the
selection column and the details column, so `td.sdt-control, th.sdt-control { inline-size: 4rem }` sets their width
while the columns are not resizable (with resizable columns the component pins both to its own width). `sdt-box` is the
label around each selection box, the box's pointer target of at least 24 by 24 px; `.sdt-box > input` reaches the box.
Removing either class or moving it to another element is now a breaking change. Nothing an application has written
changes: both classes were already on those elements.
