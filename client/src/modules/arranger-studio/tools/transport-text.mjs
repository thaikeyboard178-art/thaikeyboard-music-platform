// reviewer 22/12: đo tràn chữ bằng bề rộng chữ thật
// The 1 CSS px allowance applies only to text. Compare geometry without rounding.
export async function measureTransportText(page, label) {
  const result = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="studio-transport"]');
    const cells = [], errors = [], boxes = [];
    const range = document.createRange();
    const widthOf = node => {
      range.selectNodeContents(node);
      return range.getBoundingClientRect().width;
    };
    // Native controls and generated compact labels have no selectable text node.
    function mirror(value, style) {
      const span = document.createElement("span");
      span.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;white-space:pre";
      for (const key of ["fontFamily", "fontSize", "fontStyle", "fontWeight", "fontStretch", "fontVariantNumeric", "letterSpacing", "textTransform"])
        span.style[key] = style[key];
      span.textContent = value;
      document.body.append(span);
      try { return widthOf(span); } finally { span.remove(); }
    }
    for (const frame of root.querySelectorAll(".as-frame")) {
      const f = frame.getBoundingClientRect();
      for (const n of frame.querySelectorAll(".as-vbox, .as-tlabel, button, select, input")) {
        const cs = getComputedStyle(n), r = n.getBoundingClientRect();
        if (!r.width || !r.height || cs.visibility === "hidden" || n.closest(".as-sr,[popover]:not(:popover-open)")) continue;
        const name = n.dataset.testid || n.getAttribute("aria-label") || n.textContent.trim();
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
          errors.push(name + " outside viewport");
        if (r.left < f.left || r.right > f.right || r.top < f.top || r.bottom > f.bottom)
          errors.push(name + " outside frame");
        for (const b of boxes) {
          const dx = Math.min(b.r.right, r.right) - Math.max(b.r.left, r.left);
          const dy = Math.min(b.r.bottom, r.bottom) - Math.max(b.r.top, r.top);
          if (dx > 0 && dy > 0) errors.push(name + " overlaps " + b.name + " by " + dx + "x" + dy);
        }
        boxes.push({ r, name });
        const inner = r.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)
          - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        let text;
        if (n.tagName === "SELECT") text = mirror(n.selectedOptions[0]?.textContent ?? "", cs);
        else if (n.tagName === "INPUT") text = mirror(n.value, cs);
        else if (n.dataset.compact && parseFloat(cs.fontSize) === 0)
          text = mirror(n.dataset.compact, getComputedStyle(n, n.matches(".as-tlabel") ? "::before" : "::after"));
        else {
          const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
          const rects = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent.trim() || node.parentElement.closest(".as-sr,[hidden]")) continue;
            range.selectNodeContents(node);
            const box = range.getBoundingClientRect();
            if (box.width) rects.push(box);
          }
          if (!rects.length) continue;
          text = Math.max(...rects.map(b => b.right)) - Math.min(...rects.map(b => b.left));
        }
        const overflow = text - inner;
        cells.push({ name, text, inner, overflow });
        if (!Number.isFinite(overflow) || overflow > 1) errors.push(name + " text excess " + overflow + "px");
      }
    }
    if (!cells.length) errors.push("No Transport text measured");
    return { cells, errors };
  });
  console.log("Transport px", label, JSON.stringify(result));
  return result.errors;
}
