// The slow-load page with the package's stylesheet linked as the file it ships and no site stylesheet but slow.css
// (scroll anchoring off, a tall spacer), so no --sdt-* property is defined (THEME-15)
import { mount } from "svelte";
import "./slow.css";
import SlowPage from "./SlowPage.svelte";

mount(SlowPage, { target: document.body });
