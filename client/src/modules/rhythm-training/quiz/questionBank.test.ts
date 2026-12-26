import { describe, expect, it } from "vitest";
import {
  createQuizRun,
  createScoredQuizRun,
  levelFourCoverage,
  DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
  getAvailableQuizQuestionCount,
  QUIZ_QUESTION_BANK,
  quizForm,
  RHYTHM_QUIZ_QUESTION_COUNTS,
  type QuizTrack,
} from "./questionBank";
import { requireValidRhythmPattern } from "../rhythm/validate";
import { hasPointlessTie } from "../rhythm/tiePurpose";
import { cells, isWritablePhrase, readQuizPhrase, readQuizRows, writtenTicks } from "./phraseNotation";
import { deriveRhythmTimeline } from "../rhythm/deriveTimeline";

const tracks: readonly Exclude<QuizTrack, "mixed">[] = [1, 2, 3, 4, 5, 6];
const bankFor = (track: QuizTrack) => QUIZ_QUESTION_BANK[String(track)];

function questionIds(track: QuizTrack, seed: string) {
  const exactCount = Math.min(
    DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
    bankFor(track).length
  );
  return createQuizRun(track, seed, exactCount).map(question => question.id);
}

describe("Rhythm Quiz question bank", () => {
  it("has unique question identities and four distinct authored options with stable answer keys", () => {
    const allQuestionIds = tracks.flatMap(track =>
      bankFor(track).map(q => q.id)
    );
    expect(new Set(allQuestionIds).size).toBe(allQuestionIds.length);

    for (const track of tracks) {
      expect(bankFor(track).length).toBeGreaterThanOrEqual(100);
      for (const question of bankFor(track)) {
        expect(String(question.track)).toBe(String(track));
        expect(question.options).toHaveLength(4);
        expect(new Set(question.options.map(option => option.id)).size).toBe(4);
        expect(
          new Set(
            question.options.map(option =>
              option.label.trim().toLocaleLowerCase()
            )
          ).size
        ).toBe(4);
        expect(
          question.options.some(
            option => option.id === question.correctOptionId
          )
        ).toBe(true);
      }
    }
  });

  it("keeps distinct Level 4 prompts and four valid questions for each new motif", () => {
    const bank = bankFor(4);
    expect(bank.length).toBeGreaterThanOrEqual(100);
    expect(new Set(bank.map(q => q.prompt.trim().toLowerCase())).size).toBe(bank.length);
    for (const [skill, lengths] of [["snap", [360, 120]], ["sandwich", [120, 240, 120]]] as const) {
      const questions = bank.filter(q => levelFourCoverage(q) === skill);
      expect(questions).toHaveLength(4);
      for (const question of questions) {
        if (question.notation?.kind !== "canonical") throw Error(question.id);
        const timeline = deriveRhythmTimeline(question.notation.pattern);
        expect(timeline.totalTicks).toBe(1920);
        const runs = [0, 480, 960, 1440].map(beat =>
          timeline.segments.filter(s => s.absoluteStartTicks >= beat &&
            s.absoluteStartTicks < beat + 480).map(s => s.durationTicks));
        expect(runs).toContainEqual([...lengths]);
      }
    }
  });

  it("answers every generated question correctly, recomputed from the written bar", () => {
    const value: Record<string, number> = { "¼": 3, "½": 6, "¾": 9, "1½": 18 };
    for (const track of tracks) {
      for (const question of bankFor(track).filter(q => q.id.startsWith("rq-"))) {
        if (question.concept === "meter-identification") continue; // checked against its staff below
        const compared = readQuizRows(question.prompt);
        if (compared) {
          const [top, bottom] = compared.meter.split("/").map(Number);
          const beat = bottom === 8 ? 18 : 12;
          const answer = Number(question.correctOptionId.slice(1)) - 1;
          expect(compared.rows).toHaveLength(4);
          const right = compared.rows.map(({ codes, joins }) => {
            const length = codes.map(code => cells[code].lengths.reduce((a, b) => a + b, 0));
            const start = length.map((_, i) => length.slice(0, i).reduce((a, b) => a + b, 0));
            if (!compared.beamed) return start.at(-1)! + length.at(-1)! === (top * 48) / bottom;
            // Every flagged neighbour inside a beat is joined, and none across beats.
            return codes.every((code, i) => {
              const flagged = (k: number) => k < codes.length && !cells[codes[k]].silent && cells[codes[k]].lengths.length === 1 && length[k] < 12;
              const together = flagged(i) && flagged(i + 1) && Math.floor(start[i] / beat) === Math.floor(start[i + 1] / beat);
              return !!joins[i] === together;
            });
          });
          expect(right, question.id).toEqual(right.map((_, i) => i === answer));
          continue;
        }
        const phrase = readQuizPhrase(question.prompt)!;
        const [top, bottom] = phrase.meter.split("/").map(Number);
        const bar = (top * 48) / bottom;
        const lengths = phrase.codes.map(code => cells[code].lengths.reduce((a, b) => a + b, 0));
        const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));
        const total = lengths.reduce((a, b) => a + b, 0);
        const loud = phrase.codes.map(code => !cells[code].silent);
        const answer = question.options.find(o => o.id === question.correctOptionId)!.label;
        const number = Number(/\d+/.exec(answer)?.[0]);
        const ticks = (label: string) => {
          const amount = label.split(" ")[0];
          return label.endsWith("móc đơn") ? Number(amount) * 6 : (value[amount] ?? Number(amount) * 12);
        };
        const ask = phrase.question;
        const check = (actual: unknown, expected: unknown) => expect(actual, `${question.id}: ${ask}`).toBe(expected);
        const written = phrase.codes.flatMap(code => cells[code].lengths.length === 3 ? cells[code].lengths : writtenTicks(code));
        if (/Vạch nhịp nằm/.test(ask)) {
          check(total, 2 * bar);
          check(written.slice(0, number).reduce((a, b) => a + b, 0), bar);
          continue;
        }
        if (/bị thừa/.test(ask)) {
          check(written[number - 1], total - bar);
          check(written.filter(length => length === total - bar).length, 1);
          continue;
        }
        if (/đã đủ/.test(ask)) {
          const off = (total - bar) / (bottom === 8 ? 6 : 12);
          check(answer.replace(/ (phách|móc đơn)$/, ""), off === 0 ? "Vừa đủ" : off > 0 ? `Thừa ${off}` : `Thiếu ${-off}`);
          continue;
        }
        const named: Record<string, number> = { "Nốt móc kép": 3, "Nốt móc đơn": 6, "Nốt móc đơn chấm dôi": 9, "Nốt đen": 12, "Nốt đen chấm dôi": 18, "Nốt trắng": 24, "Nốt trắng chấm dôi": 36, "Nốt tròn": 48, "Dấu lặng móc kép": 3, "Dấu lặng móc đơn": 6, "Dấu lặng đen": 12, "Dấu lặng đen chấm dôi": 18, "Dấu lặng trắng": 24 };
        if (/Điền (nốt|dấu lặng) nào/.test(ask)) {
          check(named[answer], bar - total);
          continue;
        }
        if (/còn thiếu/.test(ask)) {
          const unit = /móc kép/.test(ask) ? 3 : /móc đơn/.test(ask) ? 6 : 12;
          check(number * unit, bar - total);
          continue;
        }
        check(total, bar);
        if (/^Nhóm nốt màu cam là gì/.test(ask)) check(answer, phrase.codes[phrase.marked] === "a" ? "Liên ba móc đơn" : "Liên ba nốt đen");
        else if (/là (nốt|dấu) gì/.test(ask)) check(named[answer], lengths[phrase.marked]);
        else if (/[Dd]ấu lặng trong ô/.test(ask)) check(ticks(answer), lengths.reduce((all, n, i) => all + (loud[i] ? 0 : n), 0));
        else if (/dài bằng một nốt nào/.test(ask)) check(named[answer], lengths[phrase.marked]);
        else if (/màu cam dài/.test(ask)) check(ticks(answer), lengths[phrase.marked]);
        else if (/(rơi vào|bắt đầu ở) đâu/.test(ask)) check((number - 1) * 12 + (/và/.test(answer) ? 6 : 0), starts[phrase.marked]);
        else if (/phách thứ mấy|Đếm theo móc đơn/.test(ask)) check((number - 1) * (bottom === 8 ? 6 : 12), starts[phrase.marked]);
        else throw Error(`Unknown question: ${ask}`);
      }
    }
  });

  it("keeps each generated question to one bar that is mostly notes", () => {
    for (const question of tracks.flatMap(track => bankFor(track)).filter(q => q.id.startsWith("rq-"))) {
      const phrase = readQuizPhrase(question.prompt);
      if (!phrase || /Vạch nhịp nằm|bị thừa/.test(phrase.question)) continue;
      const { codes, meter, unchecked } = phrase;
      const [top, bottom] = meter.split("/").map(Number);
      const length = (code: string) => cells[code].lengths.reduce((a, b) => a + b, 0);
      const bar = (top * 48) / bottom;
      expect(codes.reduce((all, code) => all + length(code), 0)).toBeLessThanOrEqual(unchecked ? bar + 12 : bar);
      expect(codes.some((code, i) => cells[code].silent && codes[i + 1] && cells[codes[i + 1]].silent), question.id).toBe(false);
    }
  });

  it("writes every phrase without a note, rest or triplet running over a barline", () => {
    for (const question of tracks.flatMap(track => bankFor(track))) {
      const phrase = readQuizPhrase(question.prompt);
      if (!phrase || phrase.unchecked) continue;
      const [top, bottom] = phrase.meter.split("/").map(Number);
      expect(isWritablePhrase(phrase.codes, (top * 48) / bottom), question.id).toBe(true);
    }
    expect(isWritablePhrase(["q", "w"], 48)).toBe(false);
    expect(isWritablePhrase(["e", "a"], 48)).toBe(false);
    expect(isWritablePhrase(["h", "q", "T"], 48)).toBe(true);
  });

  it("teaches textbook eighth grouping in 3/8, 6/8 and 9/8", () => {
    for (const [meter, label] of [[3, "Một nhóm 3 móc đơn"], [6, "Hai nhóm 3 móc đơn"], [9, "Ba nhóm 3 móc đơn"]] as const) {
      const question = bankFor(5).find(q => q.id === `l6-${meter}-8-grouping`)!;
      expect(question.options.find(o => o.id === question.correctOptionId)?.label).toBe(label);
    }
  });

  it("explains answers in learner language, without code terms", () => {
    for (const question of tracks.flatMap(track => bankFor(track))) {
      const text = [question.prompt, question.explanation, question.notation?.caption, ...question.options.map(o => o.label)].join(" ");
      expect(text, question.id).not.toMatch(/derive|metadata|canonical|onset|accent|medium|bắt đầu âm|click|Cả mẫu|đơn vị|gõ/i);
    }
  });

  it("shows a bar with its meter for every question, except those that ask which meter it is", () => {
    // These name the meters in the question or the answers, so there is nothing to draw.
    const wordsOnly = ["l3-two-four-meter", "l3-three-four-meter", "l3-four-four-meter", "l3-pulse-unit"];
    for (const question of tracks.flatMap(track => bankFor(track))) {
      if (wordsOnly.includes(question.id)) continue;
      const phrase = readQuizPhrase(question.prompt);
      expect(phrase || readQuizRows(question.prompt) || question.notation, question.id).toBeTruthy();
      if (question.notation?.kind === "canonical" && question.notation.showTimeSignature === false)
        expect(question.concept).toBe("meter-identification");
      // "màu cam" in the question must match an orange figure on the staff.
      if (phrase) expect(phrase.marked >= 0, question.id).toBe(/màu cam/.test(phrase.question));
    }
  });

  it("shows a tie only where the notation needs it, and only in questions about it", () => {
    for (const question of tracks.flatMap(track => bankFor(track))) {
      if (question.notation?.kind === "canonical")
        expect(hasPointlessTie(question.notation.pattern), question.id).toBe(false);
      const phrase = readQuizPhrase(question.prompt);
      const codes = phrase?.codes ?? [];
      codes.forEach((code, i) => {
        if (code !== "t" && code !== "T") return;
        const start = codes.slice(0, i).reduce((all, c) => all + cells[c].lengths.reduce((a, b) => a + b, 0), 0);
        expect(start, question.id).toBe(12); // beat 2 into beat 3 of 4/4
        expect(phrase!.marked, question.id).toBe(i);
      });
    }
  });

  it("does not repeat a question form in a ten-question run", () => {
    for (const track of [...tracks, "mixed"] as const)
      for (let seed = 0; seed < 20; seed++) {
        const forms = createQuizRun(track, `forms-${seed}`, 10).map(quizForm);
        expect(new Set(forms).size, `${track} ${seed}`).toBe(10);
      }
  });

  it("does not reveal the tie answer in its caption", () => {
    const question = bankFor(3).find(q => q.id === "l4-tie-notation")!;
    expect(question.notation?.caption).not.toMatch(/onset|nốt đầu/i);
  });

  it("fills all Level 4 Scored coverage slots before randomizing the 10-question deck", () => {
    const variants = new Set<string>();
    for (let seed = 0; seed < 128; seed++) {
      const deck = createScoredQuizRun(4, `l4-coverage-${seed}`);
      expect(deck).toHaveLength(10);
      expect(new Set(deck.map(q => q.id)).size).toBe(10);
      for (const skill of ["sixteenth", "sixteenth-rest", "snap", "sandwich"]) {
        expect(deck.some(q => levelFourCoverage(q) === skill)).toBe(true);
      }
      for (const q of deck) {
        expect(q.options.filter(option => option.id === q.correctOptionId)).toHaveLength(1);
      }
      variants.add(deck.map(q => q.id).join(","));
    }
    expect(variants.size).toBeGreaterThan(1);
  });

  it("maps the old Level 3 and Level 4 material into new Level 3 without losing the simple-meter questions", () => {
    const level3 = bankFor(3);
    expect(level3.length).toBeGreaterThanOrEqual(100);
    expect(new Set(level3.map(question => question.concept))).toEqual(
      new Set([
        "simple-meter-pulses",
        "meter-identification",
        "dot-arithmetic",
        "tie-continuation",
      ])
    );
    expect(level3.some(question => question.id === "l3-2-4-pulse-count")).toBe(
      true
    );
    expect(level3.some(question => question.id === "l4-dotted-quarter-missing")).toBe(
      true
    );
    expect(level3.some(question => question.id === "l4-tie-no-new-onset")).toBe(
      true
    );
  });

  it("keeps Level 4 focused on sixteenth notes and Level 6 on complex combinations without padding short pools", () => {
    const level4 = bankFor(4);
    expect(level4.length).toBeGreaterThanOrEqual(100);
    expect(
      level4.every(question =>
        /móc kép|sixteenth|đòn gánh|móc giật/i.test(question.prompt + question.explanation)
      )
    ).toBe(true);
    expect(
      level4.some(
        question =>
          question.concept === "dot-arithmetic" ||
          question.concept === "tie-continuation"
      )
    ).toBe(false);

    const level6 = bankFor(6);
    expect(level6.length).toBeGreaterThanOrEqual(100);
    expect(
      level6.every(
        question => question.concept === "complex-rhythm-combinations"
      )
    ).toBe(true);
    expect(createQuizRun(6, "short-bank", level6.length)).toHaveLength(level6.length);
    expect(() => createQuizRun(6, "short-bank", level6.length + 1)).toThrow(
      /unique questions are available/
    );
    expect(new Set(questionIds(6, "short-bank")).size).toBe(10);
  });

  it("retains the Level 1/2, Level 5 track boundaries", () => {
    expect(new Set(bankFor(1).map(question => question.concept))).toEqual(
      new Set([
        "4-4-scaffold",
        "quarter-note",
        "half-note",
        "whole-note",
        "quarter-rest",
      ])
    );
    expect(new Set(bankFor(2).map(question => question.concept))).toEqual(
      new Set([
        "quarter-eighth-equivalence",
        "eighth-rest",
        "binary-subdivision",
      ])
    );
    expect(new Set(bankFor(5).map(question => question.concept))).toEqual(
      new Set([
        "eighth-metronome-count",
        "grouping-in-threes",
        "compound-group-accent",
        "meter-identification",
        "incomplete-bar-fill",
      ])
    );
  });

  it("preserves complete, validator-approved canonical notation stimuli", () => {
    for (const track of tracks) {
      expect(bankFor(track).length).toBeGreaterThanOrEqual(100);
      for (const question of bankFor(track)) {
        const notation = question.notation;
        if (notation?.kind !== "canonical") continue;
        expect(() => requireValidRhythmPattern(notation.pattern)).not.toThrow();
      }
    }
  });

  it("uses deterministic seeded sampling, selects a subset when eligible content exceeds the run cap, and preserves answer identity after option shuffles", () => {
    const first = createQuizRun(3, "stable-seed-a", 10);
    const repeat = createQuizRun(3, "stable-seed-a", 10);
    expect(
      first.map(question => [
        question.id,
        question.options.map(option => option.id),
      ])
    ).toEqual(
      repeat.map(question => [
        question.id,
        question.options.map(option => option.id),
      ])
    );
    expect(first).toHaveLength(10);
    expect(new Set(first.map(question => question.id)).size).toBe(10);
    expect(first.some(question => question.track !== 3)).toBe(false);

    const alternate = createQuizRun(3, "stable-seed-b", 10);
    expect(new Set(alternate.map(question => question.id))).not.toEqual(
      new Set(first.map(question => question.id))
    );

    for (const track of tracks) {
      const count = Math.min(10, bankFor(track).length);
      const shuffled = createQuizRun(track, `options-${String(track)}`, count);
      for (const question of shuffled) {
        const canonical = bankFor(track).find(item => item.id === question.id)!;
        expect(question.correctOptionId).toBe(canonical.correctOptionId);
        expect(new Set(question.options.map(option => option.id))).toEqual(
          new Set(canonical.options.map(option => option.id))
        );
        expect(
          question.options.find(
            option => option.id === question.correctOptionId
          )?.label
        ).toBe(
          canonical.options.find(
            option => option.id === canonical.correctOptionId
          )?.label
        );
      }
    }
  });

  it("keeps meter-identification stimuli uniquely inferable without signature data leaking", () => {
    for (const track of tracks) {
      expect(bankFor(track).length).toBeGreaterThanOrEqual(100);
      for (const question of bankFor(track)) {
        if (question.concept !== "meter-identification") continue;
        expect(question.notation?.kind).toBe("canonical");
        if (question.notation?.kind !== "canonical") continue;
        expect(question.notation.showTimeSignature).toBe(false);
        expect(question.prompt).not.toMatch(/\b\d+\/\d+\b/);
        expect(question.explanation).not.toMatch(/\b\d+\/\d+\b/);
        expect(question.notation.caption).not.toMatch(/\b\d+\/\d+\b/);
        const optionDurations = question.options.map(candidate => {
          const [numerator, denominator] = candidate.label
            .split("/")
            .map(Number);
          return (numerator * 480 * 4) / denominator;
        });
        const pattern = question.notation.pattern;
        const capacity = deriveRhythmTimeline(pattern, 120).meter.measureTicks;
        const correctIndex = question.options.findIndex(
          candidate => candidate.id === question.correctOptionId
        );
        expect(optionDurations[correctIndex]).toBe(capacity);
        expect(optionDurations.filter(duration => duration === capacity)).toHaveLength(1);
      }
    }
  });

  it("spells the Level 6 beat-2 sustain over beat 3 as a tie without changing attack onsets", () => {
    const question = bankFor(6).find(
      candidate => candidate.id === "l5-combo-sixteenths-dotted-eighth-quarter"
    )!;
    expect(question.notation?.kind).toBe("canonical");
    if (question.notation?.kind !== "canonical") return;
    const timeline = deriveRhythmTimeline(question.notation.pattern, 120);
    expect(timeline.totalTicks).toBe(1920);
    expect(timeline.onsets).toEqual([0, 120, 240, 360, 480, 1200, 1440]);
    expect(
      timeline.segments.find(
        segment => segment.segmentId === "l5-combo-beat-three-tied-eighth"
      )
    ).toMatchObject({ absoluteStartTicks: 960, isOnset: false, tieRole: "end" });
    expect(
      timeline.segments.filter(segment => segment.tieGroupId === "l5-combo-beat-boundary-tie")
    ).toHaveLength(2);
  });

  it("creates exact-count, unique Mixed runs from all six curriculum groups with reproducible level diversity", () => {
    expect(RHYTHM_QUIZ_QUESTION_COUNTS).toEqual([5, 10, 20, 30, 50]);
    expect(DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT).toBe(10);
    const first = createQuizRun("mixed", "all-levels-stable", 30);
    const repeat = createQuizRun("mixed", "all-levels-stable", 30);
    expect(first.map(question => [question.id, question.options.map(o => o.id)])).toEqual(
      repeat.map(question => [question.id, question.options.map(o => o.id)])
    );
    expect(first).toHaveLength(30);
    expect(new Set(first.map(question => question.id)).size).toBe(30);
    expect(new Set(first.map(question => String(question.track)))).toEqual(
      new Set(tracks.map(String))
    );
    const sourceIds = new Set(tracks.flatMap(track => bankFor(track).map(q => q.id)));
    expect(first.every(question => sourceIds.has(question.id))).toBe(true);
    for (const count of RHYTHM_QUIZ_QUESTION_COUNTS) {
      expect(createQuizRun("mixed", `mixed-${count}`, count)).toHaveLength(count);
    }
    expect(getAvailableQuizQuestionCount("mixed")).toBe(sourceIds.size);
    expect(() => createQuizRun("mixed", "too-many", sourceIds.size + 1)).toThrow(
      /unique questions are available/
    );
  });
});
