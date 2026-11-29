import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error Worker modules are JavaScript.
import { handleScored } from "../worker/scored.js";
// @ts-expect-error Worker modules are JavaScript.
import { handleMember } from "../worker/member.js";
// @ts-expect-error Worker modules are JavaScript.
import { handleAdmin } from "../worker/admin.js";
import {
  calculateTapTwoRoundScore,
  type TapRoundInput,
} from "../client/src/modules/rhythm-training/exercises/tapRoundScoring";
import { createTapAttemptPlan } from "../client/src/modules/rhythm-training/audio/tapPlan";
import type { TapRhythmExercise } from "../client/src/modules/rhythm-training/exercises/tapRhythm";
import {
  deriveMeter,
  ticksToSeconds,
} from "../client/src/modules/rhythm-training/rhythm/meters";
import { testBindings } from "./testBindings";

import { scoredTapConfiguration } from "../client/src/modules/rhythm-training/exercises/scoredTap";

const baseConfig = scoredTapConfiguration(3);
const startTime = 1_800_000_000_000;
afterEach(() => vi.restoreAllMocks());

function harness() {
  const { env, sqlite } = testBindings();
  const clock = vi.spyOn(Date, "now").mockReturnValue(startTime);
  sqlite.exec(`INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES
    ('member','A','student',1,1),('other','B','student',1,1),('admin','C','admin',1,1)`);
  function request(
    path: string,
    body?: object,
    owner: string | null = "member"
  ) {
    const headers = new Headers({
      "Content-Type": "application/json",
      "X-Member-Account": owner ?? "guest",
    });
    if (owner) {
      headers.set("oai-authenticated-user-id", owner);
      headers.set("oai-authenticated-user-email", owner + "@example.test");
    }
    return new Request("https://site.test" + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const scored = (path: string, body?: object, owner?: string | null) =>
    handleScored(request("/api/scored/" + path, body, owner), env);
  const member = (path: string, body?: object) =>
    handleMember(request("/api/member" + path, body), env);
  async function prepare(configuration = baseConfig) {
    const id = crypto.randomUUID();
    const response = await scored("tap/issue", {
      id,
      configuration,
      avoid: null,
    });
    expect(response.status).toBe(200);
    const { exercise } = (await response.json()) as {
      exercise: TapRhythmExercise;
    };
    const run = { id, exerciseId: exercise.id };
    const arm = () => scored("tap/arm", { ...run, countInBars: 2 });
    expect((await arm()).status).toBe(200);
    const plan = createTapAttemptPlan(exercise, 2);
    const advance = () =>
      clock.mockReturnValue(
        startTime + Math.ceil(plan.durationSeconds * 1000) + 100
      );
    const rounds: [TapRoundInput, TapRoundInput] = [1, 2].map(
      (number, round) => ({
        roundNumber: number as 1 | 2,
        skipped: false,
        taps: exercise.targets.map((target, i) => ({
          sequence: round * exercise.targets.length + i + 1,
          offsetMs: target.offsetMs,
        })),
      })
    ) as [TapRoundInput, TapRoundInput];
    return {
      run,
      exercise,
      advance,
      rounds,
      arm,
      end: (value: unknown = rounds) =>
        scored("tap/finish", { ...run, rounds: value }),
    };
  }
  return { sqlite, env, scored, member, request, prepare };
}

describe("Tap verification", () => {
  it.each([1, 2, 3, 4, 5, 6] as const)("uses the fixed Level %i settings and XP", async track => {
    const h = harness();
    const configuration = scoredTapConfiguration(track);
    const { meter } = configuration;
    const maxXP = track * 20;
    const run = await h.prepare(configuration);
    expect(run.exercise).toMatchObject({ track, pattern: { meter } });
    run.advance();
    expect(await (await run.end()).json()).toMatchObject({
      result: { completed: true, accuracy: 100, earnedXP: maxXP },
    });
  });

  it.each([
    { meter: { numerator: 2, denominator: 4 }, focus: "eighth-triplets" },
    { meter: { numerator: 4, denominator: 4 }, focus: "triplet-combined" },
  ])("rejects retired Level 6 setup $focus in $meter.numerator/4", async configuration => {
    const h = harness();
    const response = await h.scored("tap/issue", {
      id: crypto.randomUUID(),
      configuration: { ...baseConfig, ...configuration, track: 6 },
      avoid: null,
    });
    expect(response.status).toBe(400);
  });

  it.each([1, 2, 3, 4, 5, 6] as const)("Worker charges one exact-note equivalent for an extra at L%i", async track => {
    const h = harness();
    const run = await h.prepare(scoredTapConfiguration(track));
    const targets = run.exercise.targets.length;
    const [first, second] = run.rounds;
    const last = first.taps.at(-1)!;
    run.advance();
    const response = await run.end([
      { ...first, taps: [...first.taps, { ...last, sequence: last.sequence + 1 }] },
      { ...second, taps: second.taps.slice(1) },
    ]);
    expect(response.status).toBe(200);
    const { result } = await response.json();
    expect(result.completed).toBe(true);
    expect(result.accuracy).toBeCloseTo(100 - 100 / targets);
    expect(result.summary.extraTapCount).toBe(1);
    expect(result.summary.missedTargetCount).toBe(1);
  });

  it("recomputes the runtime score and settles once even on concurrent submit and retry", async () => {
    const h = harness();
    // Dots across two bars guarantee multiple attacks. Dropping one then
    // tests partial accuracy without leaving round two entirely unplayed.
    const run = await h.prepare();
    expect(run.rounds[1].taps.length).toBeGreaterThan(1);
    const altered = [
      run.rounds[0],
      { ...run.rounds[1], taps: run.rounds[1].taps.slice(0, -1) },
    ];
    const { meter, tempo } = run.exercise.pattern;
    const pulse =
      ticksToSeconds(deriveMeter(meter).pulseTicks, meter, tempo.pulseBpm) *
      1000;
    const accuracy = calculateTapTwoRoundScore(
      run.exercise.targets,
      altered,
      pulse
    ).overallAccuracyPercent!;
    const award = Math.round((60 * accuracy) / 100);
    run.advance();
    const [a, b] = await Promise.all([run.end(altered), run.end(altered)]);
    for (const response of [a, b, await run.end(altered)]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        result: {
          reason: "eligible",
          completed: true,
          accuracy,
          earnedXP: award,
        },
        cumulativeXP: award,
      });
    }
    expect((await run.arm()).status).toBe(200);
    expect(
      h.sqlite.prepare("SELECT COUNT(*) AS n FROM practice_sessions").get()?.n
    ).toBe(1);
    expect(await (await h.scored("summary")).json()).toMatchObject({
      xp: award,
      scored: 1,
      completed: 1,
    });
    const history = await (await h.member("/sessions")).json();
    expect(history.items[0]).toMatchObject({
      exam: "tap-rhythm",
      earnedXP: award,
      score: accuracy,
      learningMode: "scored",
    });
    const admin = await handleAdmin(
      h.request("/api/admin/overview", undefined, "admin"),
      h.env
    );
    expect((await admin.json()).xp.xp).toBe(award);
  });

  it("rejects forged accuracy, XP, Level, user or completion, and isolates session IDs", async () => {
    const h = harness();
    const run = await h.prepare();
    const finish = { ...run.run, rounds: run.rounds };
    run.advance();
    for (const forged of [
      { accuracy: 100 },
      { earnedXP: 120 },
      { level: 6 },
      { completionStatus: "completed" },
      { userId: "other" },
    ]) {
      expect(
        (await h.scored("tap/finish", { ...finish, ...forged })).status
      ).toBe(400);
    }
    expect(
      (await h.scored("tap/finish", { ...finish, exerciseId: "different" }))
        .status
    ).toBe(400);
    expect((await h.scored("tap/finish", finish, "other")).status).toBe(404);
    expect((await h.scored("tap/finish", finish, null)).status).toBe(401);
    expect(
      (await h.scored("tap/arm", { ...run.run, countInBars: 1 })).status
    ).toBe(400);
    expect(
      (
        await h.scored("tap/issue", {
          id: run.run.id,
          configuration: { ...baseConfig, pulseBpm: 81 },
          avoid: null,
        })
      ).status
    ).toBe(409);
    expect(
      (
        await h.scored(
          "tap/issue",
          { id: run.run.id, configuration: baseConfig, avoid: null },
          "other"
        )
      ).status
    ).toBe(409);
    expect(
      (
        await h.scored("submit", {
          id: run.run.id,
          action: "finish",
          revision: 1,
        })
      ).status
    ).toBe(400);
    const edit = await handleAdmin(
      h.request("/api/admin/role", { earnedXP: 120 }),
      h.env
    );
    expect(edit.status).toBe(403);
    expect(
      (await h.member("/sessions", { id: "xp-" + run.run.id, earnedXP: 120 }))
        .status
    ).toBe(400);
    expect(await (await h.scored("summary")).json()).toMatchObject({
      xp: 0,
      scored: 0,
      completed: 0,
    });
  });

  it.each(["no-taps", "incomplete", "invalid-tap", "too-early"])(
    "awards no XP for %s",
    async reason => {
      const h = harness();
      const run = await h.prepare();
      if (reason !== "too-early") run.advance();
      const rounds =
        reason === "incomplete"
          ? null
          : reason === "no-taps"
            ? run.rounds.map(r => ({ ...r, taps: [] }))
            : reason === "invalid-tap"
              ? [
                  run.rounds[0],
                  {
                    ...run.rounds[1],
                    taps: [{ sequence: 9999, offsetMs: 500000 }],
                  },
                ]
              : run.rounds;
      const response = await run.end(rounds);
      expect(await response.json()).toMatchObject({
        result: { completed: false, earnedXP: 0, reason },
        cumulativeXP: 0,
      });
      if (reason === "no-taps") {
        expect(
          h.sqlite.prepare("SELECT score FROM practice_sessions").get()?.score
        ).toBeNull();
      }
    }
  );

  it("keeps one unplayed round out of Accuracy and does not award XP", async () => {
    const h = harness();
    const run = await h.prepare();
    run.advance();
    expect(
      await (
        await run.end([{ ...run.rounds[0], taps: [] }, run.rounds[1]])
      ).json()
    ).toMatchObject({
      result: {
        completed: false,
        accuracy: 100,
        sessionScore: 60,
        earnedXP: 0,
        reason: "incomplete",
      },
    });
  });

  it("rejects Pitch Visual Level 6 and a forged completion of a recognition exam", async () => {
    const h = harness();
    expect(
      (
        await h.scored("start", {
          id: crypto.randomUUID(),
          exam: "pitch-visual",
          level: 6,
        })
      ).status
    ).toBe(400);
    const id = crypto.randomUUID();
    expect(
      (await h.scored("start", { id, exam: "pitch-visual", level: 5 })).status
    ).toBe(200);
    expect(
      await (
        await h.scored("submit", {
          id,
          action: "finish",
          revision: 0,
          completionStatus: "completed",
          earnedXP: 100,
        })
      ).json()
    ).toMatchObject({ result: { completed: false, earnedXP: 0 } });
  });
  it.each([
    "note-reading",
    "rhythm-quiz",
    "chord-visual",
    "chord-ear",
    "pitch-visual",
    "pitch-ear",
  ])(
    "settles ten scored responses for %s using the existing V1 formula",
    async exam => {
      const h = harness();
      const id = crypto.randomUUID();
      const level = exam === "rhythm-quiz" ? 5 : 1;
      expect((await h.scored("start", { id, exam, level })).status).toBe(200);
      const record = h.sqlite
        .prepare("SELECT deck FROM scored_sessions WHERE id=?")
        .get(id)!;
      const deck = JSON.parse(String(record.deck)) as {
        choices: { id: string }[];
        correct: string;
      }[];
      for (const [revision, q] of deck.entries()) {
        if (revision > 0)
          expect((await h.scored("submit", { action: "next", id, revision })).status).toBe(200);
        const choice =
          revision === 7
            ? null
            : q.choices.findIndex(c =>
                revision < 7 ? c.id === q.correct : c.id !== q.correct
              );
        const response = await h.scored("submit", {
          action: "answer",
          id,
          revision,
          choice,
        });
        expect(response.status).toBe(200);
        if (revision === 9)
          expect(await response.json()).toMatchObject({
            result: {
              completed: true,
              correct: 7,
              skipped: 1,
              incorrect: 2,
              sessionScore: 20 * level * 0.65,
              earnedXP: Math.round(20 * level * 0.65),
            },
          });
      }
    }
  );

  it("keeps a finished guest recognition exam out of member history and account XP", async () => {
    const h = harness();
    const id = crypto.randomUUID();
    expect(
      (await h.scored("start", { id, exam: "note-reading", level: 1 }, null))
        .status
    ).toBe(200);
    for (let revision = 0; revision < 10; revision += 1) {
      if (revision > 0)
        expect((await h.scored("submit", { action: "next", id, revision }, null)).status).toBe(200);
      const response = await h.scored(
        "submit",
        { action: "answer", id, revision, choice: 0 },
        null
      );
      expect(response.status).toBe(200);
      if (revision === 9)
        expect(await response.json()).toMatchObject({
          result: { completed: true, earnedXP: 0, reason: "guest" },
          cumulativeXP: null,
        });
    }
    expect((await h.scored("summary", undefined, null)).status).toBe(401);
    expect(
      h.sqlite.prepare("SELECT COUNT(*) AS n FROM practice_sessions").get()?.n
    ).toBe(0);
  });
});
