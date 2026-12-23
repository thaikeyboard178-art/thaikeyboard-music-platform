import "./test-react-global";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EditBar, type EditBarProps } from "../style-editor/EditPanels";
import type { EditApi } from "../style-editor/edit-context";
import { PersonalEditBar, isPersonalId, type PersonalEdit } from "./personal-edit";
import { setLang } from "./i18n";
import { guide } from "./i18n-guide";

/** R24 (owner 23/12) · Level 1: the student edits notes in their own Personal Style; nothing else is offered. */
const none = () => undefined;
const edit = (patch: Partial<PersonalEdit> = {}): PersonalEdit => ({
  cloud: true, personal: true, on: false, dirty: false, saving: false, error: undefined, pendingRevision: undefined, blocked: undefined, draft: undefined, api: undefined,
  setOn: none, startFor: none, save: async () => undefined, discard: none, drop: none, undo: none, redo: none, canUndo: false, canRedo: false, ...patch,
});
const bar = (e: PersonalEdit, busy = false) => renderToStaticMarkup(createElement(PersonalEditBar, { edit: e, styleId: "my_1", revision: 3, busy, onEditAsMine: none }));
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
const disabled = (html: string, id: string) => new RegExp(`<button[^>]*data-testid="${id}"[^>]*disabled`).test(html) || new RegExp(`<button[^>]*disabled[^>]*data-testid="${id}"`).test(html);

describe("R24 · who sees what", () => {
  it("a Factory or shared Style is view-only and only offers Edit as My Style", () => {
    setLang("en");
    const html = bar(edit({ personal: false }));
    expect(has(html, "edit-as-mine")).toBe(true);
    expect(html).toContain("Edit as My Style");
    for (const id of ["personal-edit-switch", "personal-edit-save", "personal-edit-discard"]) expect(has(html, id)).toBe(false);
    setLang("vi");
    expect(bar(edit({ personal: false }))).toContain("Sửa thành Style của tôi");
  });
  it("my own Style has the Edit switch; Save and Discard appear only while editing", () => {
    setLang("en");
    const off = bar(edit());
    expect(has(off, "personal-edit-switch")).toBe(true);
    expect(has(off, "personal-edit-save")).toBe(false);
    const on = bar(edit({ on: true }));
    expect(has(on, "personal-edit-save") && has(on, "personal-edit-discard")).toBe(true);
    expect(on).toContain("Save new version");
    expect(on).toContain("Discard");
    setLang("vi");
    const vi = bar(edit({ on: true }));
    expect(vi).toContain("Lưu phiên bản mới");
    expect(vi).toContain("Hủy thay đổi");
  });
  it("shows the unsaved mark only after an edit, and Save / Discard wake up with it", () => {
    setLang("en");
    const clean = bar(edit({ on: true }));
    expect(clean).toContain("No unsaved changes");
    expect(disabled(clean, "personal-edit-save")).toBe(true);
    expect(disabled(clean, "personal-edit-discard")).toBe(true);
    const dirty = bar(edit({ on: true, dirty: true }));
    expect(dirty).toContain("Unsaved changes");
    expect(disabled(dirty, "personal-edit-save")).toBe(false);
    expect(disabled(dirty, "personal-edit-discard")).toBe(false);
    expect(disabled(bar(edit({ on: true, dirty: true, saving: true })), "personal-edit-save")).toBe(true);
  });
  it("says which version is waiting for review and that a new one is not sent", () => {
    setLang("vi");
    const html = bar(edit({ pendingRevision: 2 }));
    expect(html).toContain("Bản đang chờ duyệt là phiên bản r2; thay đổi mới không tự gửi.");
    setLang("en");
    expect(bar(edit({ pendingRevision: 2 }))).toContain("The version waiting for review is r2");
  });
  it("gives the reason when editing is locked (A-type tip) and nothing when the Style cannot be edited at all (no server library)", () => {
    setLang("en");
    const blocked = bar(edit({ blocked: "Turn off the AI variant first: notes cannot be edited on an AI variant." }));
    expect(disabled(blocked, "personal-edit-switch")).toBe(true);
    expect(blocked).toContain('data-tip-off="Turn off the AI variant first');
    expect(bar(edit({ busy: true } as never), true)).toContain("Stop recording first.");
    expect(bar(edit({ cloud: false, personal: false }))).toBe("");
  });
  it("only ids of the form my_… are Personal Styles", () => {
    expect(isPersonalId("my_abc")).toBe(true);
    expect(isPersonalId("sty_abc")).toBe(false);
    expect(isPersonalId(undefined)).toBe(false);
  });
});

describe("R24 · the Style Editor in Level 1 shows no track, section or restore tools", () => {
  const api = (level1: boolean): EditApi => ({ level1, style: {} as never, dirty: true, canUndo: true, canRedo: false, commit: none, undo: none, redo: none, reset: none, setInstrument: none, validate: () => ({ errors: [], warnings: [] }), instruments: [], drumSounds: () => [] });
  const props = (a: EditApi): EditBarProps => ({
    api: a, tool: "select", onTool: none, snap: "off", onSnap: none, quantize: "1/16" as never, onQuantize: none, onRunQuantize: none, selectedCount: 1, velocity: 90, onVelocity: none, canPaste: false,
    onCopy: none, onCut: none, onPaste: none, onDuplicate: none, onDelete: none, onReset: vi.fn(), onValidate: none, validation: undefined, panelOpen: false, onPanel: none,
    drumChoices: undefined, onAddLane: none, barCopy: { bars: 2, onCopy: none }, message: "",
  });
  it("hides Track & Section and Restore original; keeps the note tools and copy bar", () => {
    const l1 = renderToStaticMarkup(createElement(EditBar, props(api(true))));
    expect(l1).not.toContain("vse-panel-toggle");
    expect(l1).not.toContain("Khôi phục bản gốc");
    for (const keep of ["Copy", "Paste", "Duplicate", "vse-validate", "Sao chép ô"]) expect(l1).toContain(keep);
    const admin = renderToStaticMarkup(createElement(EditBar, props(api(false))));
    expect(admin).toContain("vse-panel-toggle");
    expect(admin).toContain("Khôi phục bản gốc");
  });
});

describe("R24 · the User Guide explains it in both languages", () => {
  it("has the topic, with the limits and the in-memory-only draft", () => {
    const topic = guide.find(item => item.id === "edit-my-style")!;
    for (const lang of ["en", "vi"] as const) expect(topic.body[lang].join(" ")).toMatch(lang === "en" ? /only in this window's memory/ : /chỉ nằm trong bộ nhớ/);
    expect(topic.body.en.join(" ")).toMatch(/50 versions/);
    expect(topic.body.en.join(" ")).toMatch(/20 MiB/);
  });
});
