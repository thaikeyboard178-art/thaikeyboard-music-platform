# MT-05V2-R20I — Audit: no tooltip in menus

Source: `mt-05v2-arranger-studio` @ `e90c4e4` (code = `135c835`). Bug: Codex hold on V22 (`MT-05V2-R20H-STAGING.md`): Edit ▸ hover on the locked "Reset Transpose" showed a lock-reason tooltip that covered the next two items; 8 locked items in the Edit menu did the same. Owner rule (17/12): while a menu or popup is open, no tooltip may cover it.

## Fix (`ui/tips.ts`, `ui/Tooltip.tsx`)
1. `isInMenu(element)`: anything inside `role=menu / menubar / menuitem / menuitemradio / menuitemcheckbox / listbox / option`, `.as-menu-list`, `.as-trackmenu`, `.as-menubar` (File, Edit, View, Tools, Help, the track ⋯ menu including its colour swatches) → `applyTipPolicy(info, locked, inMenu)` returns nothing, whether it is a lock reason (A) or a listed term (B). A locked item is only dimmed.
2. `isMenuOpen()` (a `role=menu` / `listbox` / `.as-menu-list` / `.as-trackmenu` in the page, or a `[aria-haspopup][aria-expanded=true]` button): while true, `TooltipLayer` neither schedules nor shows a tooltip anywhere on the page, and hides a pending one.
3. R20F rules for controls outside menus are unchanged (tests confirm).

Review of the other menus and drop-downs in Module 5: the Studio has exactly two menu kinds, the menu bar (`role=menubar`, lists in a portal with `role=menu`) and the track ⋯ menu (`role=menu`, also the right-click menu); both are covered by the same selectors. Native `<select>` lists (Loop, Count-in, grid, Admin pickers) are drawn by the browser and show no tooltip. The sound picker and Style dialog are dialogs, not menus: their controls follow the R20F rules.

## Tests
- Vitest `ui/tips.test.ts` (+4): menu items get nothing for both A and B, R20F unchanged outside menus, `isInMenu` selectors, `isMenuOpen`.
- Chromium `check-r17b-ux`: the old expectation "a disabled menu item says why" (R20D) is replaced per the owner rule (17/12) by "no tooltip"; new section 8c hovers every item (enabled and locked, 520 ms each) in File (10), Edit (12, 8 locked), View (6), Tools (3), Help (1) and the track menu (5 items + a colour swatch): 0 `role=tooltip`; also hovers Play (outside) with each menu open: 0 tooltips. Screenshot of Edit with Reset Transpose locked and hovered: `…/scratchpad/deliver/r20i/r20i-edit-menu-reset-transpose-locked.png` (outside Git).
- Negative control: the same check against the old `tips.ts` / `Tooltip.tsx` fails at "R20I: the locked Reset Transpose shows no tooltip" (`r20i-negative.log`, exit 1).

## Runs (foreground; logs in `/tmp/claude-0/s/060944055288/scratchpad/r17b`; `ARRANGER_CORE_SOUND_ASSETS=…/sound/sound-assets-r18c`)
| Run | Log | Result |
|---|---|---|
| tsc | `regress-r20i/tsc.log` | exit 0 |
| Vitest Module 5 | `regress-r20i/vitest-arranger.log` | exit 0 |
| Vitest full | `regress-r20i/vitest-full.log` | exit 0 |
| build:sites | `regress-r20i/build-sites.log` | exit 0 |
| test:sites | `regress-r20i/test-sites.log` | exit 0 |
| check-r17b-ux ×3 | `r20i-ux1.log`, `r20i-ux2.log`, `r20i-ux3.log` | 14/14 each, exit 0 |
| check-r18-multitrack | `r20i-r18.log` | 37/37, exit 0 |
| check-r18b-workflow | `r20i-r18b.log` | 22/22, exit 0 |

Not counted (kept): `r20i-try1.log` (first pass, 14/14 exit 0), `r20i-negative.log` (deliberate failure), `r20i-ux3-attempt-timeout150.log` and the first ux1/ux2 attempts (my own `timeout 150` cut them off before they finished; rerun with a longer timeout, no code change).

## Limits
- Popups that are not menus (sound picker, Style dialog, chord popup) still follow the R20F rules for their own controls.
