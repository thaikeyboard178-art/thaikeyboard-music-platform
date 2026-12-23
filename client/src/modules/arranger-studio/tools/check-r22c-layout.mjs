// Run with R22C_WEBKIT=1 for WebKit. Screenshots and measurements stay outside Git.
import assert from "node:assert/strict";
import { runStudioCheck } from "./check-r20n-ui.mjs";
import { menuItem } from "./studio-menu.mjs";
import { measureTransportText } from "./transport-text.mjs";

await runStudioCheck(async (p, out) => {
  const failures = [];
  for (const lang of ["en","vi"]) for (const mode of ["simple","studio"]) {
    await p.getByTestId("lang-"+lang).click();
    await menuItem(p,"menu-view-"+mode);
    for (const [width,height] of [[844,390],[922,412],[667,375],[1024,768],[1280,800],[1920,1080]]) {
      const id = lang + mode + width;
      await p.setViewportSize({width,height});
      await p.evaluate(async () => { await document.fonts.ready; });
      await p.waitForTimeout(160);
      await p.screenshot({path:out+"/"+id+".png"});
      const errors = await measureTransportText(p,id);
      const metrics = await p.evaluate(({mode,width}) => {
        const $ = s => document.querySelector(s);
        const box = n => n.getBoundingClientRect();
        const visible = s => [...document.querySelectorAll(s)].filter(n=>box(n).width);
        const bad = [];
        const check = (ok,msg) => { if (!ok) bad.push(msg); };
        const spread = arr => Math.max(...arr)-Math.min(...arr);
        const group = $(".as-ta-tools"), palette = $(".as-add-sections"), first = $(".as-column-one");
        const start = box($(".as-ta-corner")).right;
        const offset = box(palette).left-start;
        check(!/SECTIONS|LOOP LENGTH/.test(group.innerText),"old label");
        for(const b of visible(".as-add-section")) check(getComputedStyle(b).borderTopWidth==="0px","coloured border");
        if(width>=1024) {
          check(Math.abs(offset)<=1,"column "+offset);
          check(box(first.firstElementChild).right<=start && first.scrollWidth<=first.clientWidth+1,"first group "+first.scrollWidth+"/"+first.clientWidth);
          const bar = $(".as-trackarea > .re-bar");
          if(mode==="studio") check(bar.scrollWidth<=bar.clientWidth && box($('[data-testid="toggle-inspector"]')).right<=box(bar).right,"toolbar "+bar.scrollWidth+"/"+bar.clientWidth);
        }
        if(mode==="simple") check(Math.abs(box(group.querySelector(".re-group")).right-box(group).right)<=1,"zoom");
        const scroll = $(".as-ta-scroll"), tab = $(".as-mixer-tab");
        check(box(scroll).right<=box(tab).left,"mixer");
        const labels = visible(".as-frame .as-tlabel");
        const values = visible(".as-frame .as-vbox,.as-frame .as-adjust,.as-frame .as-tempo:not([popover]),.as-frame select,.as-frame .as-toggle,.as-frame [data-testid=transport-export]");
        const tops=values.map(v=>box(v).top), heights=values.map(v=>box(v).height);
        check(spread(labels.map(n=>box(n).bottom))<=1 && spread(labels.map(n=>parseFloat(getComputedStyle(n,getComputedStyle(n).fontSize==="0px"?"::before":null).fontSize)))===0,"label");
        check(spread(tops)<=1 && spread(heights)<=1,"value "+tops+" "+heights);
        const sample = document.createElement("span");
        sample.style.cssText="position:fixed;visibility:hidden;white-space:pre";
        document.body.append(sample);
        const brand=getComputedStyle($(".arranger-studio")).getPropertyValue("--as-brand");
        sample.style.color=brand;
        const accent=getComputedStyle(sample).color;
        for(const n of visible(".as-toolbar button")) check((getComputedStyle(n).backgroundColor===accent)===n.matches(".as-save"),"accent "+n.className);
        for(const n of visible(".as-toolbar button,.as-ta-tools button,.as-trackarea > .re-bar button,.as-trackarea > .re-bar select,.as-transport select")){
          const cs=getComputedStyle(n);
          if(n.tagName==="SELECT"){
            sample.style.font=cs.font;
            sample.style.letterSpacing=cs.letterSpacing;
            const room=box(n).width-["paddingLeft","paddingRight","borderLeftWidth","borderRightWidth"].reduce((a,k)=>a+parseFloat(cs[k]),0);
            for(const opt of n.options) if(!opt.disabled) {
              sample.textContent=opt.text;
              check(box(sample).width<=room+1,n.dataset.testid+" "+opt.text+" "+box(sample).width+"/"+room);
            }
          } else check(n.scrollWidth<=n.clientWidth+1,"clip "+n.dataset.testid);
        }
        sample.remove();
        const thumb=[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch{return []}}).find(r=>r.selectorText?.includes(".as-seek::-webkit-slider-thumb") && r.style.background.includes("var(--as-brand)"));
        check(thumb && getComputedStyle($(".as-seek")).webkitAppearance==="none","thumb");
        return {offset,bad};
      },{mode,width});
      errors.push(...metrics.bad);
      console.log(id,metrics.offset,JSON.stringify(errors));
      if(errors.length) failures.push([id,errors]);
    }
  }
  assert.deepEqual(failures,[]);
});
