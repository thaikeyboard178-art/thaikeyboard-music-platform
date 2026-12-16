const { chromium } = require(
  process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core"
);
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.ARRANGER_CHROMIUM,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  // Use only against a freshly seeded local style-server-testbed with one published Factory style.
  const url = "http://127.0.0.1:" + Number(process.env.ARRANGER_TESTBED_PORT);
  let p;
  try {
    async function create(user) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      page.setDefaultTimeout(40000);
      await page
        .context()
        .addCookies([{ name: "tk-test-user", value: user, url }]);
      page.on("dialog", d => d.accept());
      page.on("pageerror", e => console.log(e.message));
      await page.goto(url + "/arranger-studio");
      return page;
    }
    const id = k => p.getByTestId(k),
      btn = name => p.getByRole("button", { name, exact: true }),
      menu = async k => {
        await id("menu-file").click();
        await id(k).click();
      };
    const lib = async () => {
      if (!(await id("styles-dialog").isVisible()))
        await menu("menu-load-style");
      await id("studio-library").waitFor();
    };
    p = await create("member");
    await lib();
    const name = "R20-" + Date.now();
    await p.locator('button[aria-label^="Load Style "]').first().click();
    await id("styles-dialog").waitFor({ state: "detached" });
    await menu("save-my-style");
    await p.locator("[name=name]").fill(name);
    await p.locator("[name=tempo]").fill("99");
    await p.locator(".r20-strip input[type=number]").first().fill("-7");
    await btn("Save Style").click();
    await btn("Load Style " + name).waitFor();
    console.log("saved");
    await btn("Favorite " + name).click();
    await p
      .locator('button[aria-pressed=true][aria-label="Favorite ' + name + '"]')
      .waitFor();
    await btn("Favorites").click();
    await btn("Load Style " + name).click();
    await id("styles-dialog").waitFor({ state: "detached" });
    await id("style-banner").filter({ hasText: name }).waitFor();
    console.log("loaded in simple");
    await id("menu-view").click();
    await id("menu-view-studio").click();
    await lib();
    await btn("My Styles").click();
    const row = p
      .locator("li[data-style-id]")
      .filter({ hasText: name })
      .first();
    await row.getByText("Update", { exact: true }).click();
    await p.locator("[name=tempo]").fill("110");
    await btn("Save revision").click();
    await row.getByText(/110 BPM/).waitFor();
    console.log("studio update");
    const current = p;
    const download = async trigger => {
      const [file] = await Promise.all([
        p.waitForEvent("download", { timeout: 120000 }),
        trigger(),
      ]);
      return require("node:fs").readFileSync(await file.path());
    };
    await id("styles-close").click();
    const json = await download(() => menu("export-project-menu"));
    const saved = JSON.parse(json);
    const pin = saved.project?.style ?? saved.style;
    assert.match(pin.styleId, /^my_/);
    assert.equal(pin.revision, 1);
    console.log("Revision 1 pinned after update");
    p = await create("member");
    await lib();
    await btn("My Styles").click();
    await btn("Preview " + name).click();
    await id("preview-status").waitFor();
    await btn("Stop preview " + name).click();
    await p
      .locator("li[data-style-id]")
      .filter({ hasText: name })
      .getByText("Submit to THAIKEYBOARD")
      .click();
    await p.getByText("Submitted for review").waitFor();
    console.log("second browser + preview + consent");
    p = await create("teacher");
    await lib();
    await btn("My Styles").click();
    await p.getByText("0 / 5 Styles").waitFor();
    assert.equal(await btn("Load Style " + name).count(), 0);
    console.log("isolated");
    p = await create("admin");
    await p.goto(url + "/admin");
    await p
      .getByRole("navigation", { name: "Quản trị" })
      .getByRole("link", { name: "Style Manager", exact: true })
      .click();
    await p.getByRole("tab", { name: "Quản lý kho" }).click();
    const panel = id("catalog-admin");
    await panel
      .locator("li[data-style-id]")
      .first()
      .getByText("▶ Nghe")
      .click();
    await panel.getByText("■ Dừng nghe").click();
    await panel.locator("summary").filter({ hasText: "Submissions" }).click();
    const submission = panel
      .locator("details .row-actions")
      .filter({ hasText: name });
    await submission.getByText("▶ Nghe").click();
    await panel.getByText("■ Dừng nghe").click();
    await submission.getByText("Nhận và mở bản nháp").click();
    await p
      .locator(".saved-editor-wrap")
      .getByLabel("Chuỗi hợp âm của Style")
      .waitFor();
    console.log("Admin preview and draft opened");
    p = current;
    await lib();
    await btn("My Styles").click();
    await row.getByText("Delete", { exact: true }).click();
    await row.waitFor({ state: "detached" });
    await id("styles-close").click();
    await p.reload();
    await id("import-input").setInputFiles({
      name: "roundtrip.tkarranger.json",
      mimeType: "application/json",
      buffer: json,
    });
    await id("style-banner").filter({ hasText: name }).waitFor();
    await id("play").click();
    await p.waitForFunction(() =>
      document
        .querySelector('[data-testid="play"]')
        ?.classList.contains("is-on")
    );
    await id("stop").click();
    for (const format of ["wav", "mp3"]) {
      await menu("export-menu");
      await id("export-format-" + format).check();
      const data = await download(() => id("export-wav-all").click());
      assert.ok(data.length > 10000);
      if (format === "wav") {
        assert.equal(data.subarray(0, 4).toString(), "RIFF");
        assert.ok(data.subarray(100).some(n => n > 0));
      }
      console.log("Pinned revision after delete", format, data.length);
      if (await id("export-dialog").isVisible())
        await p.keyboard.press("Escape");
    }
  } catch (e) {
    console.log(e.stack);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
