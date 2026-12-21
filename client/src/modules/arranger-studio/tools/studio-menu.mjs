// R17B: the project actions (New, Open, Save As, Import, Export) moved from loose toolbar buttons into the File menu. This opens the menu when the item is
// not visible and clicks it, so every check drives the same real controls a person uses.
const owner = { "save-my-style": "file", "new-project": "file", "open-project": "file", "save-copy": "file", "import-file": "file", "export-menu": "file", "export-midi-menu": "file", "export-project-menu": "file", "menu-load-style": "file", "menu-save-project": "file",
  "menu-rename": "edit", "menu-reset-transpose": "edit", "menu-reset-mixer": "edit", "menu-copy-clip": "edit", "menu-cut-clip": "edit", "menu-paste-clip": "edit", "menu-duplicate-clip": "edit", "menu-delete-clip": "edit", "menu-delete-track": "edit", "menu-key-commands": "edit", "menu-preferences": "edit",
  "menu-view-simple": "view", "menu-view-song": "view", "menu-view-editor": "view", "menu-view-studio": "view", "menu-view-mixer": "view", "menu-view-inspector": "view", "menu-view-light": "view", "menu-view-dark": "view",
  "menu-midi-setup": "tools", "menu-ai": "tools", "menu-midi-settings": "tools", "menu-copy": "edit", "menu-cut": "edit", "menu-paste": "edit", "menu-duplicate": "edit", "menu-delete": "edit", "menu-audio-setup": "tools", "menu-help-guide": "help" };
export async function menuItem(page, testId) {
  const item = page.getByTestId(testId);
  if (!(await item.isVisible())) await page.getByTestId(`menu-${owner[testId]}`).click();
  await item.click();
}
