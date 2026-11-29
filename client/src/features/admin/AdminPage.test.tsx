// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AdminPage from "./AdminPage";
import { MemberView } from "./AdminLists";

const mocks = vi.hoisted(() => ({ account: vi.fn(), refresh: vi.fn() }));
vi.mock("../member/account", () => ({
  useAccount: mocks.account,
  refreshAccount: mocks.refresh,
  loginUrl: () => "/login",
}));

afterEach(() => {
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
