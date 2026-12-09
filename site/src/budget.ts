import { mount } from "svelte";
// PRD-P2's reference page loads the shipped stylesheet and the example token set, and no other stylesheet
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import BudgetPage from "./BudgetPage.svelte";

mount(BudgetPage, { target: document.body });
