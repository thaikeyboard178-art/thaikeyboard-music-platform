import assert from "node:assert/strict";
export async function checkEdits(P, clipsIn, piano, guitar, check) {
  const editor = P.getByTestId("recording-editor");
  P.setDefaultTimeout(10000);
  await P.getByTestId("toggle-inspector").click();
  const drag = async (el, dx, dy, start = 0.45) => {
    await el.scrollIntoViewIfNeeded();
    const b = await el.boundingBox();
    await P.mouse.move(b.x + b.width * start, b.y + b.height / 2);
    await P.mouse.down();
    await P.mouse.move(b.x + b.width * start + dx, b.y + b.height / 2 + dy, {
      steps: 6,
    });
    await P.mouse.up();
  };
  const exit = () => editor.locator("button").first().click();
  const midi = clipsIn(piano).first();
  await midi.dblclick();
  console.log("Piano roll opened");
  const note = editor.getByTestId("roll-note").first();
  await note.waitFor({ timeout: 5000 });
  // R20E: the native title attribute is gone; the note's accessible name carries the same "MIDI key · velocity" text.
  const old = await note.getAttribute("aria-label");
  await drag(note, 0, -15, 0.25);
  assert.notEqual(old, await note.getAttribute("aria-label"));
  await drag(note.locator("i"), 40, 0);
  await editor.getByLabel("Velocity", { exact: true }).fill("87");
  assert.match(await note.getAttribute("aria-label"), /87$/);
  // R20N (owner 19–21/12): Quantize is in tool row 1 (no longer inside the Piano Roll); it is enabled while a note is selected.
  await P.getByTestId("re-quantize").click();
  await exit();
  await P.keyboard.press("3");
  await midi.click();
  assert.equal(await clipsIn(piano).count(), 2);
  await P.keyboard.press("1");
  await P.keyboard.press("Control+d");
  assert.equal(await clipsIn(piano).count(), 3);
  await P.keyboard.press("Control+z");
  await P.keyboard.press("Control+Shift+z");
  assert.equal(await clipsIn(piano).count(), 3);
  await P.keyboard.press("Control+z");
  await P.keyboard.press("Control+z");
  assert.equal(await clipsIn(piano).count(), 1);
  check(
    "R19 • MIDI pitch, length, velocity, quantize, split, duplicate, undo / redo"
  );
  const audio = clipsIn(guitar).first();
  await audio.dblclick();
  console.log("Audio editor opened");
  await editor.getByTestId("waveform").waitFor({ timeout: 5000 });
  await editor.getByLabel("Fade In ms").fill("60");
  await editor.getByLabel("Fade Out ms").fill("90");
  await editor.getByLabel("Gain dB").fill("3");
  await drag(editor.locator(".re-audio"), 210, 0, 0.1);
  await editor.getByText("Trim", { exact: true }).click();
  await exit();
  await P.keyboard.press("3");
  await audio.click();
  assert.equal(await clipsIn(guitar).count(), 2);
  await P.keyboard.press("4");
  await audio.click();
  assert.equal(await clipsIn(guitar).count(), 1);
  await P.keyboard.press("Control+z");
  assert.equal(await clipsIn(guitar).count(), 2);
  await P.keyboard.press("Control+y");
  assert.equal(await clipsIn(guitar).count(), 1);
  await P.keyboard.press("1");
  await P.getByTestId("toggle-inspector").click();
  P.setDefaultTimeout(30000);
  check(
    "R19 • Audio waveform, trim, gain, fade, split and glue with undo / redo"
  );
}

export async function verifyEdits(page, path, project, tracks, check) {
  const c = project.clips.find(c => c.name.startsWith("Piano"));
  const first = c.notes.find(n => n.velocity === 87);
  const played = tracks
    .find(t => t.name === "Piano")
    .notes.find(n => n.velocity === 87);
  assert.equal(first.key, 61);
  assert.equal(played.key, first.key);
  assert.equal(played.tick, Math.round(c.startTick + first.startTick));
  assert.equal(played.end, Math.round(c.startTick + first.endTick));
  const g = project.clips.find(c => c.name.startsWith("Guitar"));
  assert(
    g.offsetFrames > 0 &&
      g.frames < g.sourceFrames &&
      g.fadeIn.length &&
      g.fadeOut.length &&
      g.gainDb === 3
  );
  await page.getByTestId("import-input").setInputFiles(path);
  await page
    .getByText(/2 audio recordings are inside/)
    .first()
    .waitFor({ timeout: 15000 });
  await page
    .locator('[data-clip-id="' + g.id + '"]')
    .dblclick({ timeout: 10000 });
  const zone = page.getByTestId("recording-editor");
  assert.equal(
    await zone.getByLabel("Gain dB").inputValue({ timeout: 5000 }),
    "3"
  );
  assert.equal(await zone.getByLabel("Fade In ms").inputValue(), "60");
  await zone.locator("button").first().click();
  check(
    "R19 • Project JSON import, audio parameters and MIDI SMF pitch, tick, end and velocity"
  );
}
