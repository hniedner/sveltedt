// The pager page with the package's stylesheet linked as the file it ships and no other stylesheet: no token is defined
// (PAGE-34, PAGE-35)
import { mount } from "svelte";
import PagerPage from "./PagerPage.svelte";

mount(PagerPage, { target: document.body });
