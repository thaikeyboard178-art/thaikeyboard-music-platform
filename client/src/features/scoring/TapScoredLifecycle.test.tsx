// @vitest-environment jsdom
import React from "react";
import { resolve } from "node:path";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import RhythmTrainingPage from "@/modules/rhythm-training/pages/RhythmTrainingPage";
import { TapTrainingController } from "@/modules/rhythm-training/ui/TapTrainingController";
import { TapRhythmEngine } from "@/modules/rhythm-training/audio/tapEngine";
import {
  TapFakeClock,
  TEST_TAP_VOICES,
} from "@/modules/rhythm-training/audio/tapTestHelpers";
import { testBindings } from "../../../../server/testBindings";
// @ts-expect-error Worker handler is JavaScript.
import { handleScored } from "../../../../worker/scored.js";

let clock: TapFakeClock;
let engine: TapRhythmEngine | undefined;
let controller: TapTrainingController;
vi.mock("@/features/member/savePractice", async original => ({
  ...(await original<object>()),
  capturePracticeOwner: async () => "tester",
}));
vi.mock("@/modules/rhythm-training/components/RhythmNotation", () => ({
  RhythmNotation: ({ onReady }: { onReady?: (ready: boolean) => void }) => {
    React.useEffect(() => onReady?.(true), [onReady]);
    return null;
  },
}));
vi.mock(
  "@/modules/rhythm-training/ui/TapTrainingController",
  async original => {
    const actual =
      await original<
        typeof import("@/modules/rhythm-training/ui/TapTrainingController")
      >();
    return {
      ...actual,
      TapTrainingController: class extends actual.TapTrainingController {
        constructor(
          options: ConstructorParameters<typeof actual.TapTrainingController>[0]
        ) {
          super({
            ...options,
            transport: {
              voices: TEST_TAP_VOICES,
              timers: clock.timers,
              visibilitySource: null,
              contextFactory: () => clock.context as unknown as AudioContext,
            },
            engineFactory: options =>
              (engine = new TapRhythmEngine({
                ...options,
                now: clock.now,
                timeOrigin: () => 1700000000000,
                blurSource: null,
              })),
          });
          controller = this;
        }
      },
    };
  }
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openOfficial(level: number, armFailure?: "reject" | "offline") {
  clock = new TapFakeClock();
  engine = undefined;
  const { sqlite, env } = testBindings(resolve("drizzle"));
  sqlite.exec(
    "INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES ('tester','Tester','student',1,1)"
  );
  let failOnce = armFailure;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const commands: { action: string; id: string; exerciseId?: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const action = url.split("/").pop()!;
    commands.push({ action, ...body });
    if (action === "arm") {
      await gate;
      const failure = failOnce;
      failOnce = undefined;
      if (failure === "offline") throw new TypeError("offline");
      if (failure === "reject")
        return Response.json({ error: "rejected" }, { status: 409 });
    }
    const headers = new Headers(init.headers);
    headers.set("oai-authenticated-user-id", "tester");
    headers.set("oai-authenticated-user-email", "tester@example.test");
    return handleScored(
      new Request(new URL(url, "https://site.test"), { ...init, headers }),
      env
    );
  });
  render(
    <Router hook={memoryLocation({ path: "/rhythm-training" }).hook}>
      <RhythmTrainingPage />
    </Router>
  );
  fireEvent.click(screen.getByRole("button", { name: /Gõ tiết tấu/ }));
  fireEvent.click(screen.getByRole("button", { name: "Chấm điểm" }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Level" })).getByRole("button", {
      name: new RegExp("^Level " + level + "\\b"),
    })
  );
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu chấm điểm" }));
  const workspace = within(await screen.findByTestId("rhythm-workspace"));
  expect(workspace.queryByLabelText("Tempo Practice (BPM)")).toBeNull();
  expect(workspace.queryByLabelText("Count-in trong Practice")).toBeNull();
  expect(workspace.queryByTestId("practice-metronome-preview")).toBeNull();
  expect(workspace.getByText("Count-in · 2 ô nhịp")).toBeTruthy();
  const issued = controller.getSnapshot().exercise!;
  const config = controller.getSnapshot().configuration;
  expect(issued.assessmentVersion).toBe(2);
  expect(controller.chooseMode("practice")).toBe(false);
  expect(controller.setCountInBars(4)).toBe(false);
  expect(await controller.setPracticeBpm(101)).toBe(false);
  expect(controller.getSnapshot().exercise).toBe(issued);
  expect(controller.getSnapshot().configuration).toBe(config);
  fireEvent.click(workspace.getByRole("button", { name: "Bắt đầu" }));
  await waitFor(() =>
    expect(commands.map(c => c.action)).toEqual(["issue", "arm"])
  );
  expect(engine).toBeUndefined();
  await act(async () => {
    release();
  });
  return { sqlite, commands, issued, config, workspace };
}

