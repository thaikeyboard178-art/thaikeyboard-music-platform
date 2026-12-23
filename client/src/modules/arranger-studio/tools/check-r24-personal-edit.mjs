// MT-05V2-R24 acceptance (Chromium; R22C_WEBKIT=1 for WebKit): a student edits the notes of their own Personal Style in the Studio (Level 1).
// Same real Studio, Worker, D1 test bed and published fixture as check-r20n-ui.mjs. Screenshots and the report stay outside Git.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… [R22C_WEBKIT=1] node check-r24-personal-edit.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runStudioCheck } from "./check-r20n-ui.mjs";
import { menuItem } from "./studio-menu.mjs";

const notesOf = bytes => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(bytes.subarray(0, 4).toString("latin1"), "MThd");
  const count = view.getUint16(10);
  let offset = 14;
  const notes = [];
  for (let index = 0; index < count; index++) {
    const length = view.getUint32(offset + 4);
    let at = offset + 8, tick = 0, status = 0;
    const end = at + length;
    const readVar = () => { let value = 0, byte; do { byte = bytes[at++]; value = (value << 7) | (byte & 0x7f); } while (byte & 0x80); return value; };
    while (at < end) {
      tick += readVar();
      if (bytes[at] & 0x80) status = bytes[at++];
      if (status === 0xff) { at++; const size = readVar(); at += size; continue; }
      const kind = status & 0xf0;
      if (kind === 0xc0 || kind === 0xd0) { at += 1; continue; }
      const a = bytes[at++], b = bytes[at++];
      if (kind === 0x90 && b > 0) notes.push({ tick, key: a, velocity: b });
    }
    offset = end;
  }
  return notes;
};

