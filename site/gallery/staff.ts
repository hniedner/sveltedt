import { mount } from "svelte";
import { followScheme } from "./scheme.ts";
import "@coding_doc/sveltedt/styles.css";
import "../src/example-tokens.css";
import "./gallery.css";
import StaffPage from "./StaffPage.svelte";

// The stored scheme is applied before the page is drawn, so it never shows in the other scheme first
followScheme();
mount(StaffPage, { target: document.body });
