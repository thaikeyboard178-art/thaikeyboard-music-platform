// @vitest-environment jsdom
// R08: the Arranger Studio in the main app. Home shows one banner that leads to /arranger-studio, the route loads the Studio lazily,
// and without a platform session the page offers the platform's own sign-in, which returns to the Studio.
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TrainingRouter } from "@/App";
import { getTrainingModules } from "@/app/moduleRegistry";
import { arrangerStudioPath } from "./paths";
import { setLang } from "../studio/i18n";

vi.mock("@/features/member/account", async load => ({ ...await load<typeof import("@/features/member/account")>(), useAccount: () => ({ status: "ready", user: null }) }));

const json = (status: number, body: unknown) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body }) as unknown as Response;

/** The platform without a session: the leaderboard answers, the Style API says 401. */
function signedOut() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/api/leaderboard")) return json(200, { leaderboardVersion: 2, disclaimer: "", generatedAt: 0, tabs: {} });
    // The shape the Style API's own server sends (style-library/server/http.ts).
    if (url.includes("/session")) return json(401, { error: "Hãy đăng nhập để dùng Thư viện Style.", code: "unauthenticated" });
    return json(404, { error: "Không có.", code: "not-found" });
  }));
  return calls;
}

// R18: the Studio is English by default; these old assertions read the Vietnamese sign-in gate, so they select Vietnamese first.
beforeEach(() => { setLang("vi"); });
afterEach(() => { cleanup(); setLang("en"); localStorage.clear(); vi.unstubAllGlobals(); document.title = ""; });

describe("Arranger Studio in the main app", () => {
  it("has one Home banner leading to /arranger-studio, outside the training module catalog", () => {
    signedOut();
    render(<Router hook={memoryLocation({ path: "/" }).hook}><TrainingRouter /></Router>);
    const banner = screen.getByRole("region", { name: "Arranger Studio — Đệm theo Style" });
    expect(within(banner).getByRole("link", { name: /Mở Arranger Studio/ }).getAttribute("href")).toBe("/arranger-studio");
    // Not a training module: no card among the module articles, no XP, Level or Scoring registration.
    expect(screen.getAllByRole("article").some(card => card.textContent?.includes("Arranger"))).toBe(false);
    expect(getTrainingModules().some(module => module.path === arrangerStudioPath || /arranger/i.test(module.id))).toBe(false);
  });

  it("opens the Studio from the banner and, signed out, offers sign-in that returns to the Studio", async () => {
    const calls = signedOut();
    const location = memoryLocation({ path: "/", record: true });
    const user = userEvent.setup();
    render(<Router hook={location.hook}><TrainingRouter /></Router>);
    await user.click(within(screen.getByRole("region", { name: "Arranger Studio — Đệm theo Style" })).getByRole("link"));
    expect(location.history.at(-1)).toBe("/arranger-studio");
    const gate = await screen.findByTestId("studio-gate", {}, { timeout: 20000 });
    await waitFor(() => expect(within(gate).getByRole("alert").textContent).toBe("Hãy đăng nhập để dùng Thư viện Style."));
    expect(within(gate).getByRole("link", { name: "Đăng nhập" }).getAttribute("href")).toBe("/signin-with-chatgpt?return_to=%2Farranger-studio");
    expect(calls.some(url => url.endsWith("/session"))).toBe(true);
    expect(document.title).toBe("Arranger Studio — THAIKEYBOARD");
    await user.click(within(gate).getByRole("link", { name: "Về trang chủ" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Chọn một bài học" })).not.toBeNull());
    expect(document.title).not.toBe("Arranger Studio — THAIKEYBOARD");
  }, 30000);

  it("says the server did not answer, without a sign-in link, when the Style API is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    render(<Router hook={memoryLocation({ path: "/arranger-studio" }).hook}><TrainingRouter /></Router>);
    const gate = await screen.findByTestId("studio-gate", {}, { timeout: 20000 });
    await waitFor(() => expect(within(gate).queryByRole("alert")).not.toBeNull());
    expect(within(gate).queryByRole("link", { name: "Đăng nhập" })).toBeNull();
    expect(within(gate).getByText(/chưa trả lời/)).not.toBeNull();
    expect(within(gate).getByRole("button", { name: "Thử lại" })).not.toBeNull();
  }, 30000);

  it("keeps the Studio out of the Home bundle: the entry imports only its path, styles and small UI pieces", () => {
    const entry = readFileSync(resolve("client/src/modules/arranger-studio/platform/StudioEntry.tsx"), "utf8");
    const imports = [...entry.matchAll(/from\s+"([^"]+)"/g), ...entry.matchAll(/^import\s+"([^"]+)"/gm)].map(match => match[1]).sort();
    expect(imports).toEqual(["./paths", "./studio-entry.css", "lucide-react", "react", "wouter"]);
    const app = readFileSync(resolve("client/src/App.tsx"), "utf8");
    expect(app).toMatch(/React\.lazy\(\(\) => import\("@\/modules\/arranger-studio\/studio\/ArrangerStudioPage"\)\)/);
    expect(app).not.toMatch(/^import .*arranger-studio\/studio/m);
  });
});
