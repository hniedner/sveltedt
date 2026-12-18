// A press of NVDA's next-item key that NVDA never answered is pressed once more (#730). Guidepup sends a key over
// NVDA's remote socket; while NVDA's core is busy in a COM call into Firefox the key is dropped, and the capture, which
// waits 15 s for the first phrase, comes back empty. That is input delivery, not the behaviour under test: the phrase
// checks stay as they are, so a wrong phrase still fails, and so does a second silence.

/** The two things of an NVDA session this needs, so a test can stand in for it. */
interface Reader {
  next(): Promise<void>;
  lastSpokenPhrase(): Promise<string>;
}

/** Presses next; when NVDA spoke nothing for it, presses once more and adds `label` to `repressed`, which the test's
 * phrase log keeps, so the rate of dropped keys stays visible. At most one more press per call. */
export async function nextSpoken(
  nvda: Reader,
  repressed: string[],
  label: string,
): Promise<void> {
  await nvda.next();
  if ((await nvda.lastSpokenPhrase()) !== "") return;
  repressed.push(label);
  await nvda.next();
}
