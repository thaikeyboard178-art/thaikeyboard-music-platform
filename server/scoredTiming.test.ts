import { expect, it, vi } from "vitest";
// @ts-expect-error Production Worker module is JavaScript.
import { handleScored } from "../worker/scored.js";
// @ts-expect-error Production Worker module is JavaScript.
import { defaultExamConfiguration } from "../worker/examDeck.js";
import { testBindings } from "./testBindings";

it("enforces the Note Reading deadline, starts the next timer on advance and keeps the 10-question XP formula", async () => {
  const { env, sqlite } = testBindings();
  sqlite.exec(
    "INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES ('member','Member','student',1,1)"
  );
  const id = crypto.randomUUID();
  const configuration = {
    answerMethod: "multiple-choice",
    speedLimitSeconds: 3,
    autoAdvance: false,
  };
  const send = (path: string, body: object) =>
    handleScored(
      new Request("https://site.test/api/scored/" + path, {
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
  const now = vi.spyOn(Date, "now").mockReturnValue(10000);
  try {
    const start = await send("start", {
      exam: "note-reading",
      level: 6,
      configuration: { ...configuration, speedLimitSeconds: null },
    });
    expect(await start.json()).toMatchObject({
      configuration: { ...configuration, curriculumVersion: 2 },
      total: 10,
      remainingMs: 3000,
      question: { note: { position: expect.any(Number) } },
    });
    const deck = JSON.parse(
      String(
        sqlite.prepare("SELECT deck FROM scored_sessions WHERE id=?").get(id)
          ?.deck
      )
    );
    const correct = (i: number) =>
      deck[i].choices.findIndex(
        (c: { id: string }) => c.id === deck[i].correct
      );
    const premature = await send("submit", { action: "timeout", revision: 0 });
    expect(await premature.json()).toMatchObject({ revision: 0 });
    now.mockReturnValue(13001);
    const expired = await send("submit", {
      action: "answer",
      revision: 0,
      choice: correct(0),
    });
    const feedback = await expired.json();
    expect(feedback).toMatchObject({
      revision: 1,
      feedback: { status: "incorrect", choice: "Hết giờ" },
    });
    expect(feedback).not.toHaveProperty("question");
    expect(
      (
        await send("submit", {
          action: "answer",
          revision: 1,
          choice: correct(1),
        })
      ).status
    ).toBe(409);
    for (let revision = 1; revision < 10; revision++) {
      now.mockReturnValue(15000 + revision * 10000);
      const next = await send("submit", { action: "next", revision });
      expect(await next.json()).toMatchObject({ revision, remainingMs: 3000 });
      const response = await send("submit", {
        action: "answer",
        revision,
        choice: correct(revision),
      });
      if (revision === 9)
        expect(await response.json()).toMatchObject({
          result: { correct: 9, incorrect: 1, skipped: 0, earnedXP: 108 },
        });
    }
    const history = sqlite
      .prepare("SELECT configuration FROM practice_sessions WHERE user_id=?")
      .get("member");
    expect(JSON.parse(String(history?.configuration)).settings).toEqual(
      { ...configuration, curriculumVersion: 2 }
    );
  } finally {
    now.mockRestore();
    sqlite.close();
  }
});

it.each(["chord-visual", "chord-ear", "pitch-visual", "pitch-ear"])("honors the feedback transition for %s, including manual advance", async exam => {
  const { env, sqlite } = testBindings();
  try {
    for (const autoAdvance of [false, true]) {
      const id = crypto.randomUUID();
      const send = async (path: string, body: object) => {
        const response = await handleScored(new Request("https://site.test/api/scored/"+path, {
          method:"POST", headers:{"Content-Type":"application/json","X-Member-Account":"guest"},
          body:JSON.stringify({id,...body})
        }),env);
        expect(response.status).toBe(200);
        return response.json();
      };
      const configuration = {...defaultExamConfiguration(exam,1),autoAdvance};
      expect(await send("start",{exam,level:1,configuration})).toMatchObject({configuration});
      const feedback = await send("submit",{action:"answer",revision:0,choice:0});
      expect(feedback).toHaveProperty("feedback.answer");
      expect(feedback).not.toHaveProperty("question");
      expect(await send("submit",{action:"next",revision:1})).toHaveProperty("question");
    }
  } finally { sqlite.close(); }
});
