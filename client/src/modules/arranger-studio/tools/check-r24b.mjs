// MT-05V2-R24B acceptance (Chromium; R22C_WEBKIT=1 for WebKit): why a track is silent for a chord, the Simple "Song length" select, the Transport font,
// and the language of notices. Same real Studio / Worker / D1 test bed and fixture as check-r20n-ui.mjs. Screenshots and the report stay outside Git.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… [R22C_WEBKIT=1] node check-r24b.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runStudioCheck } from "./check-r20n-ui.mjs";
import { menuItem } from "./studio-menu.mjs";

const vietnamese = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

await runStudioCheck(async (P, out) => {
  const log = [];
  const ok = (name, detail = "") => { log.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };
  const origin = new URL(P.url()).origin;
  const engine = process.env.R22C_WEBKIT ? "webkit" : "chromium";
  const shot = name => P.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  const ed = P.getByTestId("style-editor");
  const language = async lang => { await P.getByTestId("lang-" + lang).click(); await P.waitForTimeout(200); };
  const openEditor = async () => { await menuItem(P, "menu-view-editor"); await P.getByTestId("editor-pane").waitFor(); await ed.waitFor({ timeout: 30000 }); };
  const setChords = async text => {
    await menuItem(P, "menu-view-song");
    await P.getByTestId("lane-chords").waitFor({ timeout: 30000 });
    if (!(await P.getByTestId("quick-text").isVisible().catch(() => false))) await P.getByTestId("quick-open").click();
    await P.getByTestId("quick-text").fill(text);
    await P.getByTestId("quick-apply").click();
    await P.getByTestId("quick-text").waitFor({ state: "detached" });
  };
  const sizes = [[667, 375], [1920, 1080]];
  const clippedIn = selector => P.evaluate(sel => [...document.querySelectorAll(sel)].filter(item => item.offsetParent && item.scrollWidth > item.clientWidth + 1 && getComputedStyle(item).overflow !== "visible" && getComputedStyle(item).textOverflow !== "ellipsis").map(item => (item.textContent || item.getAttribute("aria-label") || "").slice(0, 30)), selector);

  // ---- 1. a Personal Style with a track that plays on 7th chords only (the shape of the Yamaha "Root" tracks) --------------------------------------------
  await language("en");
  await openEditor();
  await P.getByTestId("edit-as-mine").click();
  await P.locator('.r20-form [name="name"]').fill("R24B My Style");
  await P.getByRole("button", { name: "Save Style", exact: true }).click();
  await P.waitForFunction(() => document.querySelector('[data-testid="personal-edit-switch"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 30000 });
  const idText = async () => (await P.getByTestId("personal-edit-id").textContent()).trim();
  const first = await idText();
  const styleId = first.split("@")[0];
  const stored = await (await P.request.get(`${origin}/api/styles/${styleId}`)).json();
  const edited = JSON.parse(JSON.stringify(stored.document.style));
  const main = edited.sections["main-a"];
  const trackId = [...new Set(main.events.filter(event => event.kind === "casm-note").map(event => event.trackId))][0];
  assert(trackId, "main-a has a CASM track");
  for (const type of Object.keys(edited.sections)) for (const event of edited.sections[type].events) if (event.trackId === trackId && event.rule) event.rule = { ...event.rule, enabledChordBits: [19] };
  const post = await P.request.post(`${origin}/api/styles/personal/edit`, { headers: { Origin: origin, "X-Member-Account": "test-member-b" }, data: { action: "update", id: styleId, revision: stored.revision, name: "R24B My Style", categoryId: stored.categoryId, tempo: stored.tempo ?? 100, description: "", edited } });
  console.log("API update", post.status(), (await post.text()).slice(0, 200));
  assert.equal(post.status(), 200);
  await P.getByTestId("save-project").click();
  await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
  // The project pins a revision: move the stored project to the revision the API just wrote (what "Save new version" does through the screen).
  await P.evaluate(newRevision => {
    const key = Object.keys(localStorage).find(name => /^thaikeyboard\.arranger-studio\.a\.[0-9a-f]{16}\.project\.v1\./.test(name));
    const project = JSON.parse(localStorage.getItem(key));
    project.style.revision = newRevision;
    localStorage.setItem(key, JSON.stringify(project));
  }, (await post.json()).revision);
  await P.reload();
  await P.getByTestId("arranger-studio").waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] li[data-project-id]').first().getByRole("button", { name: /^Open/ }).click();
  await P.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await openEditor();
  console.log("style now", await idText());
  ok("A Personal Style whose track plays on 7th chords only was stored", `${styleId}, track ${trackId}`);

  // ---- 2. Style Editor: chord C → silent icon + reason; chord C7 → plays ---------------------------------------------------------------------------------
  await setChords("C | C | C | C");
  await openEditor();
  await ed.locator('[data-section-chip="main-a"]').click();
  const row = ed.locator(`[data-vse-track="${trackId}"]`);
  await row.waitFor();
  const label = row.getByTestId("vse-casm-label");
  assert.match(await label.innerText(), /^Plays on 7th chords only$/);
  const silent = row.getByTestId("vse-silent");
  assert.equal(await silent.count(), 1, "the muted icon is shown for C");
  const tip = await silent.getAttribute("data-tip-off");
  assert.match(tip, /^This track does not play on chord C\. It only plays on: C7/);
  assert.equal(await silent.evaluate(el => !!el.querySelector("svg")), true, "the icon is a drawn icon");
  await shot("01-style-editor-C");
  ok("Chord C: label 'Plays on 7th chords only', muted icon, reason names C7", tip);
  await P.mouse.move(2, 2);
  await silent.hover();
  await P.getByTestId("tooltip").waitFor({ state: "visible", timeout: 5000 });
  assert.match(await P.getByTestId("tooltip").innerText(), /This track does not play on chord C\. It only plays on: C7/);
  await shot("01b-tooltip-C");
  ok("Hovering the muted icon shows the reason as a tooltip");
  await setChords("C7 | C7 | C7 | C7");
  await openEditor();
  await ed.locator('[data-section-chip="main-a"]').click();
  assert.equal(await row.getByTestId("vse-silent").count(), 0, "no muted icon on C7");
  assert.match(await row.getByTestId("vse-casm-label").innerText(), /Plays on 7th chords only/);
  await shot("02-style-editor-C7");
  ok("Chord C7: the same label, no muted icon");

  // ---- 3. Vietnamese wording, and a language switch re-words it ------------------------------------------------------------------------------------------
  await setChords("C | C | C | C");
  await openEditor();
  await ed.locator('[data-section-chip="main-a"]').click();
  await language("vi");
  assert.match(await row.getByTestId("vse-casm-label").innerText(), /^Chỉ phát với hợp âm 7$/);
  assert.match(await row.getByTestId("vse-silent").getAttribute("data-tip-off"), /^Track này không phát với hợp âm C\. Chỉ phát với: C7/);
  await shot("03-style-editor-C-vi");
  ok("Vietnamese: 'Chỉ phát với hợp âm 7' and the reason in Vietnamese");
  await language("en");

  // ---- 4. Piano Roll in edit mode: a note on the silent track → one-time notice; out-of-range rows dimmed --------------------------------------------------
  await P.getByTestId("personal-edit-switch").click();
  await ed.getByTestId("vse-editbar").waitFor();
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator(`[data-roll-track="${trackId}"]`).click();
  const lineText = await ed.getByTestId("vse-casm-line").innerText();
  assert.match(lineText, /Plays on 7th chords only/);
  const zones = await ed.getByTestId("vse-fold-zone").count();
  console.log("fold zones", zones);
  if (zones) {
    const zoneTip = await ed.getByTestId("vse-fold-zone").first().getAttribute("data-tip-off");
    assert.match(zoneTip, /^Notes in this area are moved by whole octaves into about [A-G]#?-?\d–[A-G]#?-?\d when played\.$/);
    ok("Rows outside the track's note limit are dimmed, with the octave-fold tooltip", `${zones} zones: ${zoneTip}`);
  } else ok("This track's note limit covers the whole keyboard: no fold zone to dim (unit test covers the zones)");
  const lane = ed.getByTestId("vse-roll-lane");
  await lane.scrollIntoViewIfNeeded();
  const notes = ed.locator('.vse-roll-lane .vse-note.src[data-loop="0"]');
  const before = await notes.count();
  await notes.first().click();
  await ed.getByRole("button", { name: "Duplicate notes", exact: true }).click();
  await P.waitForTimeout(300);
  assert.equal(await notes.count(), before + 1, "a note was added to the silent track");
  const notice = ed.getByTestId("vse-casm-notice");
  await notice.waitFor({ timeout: 5000 });
  assert.match(await notice.innerText(), /^Note added, but this track does not play on chord C\. Change the chord \(e\.g\. C7\) in the Chord Track to hear it\./);
  assert.equal(await P.getByRole("dialog").count(), 0, "the notice is not a popup");
  await shot("04-notice-silent-track");
  ok("A note drawn on the silent track: one small notice in the Piano Roll frame, nothing blocks, the note is kept");
  const kept = await notes.count();
  await notes.first().click();
  await ed.getByRole("button", { name: "Duplicate notes", exact: true }).click();
  await P.waitForTimeout(300);
  assert.equal(await notes.count(), kept + 1);
  assert.equal(await ed.getByTestId("vse-casm-notice").count(), 1, "still one notice");
  ok("The notice is shown once per track and chord, not on every note");
  await language("vi");
  assert.match(await ed.getByTestId("vse-casm-notice").innerText(), /^Nốt đã thêm nhưng track này không phát với hợp âm C\. Đổi hợp âm \(vd C7\) trong Chord Track để nghe\./);
  assert.doesNotMatch(await ed.getByTestId("vse-casm-notice").innerText(), /Note added/);
  await language("en");
  await P.getByTestId("personal-edit-discard").click();
  await P.waitForTimeout(300);
  if ((await P.getByTestId("personal-edit-switch").getAttribute("aria-pressed")) === "true") await P.getByTestId("personal-edit-switch").click();

  // ---- 5. Simple: Song length is one select ---------------------------------------------------------------------------------------------------------------
  // a fresh project on the published fixture, the way a student starts one
  await menuItem(P, "menu-view-song");
  await menuItem(P, "new-project");
  await P.waitForTimeout(400);
  if (!(await P.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(P, "menu-load-style");
  await P.getByTestId("styles-dialog").waitFor();
  await P.getByRole("button", { name: "Load Style Fixture Pop R18", exact: true }).click({ timeout: 30000 });
  await P.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await menuItem(P, "menu-view-simple");
  await P.waitForTimeout(500);
  const select = P.getByTestId("loop-length-select");
  await select.waitFor({ timeout: 15000 });
  assert.equal(await P.getByTestId("loop-length").locator("button").count(), 0, "no length buttons are left");
  for (const lang of ["en", "vi"]) {
    await language(lang);
    const options = await select.locator("option").allInnerTexts();
    assert.deepEqual(options, lang === "en" ? ["4 bars", "8 bars", "12 bars", "16 bars"] : ["4 ô", "8 ô", "12 ô", "16 ô"]);
    assert.equal(await select.getAttribute("aria-label"), lang === "en" ? "Song length" : "Độ dài đoạn nhạc");
  }
  await language("en");
  const bars = async () => P.evaluate(() => document.querySelector('[data-testid="project-bars"], [data-testid="timeline-bars"]')?.textContent ?? "");
  console.log("SELECT before", await select.inputValue(), await select.isDisabled(), JSON.stringify(await P.locator(".as-simple, [data-testid=song-bars]").first().innerText().catch(() => "")).slice(0, 200));
  for (const n of [4, 8, 12, 16]) {
    await select.selectOption(String(n));
    await P.waitForTimeout(1200);
    assert.equal(await select.inputValue(), String(n), "notice: " + await P.locator(".as-notice").allInnerTexts());
    assert.equal(await select.evaluate(el => el.selectedOptions[0].textContent), `${n} bars`);
    assert.match(await P.getByTestId("loop-length").locator(".length-name").innerText(), /^Song length:$/);
    const barsOnTimeline = await P.locator('[data-testid="timeline-ruler"] > *, .as-ruler > *').count().catch(() => 0);
    console.log("LENGTH", n, "ruler cells", barsOnTimeline);
  }
  await select.selectOption("12");
  await shot("05-song-length-en-1440");
  ok("Simple: Song length select offers 4/8/12/16, changes the length, EN and VI texts", `current ${await select.inputValue()}`);
  const layout = [];
  for (const lang of ["en", "vi"]) {
    await language(lang);
    for (const [width, height] of sizes) {
      await P.setViewportSize({ width, height });
      await P.waitForTimeout(300);
      const info = await P.evaluate(() => {
        const label = document.querySelector('[data-testid="loop-length"]');
        const sel = document.querySelector('[data-testid="loop-length-select"]');
        const name = label.querySelector(".length-name");
        const box = el => el.getBoundingClientRect();
        const selBox = box(sel);
        const neighbours = [...document.querySelectorAll(".as-transport select, .as-transport button, .as-simple select, .as-simple button")].filter(item => item !== sel && item.offsetParent && !label.contains(item));
        const overlap = neighbours.filter(item => { const b = box(item); return b.left < selBox.right - 1 && selBox.left < b.right - 1 && b.top < selBox.bottom - 1 && selBox.top < b.bottom - 1; }).map(item => item.textContent.slice(0, 20));
        return { nameShown: !!name && name.offsetParent !== null, text: label.innerText, labelRight: box(label).right, vw: innerWidth, cut: sel.scrollWidth > sel.clientWidth + 1, overlap };
      });
      layout.push({ lang, width, ...info });
      assert(info.labelRight <= info.vw + 1, `the select fits ${lang} ${width}: ${JSON.stringify(info)}`);
      assert.equal(info.cut, false, `no clipped text ${lang} ${width}`);
      assert.deepEqual(info.overlap, [], `no overlap ${lang} ${width}`);
      if (width < 1024) assert.equal(info.nameShown, false, "below 1024 px the name is dropped (aria-label keeps it)"); else assert.equal(info.nameShown, true);
      await shot(`06-song-length-${lang}-${width}x${height}`);
    }
  }
  console.log("LENGTH LAYOUT", JSON.stringify(layout));
  ok("Song length select: fits, no clipped text, no overlap at 667×375 and 1920×1080 in EN and VI; name dropped below 1024 px");
  await P.setViewportSize({ width: 1440, height: 900 });
  await language("en");

  // ---- 6. Transport: the values of Loop and Count-in have the same font as Metronome, Tempo, Transpose ----------------------------------------------------
  await P.getByTestId("mode-studio-ui").click();
  await menuItem(P, "menu-view-song");
  await P.getByTestId("lane-chords").waitFor();
  const fonts = async () => P.evaluate(() => {
    const read = el => { const s = getComputedStyle(el), b = el.getBoundingClientRect(); return { size: s.fontSize, weight: s.fontWeight, family: s.fontFamily, lineHeight: s.lineHeight, centre: Math.round((b.top + b.height / 2) * 2) / 2, text: (el.value !== undefined && el.tagName === "SELECT" ? el.selectedOptions[0]?.textContent : el.value ?? el.textContent)?.trim() }; };
    const root = document.querySelector(".as-transport");
    const pick = sel => [...root.querySelectorAll(sel)].filter(el => el.offsetParent).map(read);
    return { selects: pick("select"), toggles: pick("button.as-toggle"), tempo: pick(".as-tempo input") };
  });
  for (const lang of ["en", "vi"]) {
    await language(lang);
    for (const [width, height] of [[667, 375], [1024, 768], [1920, 1080]]) {
      await P.setViewportSize({ width, height });
      await P.waitForTimeout(300);
      const f = await fonts();
      const all = [...f.selects, ...f.toggles, ...f.tempo];
      const sizesSeen = new Set(all.map(item => `${item.size}/${item.weight}`));
      console.log("TRANSPORT", lang, width, JSON.stringify([...sizesSeen]), all.length);
      assert.equal(sizesSeen.size, 1, `one size and weight for every Transport value (${lang} ${width}): ${JSON.stringify(f)}`);
      await shot(`07-transport-${lang}-${width}x${height}`);
    }
  }
  ok("Transport: Loop, Count-in, Metronome, Tempo and the other values share one font size and weight at 667, 1024 and 1920 px in EN and VI");
  await P.setViewportSize({ width: 1440, height: 900 });
  await language("en");

  // ---- 7. notices follow the language ------------------------------------------------------------------------------------------------------------------------
  const noticeText = () => P.locator(".as-notice").first().innerText().catch(() => "");
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] li[data-project-id]').first().getByRole("button", { name: /^Open/ }).click();
  await P.waitForTimeout(600);
  const opened = await noticeText();
  console.log("NOTICE after Open (EN):", JSON.stringify(opened));
  if (opened) assert.doesNotMatch(opened, vietnamese);
  await language("vi");
  const openedVi = await noticeText();
  console.log("NOTICE after switching to VI:", JSON.stringify(openedVi));
  assert.doesNotMatch(openedVi, /Opened|Exported|Saved/);
  await language("en");
  ok("A notice never stays in the wrong language after EN ↔ VI");

  // ---- 8. English screens hold no Vietnamese; Vietnamese screens hold no known English sentence -------------------------------------------------------------
  const leaks = async (rootSelector, language, withTips) => P.evaluate(([sel, lang, tips]) => {
    const vi = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
    const english = [/\bNote added\b/, /\bOpened\b/, /\bExported\b/, /\bPlays on\b/, /\bThis track does not\b/, /\bSong length\b/, /\bNo unsaved changes\b/, /\bUnsaved changes\b/, /\bView only\b/, /\bFollow cursor\b/];
    const found = new Set();
    const rootElement = document.querySelector(sel) ?? document.body;
    const user = [...rootElement.querySelectorAll("[data-user-text], input, textarea")];
    const walker = document.createTreeWalker(rootElement, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode; const text = node.textContent.trim();
      if (!text || user.some(el => el.contains(node.parentElement))) continue;
      if (lang === "en" ? vi.test(text) : english.some(pattern => pattern.test(text))) found.add(text.slice(0, 70));
    }
    for (const el of rootElement.querySelectorAll("[aria-label],[title],[data-tip-off],[data-tip-body],[data-tip],[placeholder]")) for (const name of tips ? ["aria-label", "title", "data-tip-off", "data-tip-body", "data-tip", "placeholder"] : ["aria-label", "title", "placeholder"]) {
      const value = el.getAttribute(name); if (value && (lang === "en" ? vi.test(value) : english.some(pattern => pattern.test(value)))) found.add(`${name}=${value.slice(0, 70)}`);
    }
    return [...found];
  }, [rootSelector, language, withTips]);
  const userNamed = text => /R24B|Fixture Pop R18|R20N/.test(text);
  const screens = [
    ["simple", () => P.getByTestId("mode-simple-ui").click(), '[data-testid="arranger-studio"]'],
    ["studio-song", async () => { await P.getByTestId("mode-studio-ui").click(); await menuItem(P, "menu-view-song"); }, '[data-testid="arranger-studio"]'],
    ["style-editor", async () => { await P.getByTestId("mode-studio-ui").click(); await openEditor(); for (const tab of ["pattern", "roll", "arrangement"]) { await ed.locator(`[data-mode-tab="${tab}"]`).click(); await P.waitForTimeout(150); } }, '[data-testid="editor-pane"]'],
    ["mixer", async () => { await P.getByTestId("mode-studio-ui").click(); await menuItem(P, "menu-view-song"); await P.keyboard.press("F3"); await P.waitForTimeout(300); }, '[data-testid="arranger-studio"]'],
  ];
  for (const lang of ["en", "vi"]) {
    await language(lang);
    for (const [name, go, sel] of screens) {
      await go();
      await P.waitForTimeout(300);
      const found = (await leaks(sel, lang, name === "style-editor")).filter(text => !userNamed(text));
      console.log("LEAKS", lang, name, JSON.stringify(found));
      assert.deepEqual(found, [], `${lang} ${name}: text in the wrong language`);
    }
  }
  await language("en");
  ok("English screens (Simple, Studio, Style Editor Pattern/Piano Roll/Arrangement, Mixer) hold no Vietnamese; Vietnamese screens hold none of the known English sentences");
  writeFileSync(resolve(out, `${engine}-r24b-report.json`), JSON.stringify({ engine, log, layout }, null, 2));
});
