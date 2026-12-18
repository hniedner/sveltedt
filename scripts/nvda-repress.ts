// A press of NVDA's next-item key that NVDA never answered is pressed once more (#730). Guidepup sends a key over
// NVDA's remote socket; while NVDA's core is busy in a COM call into Firefox the key is dropped, and the capture, which
// waits 15 s for the first phrase, comes back empty. That is input delivery, not the behaviour under test: the phrase
// checks stay as they are, so a wrong phrase still fails, and so does a second silence. This assumes that a silent key
// did not move the reader: the longest freeze measured is 9.5 s, under the 15 s wait; a key that moves it after a longer
// one makes the step overshoot and fail on its phrase, with the step named in the log's `repressed`. In passing runs no
// step of the pager task is silent (run 50359491004: Chrome, Edge and Firefox).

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
