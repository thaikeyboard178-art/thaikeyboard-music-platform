// node check-r20o-toolbar.mjs <outside-repo-output> with the R20N test bed environment.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { runStudioCheck } from "./check-r20n-ui.mjs";

function geometry(bar) {
  const groups = [...bar.querySelectorAll(":scope > .re-group")];
  const controls = [...bar.querySelectorAll("button,select,input")];
  const errors = [], range = document.createRange();
  const bounds = el => el.getBoundingClientRect();
  const top = bounds(controls[0]).top;
  const metrics = controls.map((el, i) => {
    const r = bounds(el), s = getComputedStyle(el), id = el.dataset.testid;
    if (i && bounds(controls[i-1]).right > r.left) errors.push(id + " overlap");
    if (Math.abs(top-r.top) > 1 || Math.abs(r.height-28) > 1 || r.top < bounds(bar).top || r.bottom > bounds(bar).bottom)
      errors.push(id + " alignment");
    const inner = r.width - ["paddingLeft","paddingRight","borderLeftWidth","borderRightWidth"].reduce((a,k) => a + parseFloat(s[k]),0);
    const icon = el.querySelector("svg");
    if (icon && (bounds(icon).width !== 16 || bounds(icon).height !== 16)) errors.push(id + " icon");
    const available = inner - [...el.children].filter(c => c.matches("svg,.re-lamp")).reduce((a,c) => a + bounds(c).width,0)
      - (el.childNodes.length > 1 && icon ? parseFloat(s.columnGap) : 0);
    let mirror;
    if (el.matches("input,select")) {
      mirror = document.createElement("span");
      mirror.style.cssText = "position:fixed;visibility:hidden;white-space:pre";
      mirror.style.font = s.font;
      mirror.style.letterSpacing = s.letterSpacing;
      mirror.textContent = el.selectedOptions?.[0]?.textContent ?? el.value;
      document.body.append(mirror);
    }
    const node = mirror ?? [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (node) range.selectNodeContents(node);
    const width = node ? range.getBoundingClientRect().width : 0;
    mirror?.remove();
    if (width > available + 1 || !Number.isFinite(available)) errors.push(id + " clipped");
    return [id,r.top,r.height,width,available];
  });
  const gaps = groups.slice(1).map((g,i) => bounds(g).left - bounds(groups[i]).right);
  if (groups.length !== 6 || gaps.some(g => Math.abs(g-8) > .01)) errors.push("groups");
  if (document.documentElement.scrollWidth > innerWidth || bounds(bar).right > innerWidth) errors.push("page overflow");
  return { errors, metrics, gaps };
}

await runStudioCheck(async (page, output) => {
  const by = id => page.getByTestId(id);
  const bar = by("recording-tools");
  const tools = ["select", "range", "split", "glue", "erase", "draw"];
  const phase = value => page.waitForFunction(v => document.querySelector('[data-testid="studio-transport"]').dataset.phase === v, value);
  const snap = by("snap-toggle");
  const quantize = () => by("quantize-group").locator("button,select,input").evaluateAll(ns => ns.map(n => n.disabled));
  for (const lang of ["en", "vi"]) {
    await by("lang-"+lang).click();
    const labels = (lang === "vi" ? "Chọn Vùng Tách Nối Tẩy Vẽ" : "Select Range Split Glue Erase Draw").split(" ");
    await by("menu-edit").click();
    for (const [id, word] of [["cut",lang==="vi"?"Cắt":"Cut"],["delete",lang==="vi"?"Xóa":"Delete"]]) {
      assert.ok((await by("menu-"+id).innerText()).includes(word));
      assert.ok(!labels.includes(word));
    }
    await page.keyboard.press("Escape");
    for (const [width,height] of [[1920,1080],[1280,800],[1024,768],[667,375]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(async () => { await document.fonts.ready; await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); });
      const result = await bar.evaluate(geometry);
      console.log(lang, width, JSON.stringify(result));
      assert.deepEqual(result.errors, []);
      assert.equal(result.metrics.length, 17);
      assert.equal(await bar.locator(".re-sep,.re-group-label").count(),0);
      assert.deepEqual(await by("tool-group-clip").locator("button").allInnerTexts(),labels);
      assert.doesNotMatch(await bar.innerText(), /\b(clip|snap|grid|zoom|panel)\b/i);
      assert.deepEqual(await quantize(), [true,true,true]);
      await bar.evaluate(b => b.scrollLeft=0);
      await page.mouse.move(1,1);
      await page.screenshot({path:resolve(output,lang+"-"+width+".png")});
      if (width === 1920) {
        await by("track-area").screenshot({ path: resolve(output, "tracks-"+lang+".png") });
        await page.screenshot({path:resolve(output,"modes-"+lang+".png"), clip:{x:0,y:0,width,height:540}});
        await by("menu-edit").click();
        await by("menu-key-commands").click();
        await by("keys-dialog").locator(".as-dialog-card").screenshot({path:resolve(output,"keys-"+lang+".png")});
        await by("keys-done").click();
        await by("re-splitTool").hover();
        await by("tooltip").waitFor();
        const tip = await by("tooltip").innerText();
        if (lang === "vi") assert.ok(tip.includes("Tách") && tip.includes("Tách clip tại vị trí bấm."), tip);
        await page.mouse.move(1,1);
      }
      await by("toggle-inspector").scrollIntoViewIfNeeded();
      assert.ok(await by("toggle-inspector").evaluate(el => el.getBoundingClientRect().right <= innerWidth));
      await by("re-selectTool").focus();
      for (const index of [1,2,3,4,5,0]) {
        await page.keyboard.press("123458"[index]);
        const active = by("re-"+tools[index]+"Tool");
        assert.equal(await active.getAttribute("aria-pressed"),"true");
        assert.equal(await by("tool-group-clip").locator('[aria-pressed="true"]').count(),1);
        assert.match(await active.evaluate(n => getComputedStyle(n).boxShadow), /-2px/);
      }
      const lamp = () => snap.locator(".re-lamp").evaluate(n=>getComputedStyle(n).backgroundColor);
      const initial = await lamp(), pressed = await snap.getAttribute("aria-pressed");
      await snap.click();
      assert.notEqual(await lamp(), initial);
      assert.notEqual(await snap.getAttribute("aria-pressed"), pressed);
      await page.keyboard.press("g");
      assert.equal(await lamp(), initial);
      assert.equal(await snap.getAttribute("aria-pressed"), pressed);
      await page.keyboard.press("Space"); await phase("playing");
      await page.keyboard.press("Space"); await phase("paused");
      assert.equal(await snap.getAttribute("aria-pressed"),pressed);
      await page.keyboard.press("Shift+Space"); await phase("stopped");
      await page.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().click();
      assert.deepEqual(await quantize(),[false,false,false]);
      await by("chord-block").first().click();
      assert.deepEqual(await quantize(),[true,true,true]);
      await page.keyboard.press("Escape");
      console.log("PASS",lang,width,height);
    }
    await page.setViewportSize({width:1440,height:900});
  }
});
