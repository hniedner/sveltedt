// The slow-load page with the package's stylesheet linked as the file it ships and slow.css, which defines no token:
// no token is defined (THEME-15)
import { mount } from "svelte";
import "./slow.css";
import SlowPage from "./SlowPage.svelte";

mount(SlowPage, { target: document.body });