it.each([1, 2, 3, 4, 5, 6])(
  "preserves the Worker ticket from setup through two scored rounds and XP at L%i",
  async level => {
    const { sqlite, commands, issued, config, workspace } =
      await openOfficial(level);
    try {
      await waitFor(() => expect(engine?.snapshot).toBeTruthy());
      const snapshot = engine!.snapshot!;
      const started = Date.now();
      const target = workspace.getByRole("button", {
        name: /Vùng chạm tiết tấu/,
      });
      await act(async () => {
        for (const onset of snapshot.expectedOnsets) {
          clock.at(onset.audioTime);
          target.dispatchEvent(clock.nativeTap(onset.audioTime));
        }
        vi.spyOn(Date, "now").mockReturnValue(
          started + Math.ceil((snapshot.planEndAudioTime + 1) * 1000)
        );
        clock.at(
          Math.max(snapshot.planEndAudioTime, snapshot.drainEndAudioTime) + 0.1
        );
      });
      const id = commands[0].id;
      await waitFor(() =>
        expect(
          sqlite
            .prepare("select settlement from scored_sessions where id=?")
            .get(id)?.settlement
        ).toBeTruthy()
      );
      const row = sqlite
        .prepare("select deck,settlement from scored_sessions where id=?")
        .get(id)!;
      expect(JSON.parse(String(row.deck))).toMatchObject({
        exercise: { id: issued.id, assessmentVersion: 2 },
      });
      expect(JSON.parse(String(row.settlement))).toMatchObject({
        earnedXP: 20 * level,
      });
      expect(commands.map(c => c.action)).toEqual(["issue", "arm", "finish"]);
      expect(
        commands.slice(1).every(c => c.id === id && c.exerciseId === issued.id)
      ).toBe(true);
      expect(controller.getSnapshot().exercise).toBe(issued);
      expect(controller.getSnapshot().configuration).toBe(config);
    } finally {
      sqlite.close();
    }
  }
);

it.each(["reject", "offline"] as const)(
  "keeps the issued exercise idle after arm failure: %s",
  async reason => {
    const { sqlite, commands, issued, workspace } = await openOfficial(
      3,
      reason
    );
    try {
      await screen.findByText(/Máy chủ chưa xác nhận bắt đầu/);
      expect(controller.getSnapshot().phase).toBe("ready");
      expect(controller.getSnapshot().exercise).toBe(issued);
      expect(controller.canStart).toBe(true);
      expect(engine).toBeUndefined();
      expect(commands.map(c => c.action)).toEqual(["issue", "arm"]);
      fireEvent.click(workspace.getByRole("button", { name: "Bắt đầu" }));
      await waitFor(() => expect(engine?.snapshot).toBeTruthy());
      expect(commands.map(c => c.action)).toEqual(["issue", "arm", "arm"]);
      expect(commands[2].id).toBe(commands[0].id);
      expect(commands[2].exerciseId).toBe(issued.id);
    } finally {
      sqlite.close();
    }
  }
);
