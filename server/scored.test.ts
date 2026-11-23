import { describe, expect, it } from "vitest";
import { scoreSession } from "../shared/scoring/v1.js";
// @ts-expect-error Production Worker modules are JavaScript.
import { handleScored } from "../worker/scored.js";
// @ts-expect-error Production Worker modules are JavaScript.
import {
  defaultExamConfiguration,
  examDeck,
  publicQuestion,
} from "../worker/examDeck.js";
import { testBindings } from "./testBindings";
import { QUIZ_QUESTION_BANK } from "../client/src/modules/rhythm-training/quiz/questionBank";

const fixtures = {
  level: 3,
  mode: "scored" as const,
  verified: true,
  completed: true,
  total: 10,
  correct: 7,
  skipped: 1,
};

describe("XP V1", () => {
  it("maps Levels 1–6 to 20–120 XP with full credit", () => {
    for (let level = 1; level <= 6; level++) {
      expect(
        scoreSession({ ...fixtures, level, correct: 10, skipped: 0 }).earnedXP
      ).toBe(level * 20);
    }
  });
  it("preserves penalties and the original denominator, and awards only eligible XP", () => {
    expect(scoreSession(fixtures)).toMatchObject({
      quality: 0.65,
      sessionScore: 39,
      earnedXP: 39,
    });
    expect(
      scoreSession({ ...fixtures, total: 20, correct: 14, skipped: 2 }).earnedXP
    ).toBe(39);
    expect(
      scoreSession({ ...fixtures, correct: 0, skipped: 0 }).sessionScore
    ).toBe(0);
    expect(
      scoreSession({ ...fixtures, correct: 0, skipped: 10 })
    ).toMatchObject({ sessionScore: -30, earnedXP: 0 });
    expect(
      scoreSession({
        ...fixtures,
        level: 6,
        completed: false,
        correct: 2,
        skipped: 0,
      })
    ).toMatchObject({ sessionScore: 24, earnedXP: 0 });
    expect(scoreSession({ ...fixtures, mode: "practice" }).earnedXP).toBe(0);
    expect(scoreSession({ ...fixtures, total: 0 })).toMatchObject({
      sessionScore: null,
      earnedXP: 0,
    });
    expect(
      scoreSession({ ...fixtures, level: 4, rawAccuracy: 85 }).earnedXP
    ).toBe(68);
    expect(
      scoreSession({ ...fixtures, level: 4, rawAccuracy: null }).sessionScore
    ).toBeNull();
  });
  it("builds 10 questions per supported Level using the existing curriculum", () => {
    for (const [exam, max] of [
      ["note-reading", 6],
      ["rhythm-quiz", 6],
      ["chord-visual", 6],
      ["chord-ear", 6],
      ["pitch-visual", 5],
      ["pitch-ear", 6],
    ] as const) {
      for (let level = 1; level <= max; level++) {
        const items = examDeck(exam, level) as {
          correct: string;
          choices: { id: string; label: string }[];
        }[];
        expect(items, `${exam} Level ${level}`).toHaveLength(10);
        for (const item of items) {
          expect(item.choices.filter(c => c.id === item.correct)).toHaveLength(
            1
          );
          expect(new Set(item.choices.map(c => c.label)).size).toBe(
            item.choices.length
          );
          expect(publicQuestion(item)).not.toHaveProperty("correct");
        }
      }
    }
  });
  it("allows selecting a supported high Level directly and rejects unsupported Pitch Visual Level 6", async () => {
    const { sqlite, env } = testBindings();
    sqlite.exec(`INSERT INTO member_profiles (id, display_name, role, created_at, updated_at)
      VALUES ('member','Member','student',1,1)`);
    const request = (exam: string, level: number) =>
      handleScored(
        new Request("https://site.test/api/scored/start", {
          method: "POST",
          headers: {
            "oai-authenticated-user-id": "member",
            "oai-authenticated-user-email": "member@test.invalid",
            "X-Member-Account": "member",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ id: crypto.randomUUID(), exam, level }),
        }),
        env
      );
    const high = await request("note-reading", 6);
    expect(high.status).toBe(200);
    expect(await high.json()).toMatchObject({ level: 6 });
    expect((await request("pitch-visual", 6)).status).toBe(400);
    const pitchFive = await request("pitch-visual", 5);
    expect(pitchFive.status).toBe(200);
    expect(await pitchFive.json()).toMatchObject({ level: 5 });
    expect(
      sqlite
        .prepare(
          "SELECT COUNT(*) AS count FROM scored_sessions WHERE level=6 AND exam='pitch-visual'"
        )
        .get()
    ).toEqual({ count: 0 });
  });
  it("validates, stores, and locks the actual Scored configuration while keeping ten questions", async () => {
    const { sqlite, env } = testBindings();
    sqlite.exec(
      "INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES ('member','Member','student',1,1)"
    );
    const id = crypto.randomUUID();
    const configuration = {
      ...defaultExamConfiguration("chord-ear", 5),
      register: 5,
      answerMode: "full",
      inversions: true,
      playback: { mode: "melody", direction: "descending", spacingMs: 700 },
      replayLimit: 1,
    };
    const send = (body: object) =>
      handleScored(
        new Request("https://site.test/api/scored/start", {
          method: "POST",
          headers: {
            "oai-authenticated-user-id": "member",
            "oai-authenticated-user-email": "member@test.invalid",
            "X-Member-Account": "member",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ id, ...body }),
        }),
        env
      );
    const started = await send({ exam: "chord-ear", level: 5, configuration });
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({ configuration, total: 10 });
    const row = sqlite
      .prepare("SELECT deck,configuration FROM scored_sessions WHERE id=?")
      .get(id) as { deck: string; configuration: string };
    expect(JSON.parse(row.configuration)).toEqual(configuration);
    expect(JSON.parse(row.deck)).toHaveLength(10);
    expect(
      (
        await send({
          exam: "chord-ear",
          level: 5,
          configuration: { ...configuration, register: 3 },
        })
      ).status
    ).toBe(409);
    const invalidId = crypto.randomUUID();
    const invalid = await handleScored(
      new Request("https://site.test/api/scored/start", {
        method: "POST",
        headers: {
          "oai-authenticated-user-id": "member",
          "oai-authenticated-user-email": "member@test.invalid",
          "X-Member-Account": "member",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: invalidId,
          exam: "pitch-ear",
          level: 1,
          configuration: {
            ...defaultExamConfiguration("pitch-ear", 1),
            playback: "harmony",
          },
        }),
      }),
      env
    );
    expect(invalid.status).toBe(400);
    expect(
      sqlite
        .prepare("SELECT COUNT(*) AS count FROM scored_sessions WHERE id=?")
        .get(invalidId)
    ).toEqual({ count: 0 });
  });
  it.each([
    { level: 5, xp: 100, expected: [10, 0] },
    { level: 6, xp: 120, expected: [0, 10] },
  ])("grades the new Rhythm Quiz Level $level at its own XP cap", async ({ level, xp, expected }) => {
    const { sqlite, env } = testBindings();
    sqlite.exec("INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES ('member','Member','student',1,1)");
    const id = crypto.randomUUID();
    const request = (path: string, body: object) =>
      handleScored(new Request("https://site.test/api/scored/" + path, {
        method: "POST",
        headers: {
          "oai-authenticated-user-id": "member",
          "oai-authenticated-user-email": "member@test.invalid",
          "X-Member-Account": "member",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, ...body }),
      }), env);
    const start = await request("start", { exam: "rhythm-quiz", level });
    expect(start.status).toBe(200);
    const row = sqlite.prepare("SELECT deck FROM scored_sessions WHERE id=?").get(id)!;
    const deck = JSON.parse(String(row.deck)) as { correct: string; prompt: string; choices: { id: string }[] }[];
    expect(deck).toHaveLength(10);
    const sourceCounts = (["5", "6"] as const).map(track => {
      const prompts = new Set(QUIZ_QUESTION_BANK[track].map(q => q.prompt));
      return deck.filter(q => prompts.has(q.prompt)).length;
    });
    expect(sourceCounts).toEqual(expected);
    for (const [revision, question] of deck.entries()) {
      const response = await request("submit", {
        action: "answer", revision,
        choice: question.choices.findIndex(option => option.id === question.correct),
      });
      expect(response.status).toBe(200);
      if (revision === 9) {
        expect(await response.json()).toMatchObject({ level, result: { earnedXP: xp } });
      }
    }
  });

  it("grades from persisted answers, writes once on retry, and denies cross-account access", async () => {
    const { sqlite, env } = testBindings();
    sqlite.exec(`INSERT INTO member_profiles (id, display_name, role, created_at, updated_at)
      VALUES ('member','Member','student',1,1),('other','Other','student',1,1)`);
    const id = crypto.randomUUID();
    const request = (which: string, body: object, owner = "member") =>
      handleScored(
        new Request("https://site.test/api/scored/" + which, {
          method: "POST",
          headers: {
            "oai-authenticated-user-id": owner,
            "oai-authenticated-user-email": owner + "@test.invalid",
            "X-Member-Account": owner,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ id, ...body }),
        }),
        env
      );
    const start = await request("start", { exam: "note-reading", level: 3 });
    expect(start.status).toBe(200);
    expect(await start.json()).not.toHaveProperty("deck");
    expect(
      (await request("start", { exam: "note-reading", level: 6 })).status
    ).toBe(409);
    expect(
      (await request("submit", { action: "finish", revision: 0 }, "other"))
        .status
    ).toBe(404);
    const row = sqlite
      .prepare("SELECT deck FROM scored_sessions WHERE id=?")
      .get(id)!;
    const deck = JSON.parse(String(row.deck));
    for (let i = 0; i < deck.length; i++) {
      if (i > 0) expect((await request("submit", { action: "next", revision: i })).status).toBe(200);
      const q = deck[i];
      const response = await request("submit", {
        action: "answer",
        revision: i,
        choice: q.choices.findIndex((c: { id: string }) => c.id === q.correct),
        earnedXP: 9999,
        level: 6,
      });
      expect(response.status).toBe(200);
      if (i === 9)
        expect(await response.json()).toMatchObject({
          result: { earnedXP: 60 },
          cumulativeXP: 60,
        });
    }
    const retry = await request("submit", {
      action: "answer",
      revision: 9,
      choice: null,
    });
    expect(await retry.json()).toMatchObject({
      result: { earnedXP: 60 },
      cumulativeXP: 60,
    });
    expect(
      sqlite.prepare("SELECT COUNT(*) AS total FROM practice_sessions").get()
        ?.total
    ).toBe(1);
  });
});
