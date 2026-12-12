import { mount } from "svelte";
import { followScheme } from "./scheme.ts";
import "../src/example-tokens.css";
import "./gallery.css";
import IndexPage from "./IndexPage.svelte";

// The stored scheme is applied before the page is mounted, as on the example pages
followScheme();
mount(IndexPage, { target: document.body });
