// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type { PracticeRecord } from "./savePractice";
const mocks = vi.hoisted(() => ({
  account: {
    status: "ready",
    user: { id: "student-a" } as { id: string } | null,
  },
  api: vi.fn(),
}));
vi.mock("./account", () => ({
  accountState: () => mocks.account,
  memberApi: mocks.api,
  refreshAccount: async () => mocks.account,
}));
import { capturePracticeOwner, savePractice, retrySaves } from "./savePractice";
it("retains an offline receipt, retries with the original owner, and never claims a guest session", async () => {
  const record = { id: "run-1", module: "note-reading" } as PracticeRecord;
  const owner = capturePracticeOwner();
  mocks.api.mockRejectedValueOnce(new Error("offline"));
  await savePractice(record, owner);
  expect(sessionStorage.getItem("thaikeyboard:member:unsent:v1")).toContain(
    "run-1"
  );
  mocks.account.user = { id: "student-b" };
  retrySaves();
  expect(mocks.api).toHaveBeenCalledTimes(1);
  mocks.account.user = null;
  const guest = capturePracticeOwner();
  mocks.account.user = { id: "student-a" };
  await savePractice({ ...record, id: "guest-run" }, guest);
  expect(mocks.api).toHaveBeenCalledTimes(1);
  mocks.api.mockResolvedValue({});
  retrySaves();
  await vi.waitFor(() =>
    expect(sessionStorage.getItem("thaikeyboard:member:unsent:v1")).toBe("[]")
  );
  expect(mocks.api.mock.calls[0]).toEqual(mocks.api.mock.calls[1]);
});
