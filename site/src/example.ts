import { mount } from "svelte";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import "./example.css";
import ExamplePage from "./ExamplePage.svelte";

mount(ExamplePage, { target: document.body });
