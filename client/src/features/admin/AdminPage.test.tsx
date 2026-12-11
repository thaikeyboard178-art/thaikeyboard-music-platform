// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import AdminPage from "./AdminPage";
import { MemberView } from "./AdminLists";

const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  refresh: vi.fn(),
  styleManagerLoaded: vi.fn(),
  styleManagerProps: vi.fn(),
}));
// Stands in for the real Style Manager (Module 5): the factory runs only when the lazy chunk is first requested.
vi.mock("../../modules/arranger-studio/style-manager/StyleManager", () => {
  mocks.styleManagerLoaded();
  return {
    StyleManager: (props: Record<string, unknown>) => {
      mocks.styleManagerProps(props);
      return <p data-testid="style-manager-stub">Style Manager</p>;
    },
  };
});
vi.mock("../member/account", () => ({
  useAccount: mocks.account,
  refreshAccount: mocks.refresh,
  loginUrl: () => "/login",
}));

afterEach(() => {
  window.history.pushState({}, "", "/");
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([null, { id: "s", role: "student" }, { id: "t", role: "teacher" }])(
  "withholds private reports until the server grants admin access",
  user => {
    mocks.account.mockReturnValue({ status: "ready", user });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<AdminPage />);
    expect(
      screen.getByRole("heading", { name: "Quyền truy cập quản trị" })
    ).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  }
);

it("changes a role only after explicit confirmation and reloads server data", async () => {
  let role = "student";
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (url === "/api/admin/role") {
      expect(options.method).toBe("POST");
      expect(options.headers).toMatchObject({ "X-Member-Account": "admin-1" });
      expect(JSON.parse(String(options.body))).toEqual({
        target: "student-1",
        from: "student",
        to: "teacher",
        confirmed: true,
      });
      role = "teacher";
      return Response.json({ ok: true });
    }
    if (url.startsWith("/api/admin/sessions?"))
      return Response.json({ items: [], page: 1, hasMore: false });
    expect(url).toBe("/api/admin/member?id=student-1");
    return Response.json({
      member: {
        id: "student-1",
        name: "Minh",
        email: null,
        role,
        createdAt: null,
        lastAt: null,
        sessions: 0,
        activeDays: 0,
      },
      groups: [],
    });
  });
  vi.stubGlobal("fetch", fetch);
  render(<MemberView id="student-1" actor="admin-1" />);
  fireEvent.click(await screen.findByRole("button", { name: /Đổi sang/ }));
  fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
  expect(
    fetch.mock.calls.filter(([url]) => url === "/api/admin/role")
  ).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: /Đổi sang/ }));
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi vai trò" }));
  await waitFor(() =>
    expect(screen.getByText("Đã cập nhật vai trò.")).toBeTruthy()
  );
  expect(
    fetch.mock.calls.filter(([url]) => url === "/api/admin/role")
  ).toHaveLength(1);
  expect(
    fetch.mock.calls.filter(([url]) => url.startsWith("/api/admin/member?"))
  ).toHaveLength(2);
});

it("lets an administrator retry a failed report", async () => {
  mocks.account.mockReturnValue({
    status: "ready",
    user: { id: "a", role: "admin" },
  });
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        members: { total: 8, new7: 1, new30: 2, active7: 2, active30: 4 },
        sessions: {
          total: 18,
          last7: 3,
          last30: 6,
          completed: 10,
          endedEarly: 8,
        },
        trend: [],
        modules: [],
      })
    );
  vi.stubGlobal("fetch", fetch);
  render(<AdminPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
  await screen.findByText("18");
  expect(fetch).toHaveBeenCalledTimes(2);
});

const admin = { status: "ready", user: { id: "a", role: "admin" } };
const never = () => new Promise<Response>(() => undefined);

it("shows the other administration pages unchanged and adds Style Manager next to them", () => {
  mocks.account.mockReturnValue(admin);
  vi.stubGlobal("fetch", vi.fn(never));
  render(<AdminPage />);
  const links = within(screen.getByRole("navigation", { name: "Quản trị" })).getAllByRole("link");
  expect(links.map(link => link.textContent)).toEqual([
    "Tổng quan",
    "Thành viên",
    "Hoạt động học tập",
    "Thống kê Module",
    "Style Manager",
    "Hệ thống",
    "Nhật ký quản trị",
  ]);
  expect(screen.getByRole("link", { name: "Style Manager" }).getAttribute("href")).toBe("/admin/styles");
  expect(screen.getByRole("link", { name: "Tổng quan" }).getAttribute("href")).toBe("/admin");
  expect(screen.getByRole("link", { name: "Hệ thống" }).getAttribute("href")).toBe("/admin/system");
});

it("loads Style Manager only when its section is opened, with the server library and no URL switch", async () => {
  mocks.account.mockReturnValue(admin);
  vi.stubGlobal("fetch", vi.fn(never));
  window.history.pushState({}, "", "/admin/members");
  render(<AdminPage />);
  expect(screen.queryByTestId("style-manager-stub")).toBeNull();
  expect(mocks.styleManagerLoaded).not.toHaveBeenCalled(); // other pages never request the chunk
  fireEvent.click(screen.getByRole("link", { name: "Style Manager" }));
  expect(await screen.findByTestId("style-manager-stub")).toBeTruthy();
  expect(mocks.styleManagerLoaded).toHaveBeenCalledTimes(1);
  expect(window.location.search).toBe(""); // the administrator never adds ?library=server
  expect(mocks.styleManagerProps).toHaveBeenCalledWith({ library: "server", embedded: true });
  expect(screen.getByRole("heading", { level: 1, name: "Style Manager" })).toBeTruthy();
});

it.each([{ id: "s", role: "student" }, { id: "t", role: "teacher" }, null])(
  "never reaches Style Manager for %j, even at its address",
  user => {
    mocks.account.mockReturnValue({ status: "ready", user });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    window.history.pushState({}, "", "/admin/styles");
    render(<AdminPage />);
    expect(screen.getByRole("heading", { name: "Quyền truy cập quản trị" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Style Manager" })).toBeNull();
    expect(screen.queryByTestId("style-manager-stub")).toBeNull();
    expect(mocks.styleManagerLoaded).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  }
);