await runStudioCheck(async (P, out) => {
  const log = [];
  const ok = (name, detail = "") => { log.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };
  const origin = new URL(P.url()).origin;
  const engine = process.env.R22C_WEBKIT ? "webkit" : "chromium";
  const shot = name => P.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  const dialogs = [];
  let answer = true;
  P.removeAllListeners("dialog");
  P.on("dialog", dialog => { dialogs.push({ type: dialog.type(), message: dialog.message() }); void (answer ? dialog.accept() : dialog.dismiss()); });
  const ed = P.getByTestId("style-editor");
  const bar = P.getByTestId("personal-edit-bar");
  const dirty = P.getByTestId("personal-edit-dirty");
  const idText = async () => (await P.getByTestId("personal-edit-id").textContent()).trim();
  const language = async lang => { await P.getByTestId("lang-" + lang).click(); await P.waitForTimeout(150); };

  const backing = async tag => {
    await menuItem(P, "export-midi-menu");
    await P.getByTestId("export-midi").waitFor();
    const [download] = await Promise.all([P.waitForEvent("download", { timeout: 120000 }), P.getByTestId("export-midi").click()]);
    const path = resolve(out, `${engine}-${tag}.mid`);
    await download.saveAs(path);
    const dialog = P.getByTestId("export-dialog");
    if (await dialog.isVisible().catch(() => false)) await dialog.getByRole("button", { name: /^(Close|Đóng)$/ }).first().click();
    await dialog.waitFor({ state: "detached" }).catch(() => undefined);
    return notesOf(readFileSync(path));
  };
  const openEditor = async () => { await menuItem(P, "menu-view-editor"); await P.getByTestId("editor-pane").waitFor(); await ed.waitFor({ timeout: 30000 }); };
  const pitchedLane = async (section = "main-a") => {
    await ed.locator('[data-mode-tab="roll"]').click();
    await ed.locator(`[data-section-chip="${section}"]`).click();
    const ids = await ed.locator("[data-roll-track]").evaluateAll(list => list.map(item => item.getAttribute("data-roll-track")));
    for (const id of ids) {
      await ed.locator(`[data-roll-track="${id}"]`).click();
      if ((await ed.getByTestId("vse-roll").getAttribute("data-drum")) !== "true" && await ed.locator('.vse-roll-lane .vse-note.src[data-loop="0"]').count()) return id;
    }
    throw new Error("no pitched track with notes");
  };
  const srcNotes = () => ed.locator('.vse-roll-lane .vse-note.src[data-loop="0"]');
  const drawNote = async () => {
    const lane = ed.getByTestId("vse-roll-lane");
    await lane.scrollIntoViewIfNeeded();
    const before = await srcNotes().count();
    const box = await lane.boundingBox();
    await P.mouse.dblclick(box.x + 700, box.y + 14 * 3 + 4);
    await P.waitForTimeout(300);
    assert.equal(await srcNotes().count(), before + 1, "double-click added a note");
  };
  // A duplicate has the pitch of an existing note, so it is inside the sound's range and the CASM rules can realise it.
  const addNote = async () => {
    const lane = ed.getByTestId("vse-roll-lane");
    await lane.scrollIntoViewIfNeeded();
    const before = await srcNotes().count();
    await srcNotes().first().click();
    await ed.getByRole("button", { name: "Duplicate notes", exact: true }).click();
    await P.waitForTimeout(250);
    assert.equal(await srcNotes().count(), before + 1, "Duplicate added a note");
  };
  const setVelocity = async value => {
    await srcNotes().first().click();
    const slider = ed.locator('input[type="range"][aria-label*="elocity"]').first();
    await slider.evaluate((element, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(v)); element.dispatchEvent(new Event("input", { bubbles: true })); element.dispatchEvent(new Event("change", { bubbles: true })); }, value);
    await P.waitForTimeout(250);
  };

  // ---- 1. a Factory Style is view-only; "Edit as My Style" makes a copy and opens it ------------------------------------------------------------------
  await language("en");
  await openEditor();
  await P.getByTestId("edit-as-mine").waitFor();
  assert.equal(await P.getByTestId("personal-edit-switch").count(), 0, "no Edit switch on a Factory Style");
  assert.equal(await ed.getByTestId("vse-editbar").count(), 0, "no editing tools on a Factory Style");
  assert.match(await bar.innerText(), /Edit as My Style/);
  await shot("01-factory-view-only");
  ok("Factory Style: view-only, only 'Edit as My Style' is offered");
  await P.getByTestId("edit-as-mine").click();
  await P.locator('.r20-form [name="name"]').fill("R24 My Style");
  await P.getByRole("button", { name: "Save Style", exact: true }).click();
  const sw = P.getByTestId("personal-edit-switch");
  await sw.waitFor({ timeout: 30000 });
  await P.waitForFunction(() => document.querySelector('[data-testid="personal-edit-switch"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 30000 });
  await ed.getByTestId("vse-editbar").waitFor();
  assert.match(await ed.getByTestId("vse-badge").innerText(), /Editing the source pattern/);
  const first = await idText();
  assert.match(first, /^my_.*@1$/);
  const styleId = first.split("@")[0];
  ok("Edit as My Style: the copy was created, the project moved to it and note editing opened", first);

  // ---- 2. Level 1: no track / section / restore tools -------------------------------------------------------------------------------------------------
  for (const gone of ["vse-panel-toggle"]) assert.equal(await ed.getByTestId(gone).count(), 0, gone + " is not shown");
  assert.equal(await ed.getByRole("button", { name: /Khôi phục bản gốc|Restore/ }).count(), 0, "no restore-original button");
  assert.equal(await ed.getByRole("button", { name: /Track & Section|Thêm track|Add track/ }).count(), 0);
  await shot("02-level1-bar");
  ok("Level 1: Track & Section panel and Restore original are not shown");

  // ---- 3. edit notes: the draft is what plays ---------------------------------------------------------------------------------------------------------------
  const before = await backing("backing-before");
  const sections = await ed.locator("[data-section-chip]").evaluateAll(list => list.map(item => item.getAttribute("data-section-chip")));
  for (const section of sections) { try { await pitchedLane(section); await addNote(); } catch (error) { console.log('section', section, 'skipped:', String(error.message).split('\n')[0]); } }
  await pitchedLane();
  await setVelocity(37);
  assert.match(await dirty.innerText(), /Unsaved changes/);
  assert.equal(await P.getByTestId("personal-edit-save").isEnabled(), true);
  const afterEdit = await backing("backing-draft");
  assert(afterEdit.length > before.length, `the exported playback has the new note (${before.length} → ${afterEdit.length})`);
  assert(afterEdit.some(note => note.velocity === 37) && !before.some(note => note.velocity === 37), "the velocity 37 is in the playback");
  await shot("03-edited-unsaved");
  ok("The draft is what Studio plays", `${before.length} → ${afterEdit.length} notes, velocity 37 present`);

  // ---- 4. Discard returns to the stored revision ----------------------------------------------------------------------------------------------------------
  await P.getByTestId("personal-edit-discard").click();
  await P.getByTestId("personal-edit-dirty").filter({ hasText: "No unsaved changes" }).waitFor();
  assert.equal((await backing("backing-discarded")).length, before.length, "Discard restored the stored notes");
  ok("Discard goes back to the stored revision");

  // ---- 5. Undo / Redo (keys, the Style Editor's button and the Studio toolbar) work on note edits while editing -----------------------------------------
  await pitchedLane();
  await addNote();
  assert.match(await dirty.innerText(), /Unsaved changes/);
  await P.keyboard.press("Control+Z");
  await dirty.filter({ hasText: "Unsaved changes" }).waitFor();
  await P.keyboard.press("Control+Z");
  await dirty.filter({ hasText: "No unsaved changes" }).waitFor();
  ok("Undo (key) undoes the note edits");
  await P.keyboard.press("Control+Shift+Z");
  await P.keyboard.press("Control+Shift+Z");
  await dirty.filter({ hasText: "Unsaved changes" }).waitFor();
  ok("Redo (key) redoes them");
  await menuItem(P, "menu-view-song");
  await P.getByTestId("re-undo").waitFor();
  assert.equal(await P.getByTestId("re-undo").isEnabled(), true, "the Studio toolbar Undo is available for the draft");
  for (let step = 0; step < 6 && await P.getByTestId("re-undo").isEnabled(); step++) { await P.getByTestId("re-undo").click(); await P.waitForTimeout(150); }
  await openEditor();
  await dirty.filter({ hasText: "No unsaved changes" }).waitFor();
  ok("Studio toolbar Undo (Chords & Timeline view) undoes the note edits too");
  await menuItem(P, "menu-view-song");
  for (let step = 0; step < 6 && await P.getByTestId("re-redo").isEnabled(); step++) { await P.getByTestId("re-redo").click(); await P.waitForTimeout(150); }
  await openEditor();
  await dirty.filter({ hasText: "Unsaved changes" }).waitFor();
  await P.getByTestId("personal-edit-discard").click();
  await dirty.filter({ hasText: "No unsaved changes" }).waitFor();
  ok("Studio toolbar Redo redoes them; Discard clears the draft");

  // ---- 5b. drawing a note (double-click on an empty row) is part of Level 1 ---------------------------------------------------------------------------------
  await pitchedLane();
  await drawNote();
  assert.match(await dirty.innerText(), /Unsaved changes/);
  await P.keyboard.press("Control+Z");
  await dirty.filter({ hasText: "No unsaved changes" }).waitFor();
  ok("Adding a note by double-click works; Undo removes it");

  // ---- 6. leaving asks; cancelling keeps the draft ---------------------------------------------------------------------------------------------------------------
  await pitchedLane();
  await addNote();
  await setVelocity(37);
  dialogs.length = 0;
  answer = false;
  await menuItem(P, "new-project");
  await P.waitForTimeout(300);
  assert(dialogs.some(d => /Unsaved note changes will be lost/.test(d.message)), "New project asks first: " + JSON.stringify(dialogs));
  assert.match(await dirty.innerText(), /Unsaved changes/, "cancelling kept the draft");
  ok("Closing the project with an unsaved draft asks, and Cancel keeps it");
  dialogs.length = 0;
  await menuItem(P, "menu-view-simple");
  await P.waitForTimeout(300);
  assert(dialogs.some(d => /Unsaved note changes will be lost/.test(d.message)), "Simple asks first");
  assert.equal(await P.getByTestId("personal-edit-save").count(), 1, "still in Studio after Cancel");
  ok("Switching to Simple with an unsaved draft asks, and Cancel stays in Studio");
  dialogs.length = 0;
  P.once("framenavigated", () => undefined);
  await P.evaluate(() => { window.__r24Unload = false; window.addEventListener("beforeunload", event => { window.__r24Unload = event.defaultPrevented; }); });
  await P.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
  assert.equal(await P.evaluate(() => window.__r24Unload), true, "beforeunload is prevented while the draft is unsaved");
  ok("Leaving the page with an unsaved draft is guarded (beforeunload)");
  answer = true;

  // ---- 7. save a new version --------------------------------------------------------------------------------------------------------------------------------
  await P.getByTestId("personal-edit-save").click();
  await P.waitForTimeout(4000);
  const failure = await P.getByTestId("personal-edit-error").allInnerTexts();
  if (failure.length) { await shot("save-error"); throw new Error("Save failed: " + failure.join(" | ")); }
  await P.getByTestId("personal-edit-dirty").filter({ hasText: "No unsaved changes" }).waitFor({ timeout: 30000 });
  await P.waitForFunction(() => document.querySelector('[data-testid="personal-edit-id"]')?.textContent?.endsWith("@2"), null, { timeout: 30000 });
  assert.equal(await idText(), `${styleId}@2`);
  const saved = await backing("backing-saved");
  assert(saved.some(note => note.velocity === 37), "the saved revision plays the edit");
  await shot("04-saved-revision-2");
  ok("Save new version: revision 2, the project moved to it, the notes play", `${before.length} → ${saved.length}`);
  await P.getByTestId("save-project").click();
  await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
  const stored = await (await P.request.get(`${origin}/api/styles/${styleId}`)).json();
  assert.equal(stored.revision, 2);
  assert(JSON.stringify(stored.document.style.sections).includes('"velocity":37'));
  ok("Server: the Style is at revision 2 with the edited notes");

  // ---- 8. reload: the note is still there -------------------------------------------------------------------------------------------------------------------
  await P.reload();
  await P.getByTestId("arranger-studio").waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] li[data-project-id]').first().getByRole("button", { name: /^Open/ }).click();
  await P.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await openEditor();
  await P.getByTestId("personal-edit-switch").waitFor({ timeout: 30000 });
  assert.equal(await idText(), `${styleId}@2`);
  const reloaded = await backing("backing-reloaded");
  assert(reloaded.some(note => note.velocity === 37), "after a reload the edited note is still there");
  ok("Reload: the project opens on revision 2 and the edited note is still there");

  // ---- 9. another account cannot see or edit it ------------------------------------------------------------------------------------------------------------
  const other = await P.context().browser().newContext();
  await other.addCookies([{ name: "tk-test-user", value: "teacher", url: origin }]);
  const otherPage = await other.newPage();
  const get = await otherPage.request.get(`${origin}/api/styles/${styleId}`);
  assert.equal(get.status(), 404, "another account cannot read it");
  const edited = JSON.parse(JSON.stringify(stored.document.style));
  const post = await otherPage.request.post(`${origin}/api/styles/personal/edit`, { headers: { Origin: origin, "X-Member-Account": "test-teacher-c" }, data: { action: "update", id: styleId, revision: 2, name: "x", categoryId: stored.categoryId, tempo: 100, description: "", edited } });
  assert.equal(post.status(), 404, "another account cannot edit it");
  const admin = await P.context().browser().newContext();
  await admin.addCookies([{ name: "tk-test-user", value: "admin", url: origin }]);
  assert.equal((await (await admin.newPage()).request.get(`${origin}/api/styles/${styleId}`)).status(), 404, "Admin cannot read a Personal Style outside a review");
  await other.close(); await admin.close();
  ok("Another account gets 404 on read and edit; the Admin cannot read it outside a review");

  // ---- 10. the server refuses a change of structure ---------------------------------------------------------------------------------------------------------
  const structural = JSON.parse(JSON.stringify(stored.document.style));
  structural.tracks.pop();
  const refused = await P.request.post(`${origin}/api/styles/personal/edit`, { headers: { Origin: origin, "X-Member-Account": "test-member-b" }, data: { action: "update", id: styleId, revision: 2, name: "x", categoryId: stored.categoryId, tempo: 100, description: "", edited: structural } });
  assert.equal(refused.status(), 422);
  assert.match((await refused.json()).error, / \/ /);
  ok("Server: removing a track is refused with 422 (Vietnamese / English)");
  const outOfRange = JSON.parse(JSON.stringify(stored.document.style));
  const key = Object.keys(outOfRange.sections).find(name => outOfRange.sections[name].events.length);
  outOfRange.sections[key].events[0].velocity = 300;
  const badNote = await P.request.post(`${origin}/api/styles/personal/edit`, { headers: { Origin: origin, "X-Member-Account": "test-member-b" }, data: { action: "update", id: styleId, revision: 2, name: "x", categoryId: stored.categoryId, tempo: 100, description: "", edited: outOfRange } });
  assert.equal(badNote.status(), 422);
  assert.equal((await (await P.request.get(`${origin}/api/styles/${styleId}`)).json()).revision, 2, "refused edits wrote nothing");
  ok("Server: a velocity of 300 is refused with 422 and nothing is written");

  // ---- 10b. English screen: no Vietnamese sentence is left in the editor the Studio shows ------------------------------------------------------------------
  await P.getByTestId("personal-edit-switch").click();
  await language("en");
  await openEditor();
  for (const tab of ["pattern", "roll", "arrangement"]) {
    await ed.locator(`[data-mode-tab="${tab}"]`).click();
    await P.waitForTimeout(200);
    const leaks = await P.evaluate(() => {
      const found = new Set();
      const root = document.querySelector('[data-testid="editor-pane"]');
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const vi = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
      while (walker.nextNode()) { const text = walker.currentNode.textContent.trim(); if (text && vi.test(text)) found.add(text.slice(0, 60)); }
      for (const element of root.querySelectorAll("[aria-label],[title],[data-tip-off],[data-tip-body]")) for (const name of ["aria-label", "title", "data-tip-off", "data-tip-body"]) { const v = element.getAttribute(name); if (v && vi.test(v)) found.add(name + ": " + v.slice(0, 60)); }
      return [...found];
    });
    console.log("VI-in-EN", tab, JSON.stringify(leaks));
    // Drum-sound names (Hi-hat đóng …) are instrument names: not translated on purpose (dictionary policy).
    assert.deepEqual(leaks.filter(text => !/^Hi-hat/.test(text)), [], "Vietnamese left on the English screen (" + tab + ")");
  }
  await P.getByTestId("personal-edit-switch").click();

  // ---- 11. layout in both languages and the extreme sizes ----------------------------------------------------------------------------------------------------
  await P.getByTestId("personal-edit-switch").click();
  await P.getByTestId("personal-edit-save").waitFor();
  const failures = [];
  for (const lang of ["en", "vi"]) {
    await language(lang);
    for (const [width, height] of [[667, 375], [1024, 768], [1920, 1080]]) {
      await P.setViewportSize({ width, height });
      await P.waitForTimeout(250);
      await shot(`05-${lang}-${width}x${height}`);
      const problems = await P.evaluate(() => {
        const bad = [];
        const box = element => element.getBoundingClientRect();
        const pane = document.querySelector('[data-testid="editor-pane"]');
        const barElement = document.querySelector('[data-testid="personal-edit-bar"]');
        const paneBox = box(pane);
        const items = [...barElement.querySelectorAll("button, span")].filter(item => item.offsetParent && box(item).width);
        for (const item of items) { if (item.scrollWidth > item.clientWidth + 1 && getComputedStyle(item).overflow !== "visible") bad.push("clipped " + item.textContent.slice(0, 30)); if (box(item).right > paneBox.right + 1) bad.push("outside " + item.textContent.slice(0, 30)); }
        for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
          if (items[a].contains(items[b]) || items[b].contains(items[a])) continue;
          const x = box(items[a]), y = box(items[b]);
          if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) bad.push("overlap " + items[a].textContent.slice(0, 20) + " / " + items[b].textContent.slice(0, 20));
        }
        const editor = document.querySelector('[data-testid="style-editor"]');
        if (box(barElement).bottom > box(editor).top + 1) bad.push("bar overlaps the editor");
        return bad;
      });
      if (problems.length) failures.push([lang, width, problems]);
    }
  }
  assert.deepEqual(failures, [], JSON.stringify(failures));
  assert.match(await bar.innerText(), /Lưu phiên bản mới/);
  assert.match(await bar.innerText(), /Hủy thay đổi/);
  ok("Layout 667×375, 1024×768, 1920×1080 in EN and VI: nothing overlaps, nothing is cut");
  await P.setViewportSize({ width: 1440, height: 900 });

  // ---- 12. Simple has nothing of this -----------------------------------------------------------------------------------------------------------------------
  await language("en");
  await P.getByTestId("personal-edit-switch").click();
  await menuItem(P, "menu-view-simple");
  await P.waitForTimeout(400);
  for (const id of ["personal-edit-bar", "personal-edit-switch", "edit-as-mine", "editor-pane"]) assert.equal(await P.getByTestId(id).count(), 0, id + " does not exist in Simple");
  await shot("06-simple-none");
  ok("Simple Mode: no edit feature at all");
  writeFileSync(resolve(out, `${engine}-r24-report.json`), JSON.stringify({ engine, log }, null, 2));
});
