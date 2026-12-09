import { mount } from "svelte";
import MemoryBudgetPage from "./MemoryBudgetPage.svelte";
import { memory } from "./memory-page.ts";

// PRD-P4's memory page (memory-page.ts); `start` creates the source
memory.start = mount(MemoryBudgetPage, { target: document.body }).start;
(window as unknown as { memory: unknown }).memory = memory;
