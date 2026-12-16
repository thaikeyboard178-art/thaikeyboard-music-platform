import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";

// For check-r18-multitrack's fresh local testbed only. The remainder of that
// workflow now exercises a pinned, deleted revision through save and export.
export async function checkPersonal(page, origin, check) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  await menuItem(page, "save-my-style");
  const name = "Fixture Pop R18 personal";
  await page.locator('.r20-form [name="name"]').fill(name);
  await page.locator(".r20-strip input[type=number]").first().fill("-6");
  await page.getByRole("button", {name:"Save Style", exact:true}).click();
  const row = page.locator('li[data-style-id^="my_"]').filter({hasText:name});
  await row.waitFor();
  const id = await row.getAttribute("data-style-id");
  await row.getByRole("button",{name:"Load Style "+name,exact:true}).click();
  await page.getByTestId("style-banner").filter({hasText:name}).waitFor({timeout:15000});
  const url = origin + "/api/styles/personal";
  const post = (action, revision) => page.request.post(url, {
    headers: {Origin:origin, "X-Member-Account":"test-member-b"},
    data: {id, action, revision, name:"Replacement"}
  });
  assert.equal((await post("rename",1)).status(),200);
  assert.equal((await post("delete",2)).status(),200);
  assert.equal((await (await page.request.get(url)).json()).styles.length,0);
  check("R20 • Simple loads a personal revision before rename and deletion");
}
