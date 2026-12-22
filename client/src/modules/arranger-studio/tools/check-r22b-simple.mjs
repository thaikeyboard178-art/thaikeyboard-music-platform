import assert from "node:assert/strict";
import {resolve} from "node:path";
import {runStudioCheck} from "./check-r20n-ui.mjs";
import {menuItem} from "./studio-menu.mjs";

await runStudioCheck(async (page,out)=>{
  const by=id=>page.getByTestId(id);
  const phase=v=>page.waitForFunction(x=>document.querySelector('[data-testid="studio-transport"]').dataset.phase===x,v);
  const blocked=["record","recording-tools","transport-export","import-input","import-file","export-project-menu","export-menu","export-midi-menu","menu-view-editor","menu-ai","save-my-style","menu-midi-settings","menu-audio-setup","menu-view-inspector","menu-delete-track","quantize-group","menu-tools","mixer-reset","bus-pan"];
  const check=async()=>assert.deepEqual(await page.locator(blocked.map(id=>'[data-testid="'+id+'"]').join(",")+ ',[data-lane-kind="midi"],[data-lane-kind="audio"],.r20-tabs,input[type=file]').evaluateAll(ns=>ns.map(n=>n.dataset.testid||n.className)),[]);
  const state=()=>page.evaluate(()=>{const p=Object.entries(localStorage).find(([k])=>k.includes(".project.v1."));const {clips,recTracks}=JSON.parse(p[1]);return {clips,recTracks};});
  const baseline=await state();
  assert(baseline.clips[0].notes.length>0);
  for(const lang of ["en","vi"])for(const [width,height] of [[1920,1080],[667,375]]){
    await page.setViewportSize({width,height});
    await by("lang-"+lang).click();
    await menuItem(page,"menu-view-simple");
    await by("mode-simple-ui").waitFor();
    await check();
    for(const m of ["file","edit","view","help"]){
      await by("menu-"+m).click();await check();await page.keyboard.press("Escape");
    }
    await menuItem(page,"menu-load-style");
    await by("studio-library").waitFor(); await check();
    assert(!/20 MiB|My Styles|Style của tôi/.test(await by("studio-library").innerText()));
    await by("styles-close").click();
    await by("styles-dialog").waitFor({state:"hidden"});
    for(const k of ["r","q","g","8","3","Delete","Control+d"])await page.keyboard.press(k);
    await check();
    if(await by("toggle-mixer").getAttribute("aria-expanded")!=="true")await by("toggle-mixer").click();
    const pressed=()=>by("bus-mute").getAttribute("aria-pressed");
    await by("mixer-bus").waitFor(); await check();
    const before=await pressed(); await by("bus-mute").click();assert.notEqual(await pressed(),before);
    await by("bus-mute").click();await by("toggle-mixer").click();
    const chord=width===667?"Dm":"F";
    await by("quick-open").click();await by("quick-text").fill(chord+" | G7 | C | Am");
    await by("quick-apply").click();await by("quick-text").waitFor({state:"detached"});
    assert((await by("lane-chords").innerText()).includes(chord));
    const blocks=by("timeline-strip").locator("[data-block]");
    const n=await blocks.count();
    await page.locator('[data-testid^="add-"]').first().click();
    assert.equal(await blocks.count(),n+1);
    await by("count-in").selectOption("0");
    await by("play").focus();await page.keyboard.press("Space");await phase("playing");
    await page.keyboard.press("Shift+Space");await phase("stopped");
    await by("save-project").click();assert.deepEqual(await state(),baseline);
    await page.screenshot({path:resolve(out,lang+width+".png")});
    await menuItem(page,"menu-view-studio");
    await by("recording-tools").waitFor();await by("clip").first().waitFor();
    await by("save-project").click();assert.deepEqual(await state(),baseline);
    console.log("PASS",lang,width);
  }
});
