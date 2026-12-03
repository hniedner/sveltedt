// The sort page with the package's stylesheet linked as the file it ships and no other stylesheet: no token is defined
// (SORT-21, SORT-22)
import { mount } from "svelte";
import SortPage from "./SortPage.svelte";

mount(SortPage, { target: document.body });
