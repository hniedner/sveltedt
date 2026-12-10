import { mount } from "svelte";
import { followScheme } from "./scheme.ts";
import "./gallery.css";
import "./tailwind.css";
import TailwindPage from "./TailwindPage.svelte";

// The stored scheme is applied before the page is mounted; the HTML and its stylesheets may paint once before this
// module runs, in the scheme they give on their own
followScheme();
mount(TailwindPage, { target: document.body });
