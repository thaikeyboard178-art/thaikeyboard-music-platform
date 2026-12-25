import { phraseQuestions } from "./phraseQuestions";
import type { RhythmPattern, RhythmTrack } from "../types";
import {
  deriveMeter,
  deriveMeterStructure,
  getDefaultPulseBpm,
} from "../rhythm/meters";
import { PPQ } from "../rhythm/durations";
import { requireValidRhythmPattern } from "../rhythm/validate";
import { deriveRhythmTimeline } from "../rhythm/deriveTimeline";
import { notationSignature } from "../rhythm/signatures";
import { policyForLevel } from "../generation/levels";

export type QuizTrack = RhythmTrack | "mixed";
export type QuizOption = Readonly<{ id: string; label: string }>;
export type QuizNotation =
  | Readonly<{
      kind: "canonical";
      pattern: RhythmPattern;
      caption: string;
      showTimeSignature?: boolean;
    }>
  | Readonly<{
      kind: "illustrative-3-8-partial";
      caption: string;
    }>;
export type QuizQuestion = Readonly<{
  id: string;
  track: QuizTrack;
  concept: string;
  prompt: string;
  options: readonly QuizOption[];
  correctOptionId: string;
  explanation: string;
  notation?: QuizNotation;
}>;

const option = (id: string, label: string): QuizOption => ({ id, label });
function makeQuestion(
  track: QuizTrack,
  id: string,
  concept: string,
  prompt: string,
  options: readonly QuizOption[],
  correctOptionId: string,
  explanation: string,
  notation?: QuizNotation
): QuizQuestion {
  if (!options.some(candidate => candidate.id === correctOptionId)) {
    throw new Error(`Question ${id} refers to an unknown canonical option id`);
  }
  return {
    id,
    track,
    concept,
    prompt,
    options,
    correctOptionId,
    explanation,
    ...(notation ? { notation } : {}),
  };
}

function canonicalPattern(
  id: string,
  meter: RhythmPattern["meter"],
  segments: readonly Readonly<{
    id: string;
    kind?: "note" | "rest";
    denominator: 1 | 2 | 4 | 8 | 16;
    dots?: 0 | 1;
    tieGroupId?: string;
  }>[]
): RhythmPattern {
  return requireValidRhythmPattern({
    id,
    meter,
    tempo: { pulseBpm: getDefaultPulseBpm(meter) },
    measures: [
      {
        id: `${id}-measure-1`,
        segments: segments.map(segment => ({
          id: segment.id,
          kind: segment.kind ?? "note",
          duration: {
            denominator: segment.denominator,
            dots: segment.dots ?? 0,
          },
          ...(segment.tieGroupId ? { tieGroupId: segment.tieGroupId } : {}),
        })),
      },
    ],
  });
}

function meterPattern(
  meter: RhythmPattern["meter"],
  id: string
): RhythmPattern {
  const { measureTicks, pulseTicks, pulseUnit } = deriveMeter(meter);
  const segments: {
    id: string;
    denominator: 1 | 2 | 4 | 8 | 16;
    dots: 0 | 1;
  }[] = [];
  if (pulseUnit.denominator === 2) {
    for (let index = 0; index < measureTicks / (PPQ * 2); index += 1) {
      segments.push({
        id: `${id}-pulse-${index + 1}`,
        denominator: 2,
        dots: 0,
      });
    }
  } else if (pulseUnit.denominator === 4 && pulseUnit.dots === 0) {
    for (let index = 0; index < measureTicks / PPQ; index += 1) {
      segments.push({ id: `${id}-beat-${index + 1}`, denominator: 4, dots: 0 });
    }
  } else {
    for (let index = 0; index < measureTicks / (PPQ / 2); index += 1) {
      segments.push({
        id: `${id}-eighth-${index + 1}`,
        denominator: 8,
        dots: 0,
      });
    }
  }
  if (
    segments.reduce(
      (sum, segment) =>
        sum +
        (segment.denominator === 2
          ? PPQ * 2
          : segment.denominator === 4
            ? PPQ
            : segment.denominator === 8
              ? PPQ / 2
              : 0),
      0
    ) !== measureTicks
  ) {
    throw new Error(
      `Notation fixture ${id} does not match canonical pulse ticks ${pulseTicks}`
    );
  }
  return canonicalPattern(id, meter, segments);
}

const fourFour: RhythmPattern["meter"] = { numerator: 4, denominator: 4 };
const twoFour: RhythmPattern["meter"] = { numerator: 2, denominator: 4 };
const threeFour: RhythmPattern["meter"] = { numerator: 3, denominator: 4 };
const threeEight: RhythmPattern["meter"] = { numerator: 3, denominator: 8 };
const sixEight: RhythmPattern["meter"] = { numerator: 6, denominator: 8 };
const nineEight: RhythmPattern["meter"] = { numerator: 9, denominator: 8 };
const pulseCountWord: Readonly<Record<number, string>> = {
  1: "one",
  2: "two",
  4: "four",
};

function meterIdentityQuestions(
  track: QuizTrack,
  meter: RhythmPattern["meter"],
  label: string
): QuizQuestion {
  const signature = `${meter.numerator}-${meter.denominator}`;
  const meterOptions =
    track === 3
      ? [
          option("meter-2-4", "2/4"),
          option("meter-3-4", "3/4"),
          option("meter-4-4", "4/4"),
          option("meter-5-4", "5/4"),
        ]
      : track === 5
        ? [
            option("meter-3-8", "3/8"),
            option("meter-6-8", "6/8"),
            option("meter-9-8", "9/8"),
            option("meter-12-8", "12/8"),
          ]
        : [
              option("meter-2-4", "2/4"),
              option("meter-3-4", "3/4"),
              option("meter-4-4", "4/4"),
            ];
  return makeQuestion(
    track,
    `${label}-identify-meter`,
    "meter-identification",
    "Ô nhịp trong hình thuộc nhịp nào?",
    meterOptions,
    `meter-${signature}`,
    "Số nốt trong ô là số trên của số chỉ nhịp; loại nốt cho biết số dưới (nốt đen là 4, móc đơn là 8).",
    {
      kind: "canonical",
      pattern: meterPattern(meter, `${label}-canonical-staff`),
      caption:
        "Gợi ý: ô nhịp này đã đủ nốt. Hãy đếm xem có mấy nốt và đó là nốt gì.",
      showTimeSignature: false,
    }
  );
}

function assertMeterIdentificationIsUnique(question: QuizQuestion): void {
  if (question.concept !== "meter-identification") return;
  if (question.notation?.kind !== "canonical")
    throw new Error(`Meter question ${question.id} needs a canonical bar.`);
  if (question.notation.showTimeSignature !== false)
    throw new Error(
      `Meter question ${question.id} must hide its time signature.`
    );
  const matches = question.options.map(candidate => {
    const match = /^(\d+)\/(\d+)$/.exec(candidate.label.trim());
    if (!match) throw new Error(`Invalid meter option in ${question.id}.`);
    const numerator = Number(match[1]);
    const denominator = Number(match[2]);
    const durationTicks = (numerator * PPQ * 4) / denominator;
    if (!Number.isSafeInteger(durationTicks))
      throw new Error(`Invalid meter capacity in ${question.id}.`);
    return { option: candidate, durationTicks };
  });
  const pattern = question.notation.pattern;
  if (pattern.measures.length !== 1)
    throw new Error(
      `Meter question ${question.id} must show one complete bar.`
    );
  const measureTicks = deriveRhythmTimeline(pattern, 120).meter.measureTicks;
  const correct = matches.filter(
    candidate => candidate.option.id === question.correctOptionId
  );
  if (
    correct.length !== 1 ||
    correct[0].durationTicks !== measureTicks ||
    matches.filter(candidate => candidate.durationTicks === measureTicks)
      .length !== 1
  )
    throw new Error(
      `Meter question ${question.id} is not uniquely identifiable.`
    );
}

function assertReadableQuizGrouping(question: QuizQuestion): void {
  if (question.notation?.kind !== "canonical") return;
  const { pattern } = question.notation;
  if (pattern.meter.numerator !== 4 || pattern.meter.denominator !== 4) return;
  const timeline = deriveRhythmTimeline(pattern, 120);
  for (const position of timeline.segments) {
    const segment =
      pattern.measures[position.measureIndex].segments[position.segmentIndex];
    if (
      segment.duration.dots > 0 &&
      position.measureOffsetTicks === PPQ &&
      position.measureOffsetTicks + position.durationTicks > PPQ * 2
    )
      throw new Error(
        `Quiz question ${question.id} hides beat 3 with a dotted value starting on beat 2.`
      );
  }
}

const l1: QuizQuestion[] = [
  makeQuestion(
    1,
    "l1-four-four-quarter-beats",
    "4-4-scaffold",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → đen → đen → đen. Ô nhịp này có mấy phách?",
    [
      option("quarter-beats-2", "2 phách"),
      option("quarter-beats-3", "3 phách"),
      option("quarter-beats-4", "4 phách"),
    ],
    "quarter-beats-4",
    "Nhịp 4/4 có bốn phách, mỗi phách là một nốt đen."
  ),
  makeQuestion(
    1,
    "l1-quarter-value",
    "quarter-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → đen (màu cam) → lặng đen. Nốt đen (màu cam) dài mấy phách?",
    [
      option("quarter-value-half", "Nửa phách"),
      option("quarter-value-one", "1 phách"),
      option("quarter-value-two", "2 phách"),
    ],
    "quarter-value-one",
    "Trong nhịp 4/4, mỗi phách là một nốt đen."
  ),
  makeQuestion(
    1,
    "l1-half-value",
    "half-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng (màu cam) → đen → đen. Nốt trắng (màu cam) dài bằng mấy nốt đen?",
    [
      option("half-as-one-quarter", "1 nốt đen"),
      option("half-as-two-quarters", "2 nốt đen"),
      option("half-as-four-quarters", "4 nốt đen"),
    ],
    "half-as-two-quarters",
    "Nốt trắng kéo dài bằng hai nốt đen."
  ),
  makeQuestion(
    1,
    "l1-whole-value",
    "whole-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: tròn (màu cam). Nốt tròn (màu cam) dài bằng mấy nốt đen?",
    [
      option("whole-as-two-quarters", "2 nốt đen"),
      option("whole-as-three-quarters", "3 nốt đen"),
      option("whole-as-four-quarters", "4 nốt đen"),
    ],
    "whole-as-four-quarters",
    "Nốt tròn kéo dài bằng bốn nốt đen."
  ),
  makeQuestion(
    1,
    "l1-quarter-rest-value",
    "quarter-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → đen → lặng đen (màu cam) → đen. Gặp dấu lặng màu cam, ta im lặng mấy phách?",
    [
      option("quarter-rest-half", "Nửa phách"),
      option("quarter-rest-one", "1 phách"),
      option("quarter-rest-two", "2 phách"),
    ],
    "quarter-rest-one",
    "Nhịp 4/4 có mỗi phách là một nốt đen, nên dấu lặng đen dài đúng 1 phách."
  ),
  makeQuestion(
    1,
    "l1-two-half-notes",
    "half-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → trắng. Hai nốt trắng này dài tổng cộng mấy phách?",
    [
      option("two-halves-two", "2 phách"),
      option("two-halves-four", "4 phách"),
      option("two-halves-eight", "8 phách"),
    ],
    "two-halves-four",
    "Mỗi nốt trắng dài hai phách; hai nốt trắng dài bốn phách."
  ),
  makeQuestion(
    1,
    "l1-one-whole-fills",
    "whole-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: (ô nhịp trống). Ô nhịp này còn trống. Điền một nốt nào vào dấu “?” cho đủ?",
    [
      option("fills-with-quarter", "Nốt đen"),
      option("fills-with-half", "Nốt trắng"),
      option("fills-with-whole", "Nốt tròn"),
    ],
    "fills-with-whole",
    "Ô 4/4 có 4 phách. Nốt tròn dài đúng 4 phách nên một nốt là đủ ô."
  ),
  makeQuestion(
    1,
    "l1-two-beat-note",
    "half-note",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → đen. Ô nhịp này còn thiếu một nốt. Điền nốt nào vào dấu “?” cho đủ?",
    [
      option("two-beats-quarter", "Nốt đen"),
      option("two-beats-half", "Nốt trắng"),
      option("two-beats-whole", "Nốt tròn"),
    ],
    "two-beats-half",
    "Hai nốt đen đã chiếm 2 phách. Ô 4/4 còn thiếu 2 phách, đúng bằng một nốt trắng."
  ),
  makeQuestion(
    1,
    "l1-half-and-rest-missing",
    "quarter-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → lặng đen. Ô nhịp này còn thiếu mấy nốt đen?",
    [
      option("missing-1", "1 nốt đen"),
      option("missing-2", "2 nốt đen"),
      option("missing-3", "3 nốt đen"),
      option("missing-4", "4 nốt đen"),
    ],
    "missing-1",
    "Nốt trắng dài 2 phách, dấu lặng đen chiếm 1 phách. Ô 4/4 có 4 phách nên còn thiếu 1 nốt đen."
  ),
  makeQuestion(
    1,
    "l1-whole-note-staff",
    "whole-note",
    "Nốt tròn trong hình dài mấy phách?",
    [
      option("staff-whole-2", "2 phách"),
      option("staff-whole-3", "3 phách"),
      option("staff-whole-4", "4 phách"),
    ],
    "staff-whole-4",
    "Nốt tròn có trường độ bốn nốt đen và lấp đầy ô 4/4.",
    {
      kind: "canonical",
      pattern: canonicalPattern("l1-whole-note-complete-bar", fourFour, [
        { id: "l1-whole-note", denominator: 1 },
      ]),
      caption: "Nốt tròn trong một ô 4/4 hoàn chỉnh.",
    }
  ),
];

const l2: QuizQuestion[] = [
  makeQuestion(
    2,
    "l2-quarter-two-eighths",
    "quarter-eighth-equivalence",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen (màu cam) → đen → trắng. Nốt đen (màu cam) dài bằng mấy nốt móc đơn?",
    [
      option("quarter-to-one-eighth", "1 nốt móc đơn"),
      option("quarter-to-two-eighths", "2 nốt móc đơn"),
      option("quarter-to-four-eighths", "4 nốt móc đơn"),
    ],
    "quarter-to-two-eighths",
    "Một nốt đen chia đôi thành hai nốt móc đơn bằng nhau."
  ),
  makeQuestion(
    2,
    "l2-eighth-rest",
    "eighth-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → đen → móc đơn → lặng móc đơn (màu cam) → đen. Gặp dấu lặng màu cam, ta im lặng bao lâu?",
    [
      option("eighth-rest-quarter", "1 phách"),
      option("eighth-rest-half-quarter", "Nửa phách"),
      option("eighth-rest-two", "2 phách"),
    ],
    "eighth-rest-half-quarter",
    "Dấu lặng móc đơn im lặng trong thời gian của một nốt móc đơn, bằng nửa nốt đen."
  ),
  makeQuestion(
    2,
    "l2-binary-subdivision",
    "binary-subdivision",
    "Nhịp 4/4, đọc từ đầu ô nhịp: móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn. Ta đếm ô nhịp này là “1 và 2 và 3 và 4 và”. Mỗi phách được chia đều thành mấy phần?",
    [
      option("binary-two", "2 phần bằng nhau"),
      option("binary-three", "3 phần bằng nhau"),
      option("binary-four", "4 phần bằng nhau"),
    ],
    "binary-two",
    "Mỗi phách có hai phần bằng nhau: số đếm và chữ “và”."
  ),
  makeQuestion(
    2,
    "l2-eighth-is-half-quarter",
    "quarter-eighth-equivalence",
    "Nhịp 4/4, đọc từ đầu ô nhịp: móc đơn (màu cam) → móc đơn → đen → trắng. Nốt móc đơn (màu cam) dài bằng bao nhiêu phần nốt đen?",
    [
      option("l2-eighth-quarter-one-fourth", "Một phần tư"),
      option("l2-eighth-quarter-half", "Một nửa"),
      option("l2-eighth-quarter-whole", "Toàn bộ"),
    ],
    "l2-eighth-quarter-half",
    "Hai nốt móc đơn bằng một nốt đen; mỗi móc đơn bằng một nửa."
  ),
  makeQuestion(
    2,
    "l2-two-eighths-one-beat",
    "quarter-eighth-equivalence",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → móc đơn → móc đơn → đen. Hai móc đơn trong ô nhịp này cộng lại dài bằng nốt nào?",
    [
      option("two-eighth-quarter", "Nốt đen"),
      option("two-eighth-half", "Nốt trắng"),
      option("two-eighth-whole", "Nốt tròn"),
    ],
    "two-eighth-quarter",
    "Mỗi móc đơn dài nửa phách, nên hai móc đơn dài 1 phách, bằng một nốt đen."
  ),
  makeQuestion(
    2,
    "l2-eighth-rest-silence",
    "eighth-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → móc đơn → lặng móc đơn (màu cam) → trắng. Đang chơi mà gặp dấu lặng màu cam thì làm thế nào?",
    [
      option("rest-does-not-occupy", "Bỏ qua, chơi ngay nốt tiếp theo"),
      option("rest-occupies-duration", "Im lặng nửa phách rồi chơi tiếp"),
      option("rest-adds-duration", "Im lặng một phách rồi chơi tiếp"),
    ],
    "rest-occupies-duration",
    "Dấu lặng móc đơn dài nửa phách. Ta không đánh nhưng vẫn phải đếm đủ thời gian đó."
  ),
  makeQuestion(
    2,
    "l2-eighths-missing",
    "binary-subdivision",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → móc đơn → móc đơn. Ô nhịp này còn thiếu mấy nốt móc đơn?",
    [
      option("missing-2", "2 nốt móc đơn"),
      option("missing-3", "3 nốt móc đơn"),
      option("missing-4", "4 nốt móc đơn"),
      option("missing-6", "6 nốt móc đơn"),
    ],
    "missing-4",
    "Nốt đen và hai móc đơn đã chiếm 2 phách. Còn 2 phách, mỗi phách bằng 2 móc đơn: 2 × 2 = 4."
  ),
  makeQuestion(
    2,
    "l2-pair-completes-quarter",
    "quarter-eighth-equivalence",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → đen. Ô nhịp này còn thiếu 1 phách. Thêm gì vào thì vừa đủ ô?",
    [
      option("pair-one-eighth", "Một móc đơn"),
      option("pair-two-eighths", "Hai móc đơn"),
      option("pair-two-quarters", "Hai nốt đen"),
    ],
    "pair-two-eighths",
    "Mỗi móc đơn dài nửa phách, nên hai móc đơn dài 1 phách, bằng một nốt đen."
  ),
  makeQuestion(
    2,
    "l2-eighth-and-rest-total",
    "eighth-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → móc đơn → lặng móc đơn → trắng. Móc đơn và dấu lặng móc đơn trong ô nhịp này cộng lại dài bằng nốt nào?",
    [
      option("l2-eighth-and-rest-total-eighth", "Nốt móc đơn"),
      option("l2-eighth-and-rest-total-quarter", "Nốt đen"),
      option("l2-eighth-and-rest-total-half", "Nốt trắng"),
      option("l2-eighth-and-rest-total-whole", "Nốt tròn"),
    ],
    "l2-eighth-and-rest-total-quarter",
    "Mỗi hình dài nửa phách, cộng lại được 1 phách, bằng một nốt đen."
  ),
  makeQuestion(
    2,
    "l2-eighth-split-staff",
    "binary-subdivision",
    "Hai móc đơn trong hình dài tổng cộng mấy phách?",
    [
      option("staff-eighths-half", "Nửa phách"),
      option("staff-eighths-one", "1 phách"),
      option("staff-eighths-two", "2 phách"),
    ],
    "staff-eighths-one",
    "Hai móc đơn bằng một phách nốt đen.",
    {
      kind: "canonical",
      pattern: canonicalPattern("l2-eighth-pair-staff", fourFour, [
        { id: "l2-eighth-a", denominator: 8 },
        { id: "l2-eighth-b", denominator: 8 },
        { id: "l2-quarter-a", denominator: 4 },
        { id: "l2-quarter-b", denominator: 4 },
        { id: "l2-quarter-c", denominator: 4 },
      ]),
      caption: "Hai móc đơn và ba nốt đen trong ô 4/4 hoàn chỉnh.",
    }
  ),
];

const l3Meters = [twoFour, threeFour, fourFour] as const;
const l3: QuizQuestion[] = [
  ...l3Meters.map(meter => {
    const derived = deriveMeter(meter);
    return makeQuestion(
      3,
      `l3-${meter.numerator}-4-pulse-count`,
      "simple-meter-pulses",
      `Nhịp ${meter.numerator}/4, đọc từ đầu ô nhịp: ${{ 2: "đen → đen", 3: "trắng → đen", 4: "trắng → trắng" }[meter.numerator as 2 | 3 | 4]}. Ô nhịp này có mấy phách?`,
      [
        option("simple-pulses-2", "2 phách"),
        option("simple-pulses-3", "3 phách"),
        option("simple-pulses-4", "4 phách"),
        option("simple-pulses-5", "5 phách"),
      ],
      `simple-pulses-${derived.pulseCount}`,
      `Số trên cho biết ô nhịp có ${derived.pulseCount} phách; số 4 bên dưới cho biết mỗi phách là một nốt đen.`
    );
  }),
  ...l3Meters.map(meter =>
    meterIdentityQuestions(3, meter, `l3-${meter.numerator}-4`)
  ),
  makeQuestion(
    3,
    "l3-three-four-meter",
    "simple-meter-pulses",
    "Nhịp nào có đúng ba phách nốt đen mỗi ô?",
    [
      option("meter-2-4", "2/4"),
      option("meter-3-4", "3/4"),
      option("meter-4-4", "4/4"),
    ],
    "meter-3-4",
    "Trong các nhịp đơn được học, 3/4 có ba phách nốt đen."
  ),
  makeQuestion(
    3,
    "l3-two-four-meter",
    "simple-meter-pulses",
    "Nhịp nào có đúng hai phách nốt đen mỗi ô?",
    [
      option("meter-2-4", "2/4"),
      option("meter-3-4", "3/4"),
      option("meter-4-4", "4/4"),
    ],
    "meter-2-4",
    "2/4 có hai phách nốt đen mỗi ô."
  ),
  makeQuestion(
    3,
    "l3-four-four-meter",
    "simple-meter-pulses",
    "Nhịp nào có đúng bốn phách nốt đen mỗi ô?",
    [
      option("meter-2-4", "2/4"),
      option("meter-3-4", "3/4"),
      option("meter-4-4", "4/4"),
    ],
    "meter-4-4",
    "4/4 có bốn phách nốt đen mỗi ô."
  ),
  makeQuestion(
    3,
    "l3-pulse-unit",
    "simple-meter-pulses",
    "Trong các nhịp 2/4, 3/4 và 4/4, mỗi phách là nốt gì?",
    [
      option("l3-unit-eighth", "Nốt móc đơn"),
      option("l3-unit-quarter", "Nốt đen"),
      option("l3-unit-half", "Nốt trắng"),
    ],
    "l3-unit-quarter",
    "Số 4 ở dưới cho biết mỗi phách là một nốt đen."
  ),
];

const dottedQuarterAndEighth = canonicalPattern(
  "l4-dotted-quarter-and-eighth",
  fourFour,
  [
    { id: "l4-dotted-quarter", denominator: 4, dots: 1 },
    { id: "l4-eighth", denominator: 8 },
    { id: "l4-half", denominator: 2 },
  ]
);
const tiedQuarterPair = canonicalPattern("l4-tied-quarter-pair", fourFour, [
  { id: "l4-first-quarter", denominator: 4 },
  { id: "l4-tie-start", denominator: 4, tieGroupId: "l4-tie" },
  { id: "l4-tie-continuation", denominator: 4, tieGroupId: "l4-tie" },
  { id: "l4-final-quarter", denominator: 4 },
]);
const l3DottedAndTies: QuizQuestion[] = [
  makeQuestion(
    3,
    "l4-dotted-quarter-missing",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen chấm dôi → móc đơn. Ô nhịp này còn thiếu mấy nốt đen?",
    [
      option("l4-dotted-quarter-missing-0", "1 nốt đen"),
      option("l4-dotted-quarter-missing-1", "2 nốt đen"),
      option("l4-dotted-quarter-missing-2", "3 nốt đen"),
      option("l4-dotted-quarter-missing-3", "4 nốt đen"),
    ],
    "l4-dotted-quarter-missing-1",
    "Nốt đen chấm dôi dài 1½ phách, móc đơn dài ½ phách, cộng lại là 2 phách. Còn thiếu 2 phách."
  ),
  makeQuestion(
    3,
    "l4-dotted-half",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng chấm dôi (màu cam) → đen. Nốt trắng chấm dôi (màu cam) dài bằng mấy nốt đen?",
    [
      option("dotted-half-two", "2 nốt đen"),
      option("dotted-half-three", "3 nốt đen"),
      option("dotted-half-four", "4 nốt đen"),
    ],
    "dotted-half-three",
    "Nốt trắng dài hai nốt đen; dấu chấm thêm một nốt đen nữa."
  ),
  makeQuestion(
    3,
    "l4-dot-extension",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen chấm dôi (màu cam) → móc đơn → trắng. Dấu chấm đứng sau nốt màu cam làm nốt đó dài thêm bao nhiêu?",
    [
      option("dot-add-third", "Một phần ba nốt gốc"),
      option("dot-add-half", "Một nửa nốt gốc"),
      option("dot-add-double", "Gấp đôi nốt gốc"),
    ],
    "dot-add-half",
    "Một dấu chấm làm tăng trường độ thêm một nửa giá trị của nốt không chấm."
  ),
  makeQuestion(
    3,
    "l4-dotted-quarter-eighth",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng → đen chấm dôi → móc đơn. Nốt đen chấm dôi và móc đơn trong ô nhịp này cộng lại dài bằng mấy nốt đen?",
    [
      option("dotted-plus-eighth-one", "1 nốt đen"),
      option("dotted-plus-eighth-two", "2 nốt đen"),
      option("dotted-plus-eighth-three", "3 nốt đen"),
    ],
    "dotted-plus-eighth-two",
    "1½ phách cộng ½ phách bằng 2 phách."
  ),
  makeQuestion(
    3,
    "l4-dotted-quarter-eighths",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen chấm dôi (màu cam) → móc đơn → đen → đen. Nốt đen chấm dôi (màu cam) dài bằng mấy móc đơn?",
    [
      option("dotted-quarter-two-eighths", "2 móc đơn"),
      option("dotted-quarter-three-eighths", "3 móc đơn"),
      option("dotted-quarter-four-eighths", "4 móc đơn"),
    ],
    "dotted-quarter-three-eighths",
    "Một nốt đen bằng hai móc đơn; dấu chấm cộng thêm một móc đơn nữa."
  ),
  makeQuestion(
    3,
    "l4-tie-no-new-onset",
    "tie-continuation",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → (đen nối sang đen) (màu cam) → đen. Hai nốt nối (màu cam) chơi thế nào?",
    [
      option("l4-tie-no-new-onset-0", "Đánh tách rời cả hai nốt"),
      option("l4-tie-no-new-onset-1", "Đánh nốt đầu rồi giữ, không đánh lại"),
      option("l4-tie-no-new-onset-2", "Đánh nốt đầu, nghỉ ở nốt sau"),
      option("l4-tie-no-new-onset-3", "Chỉ đánh nốt sau"),
    ],
    "l4-tie-no-new-onset-1",
    "Dấu nối gộp hai nốt thành một tiếng ngân dài: đánh nốt đầu và giữ cho hết nốt sau."
  ),
  makeQuestion(
    3,
    "l4-tied-quarter-total",
    "tie-continuation",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → (đen nối sang đen) (màu cam) → đen. Hai nốt nối (màu cam) ngân tổng cộng mấy phách?",
    [
      option("tie-total-one", "1 phách"),
      option("tie-total-two", "2 phách"),
      option("tie-total-four", "4 phách"),
    ],
    "tie-total-two",
    "Hai trường độ nốt đen nối nhau tạo tiếng kéo dài hai phách nhưng chỉ đánh một lần ở nốt đầu."
  ),
  makeQuestion(
    3,
    "l4-tie-notation",
    "tie-continuation",
    "Hai nốt đen trong hình có dấu nối. Đến nốt thứ hai có đánh lại không?",
    [
      option("tie-example-yes", "Có, đánh lại như nốt đầu"),
      option("tie-example-no", "Không, chỉ ngân tiếp nốt trước"),
      option("tie-example-rest", "Không, vì đó là dấu lặng"),
    ],
    "tie-example-no",
    "Dấu nối làm nốt thứ hai tiếp tục trường độ, không khởi phát tiếng mới.",
    {
      kind: "canonical",
      pattern: tiedQuarterPair,
      caption: "Ô nhịp 4/4: nốt đen ở phách 2 nối sang nốt đen ở phách 3.",
    }
  ),
  makeQuestion(
    3,
    "l4-dotted-notation",
    "dot-arithmetic",
    "Nốt đen chấm dôi trong hình dài mấy phách?",
    [
      option("dotted-staff-one", "1 phách"),
      option("dotted-staff-one-half", "1½ phách"),
      option("dotted-staff-two", "2 phách"),
    ],
    "dotted-staff-one-half",
    "Trường độ viết là 1 nốt đen + một nửa nốt đen.",
    {
      kind: "canonical",
      pattern: dottedQuarterAndEighth,
      caption: "Nốt đen chấm dôi, móc đơn và nốt trắng trong ô 4/4.",
    }
  ),
  makeQuestion(
    3,
    "l4-dotted-half-missing",
    "dot-arithmetic",
    "Nhịp 4/4, đọc từ đầu ô nhịp: trắng chấm dôi. Ô nhịp này còn thiếu mấy nốt móc đơn?",
    [
      option("missing-1", "1 nốt móc đơn"),
      option("missing-2", "2 nốt móc đơn"),
      option("missing-3", "3 nốt móc đơn"),
      option("missing-4", "4 nốt móc đơn"),
    ],
    "missing-2",
    "Nốt trắng chấm dôi dài 3 phách. Còn thiếu 1 phách, bằng 2 móc đơn."
  ),
];

const l5Sixteenths = canonicalPattern("l5-sixteenths-complete-bar", fourFour, [
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `l5-sixteenth-${index + 1}`,
    denominator: 16 as const,
  })),
  ...Array.from({ length: 3 }, (_, index) => ({
    id: `l5-quarter-${index + 1}`,
    denominator: 4 as const,
  })),
]);
type LevelFourSkill = "sixteenth" | "sixteenth-rest" | "snap" | "sandwich";

function levelFourMotif(
  id: string,
  skill: "snap" | "sandwich",
  beat: 1 | 2 | 3 | 4,
  prompt: string,
  answers: readonly [string, string, string, string],
  explanation: string
): QuizQuestion {
  const motif = skill === "snap"
    ? [{ denominator: 8, dots: 1 }, { denominator: 16 }] as const
    : [{ denominator: 16 }, { denominator: 8 }, { denominator: 16 }] as const;
  const pattern = canonicalPattern(
    id, fourFour,
    Array.from({ length: 4 }, (_, i) => i === beat - 1 ? motif : [{ denominator: 4 } as const])
      .flat()
      .map((duration, i) => ({ ...duration, id: `${id}-${i + 1}` }))
  );
  const options = answers.map((label, i) => option(`${id}-${i + 1}`, label));
  return makeQuestion(4, id, skill, prompt, options, options[0].id, explanation, {
    kind: "canonical",
    pattern,
    caption: `Ô nhịp 4/4. Quan sát nhóm nốt ở phách ${beat}.`,
  });
}

const l4: QuizQuestion[] = [
  makeQuestion(
    4,
    "l5-sixteenth-rest",
    "sixteenth-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → lặng móc kép (màu cam) → móc kép → móc kép → móc kép → trắng. Dấu lặng màu cam dài bằng nốt nào?",
    [
      option("sixteenth-rest-quarter", "Một nốt đen"),
      option("sixteenth-rest-eighth", "Một nốt móc đơn"),
      option("sixteenth-rest-sixteenth", "Một nốt móc kép"),
    ],
    "sixteenth-rest-sixteenth",
    "Dấu lặng móc kép im lặng trong đúng trường độ của một móc kép."
  ),
  makeQuestion(
    4,
    "l5-rest-duration",
    "sixteenth-rest",
    "Nhịp 4/4, đọc từ đầu ô nhịp: đen → móc đơn → móc kép → lặng móc kép (màu cam) → trắng. Đang chơi mà gặp dấu lặng màu cam thì làm thế nào?",
    [
      option("l5-rest-duration-0", "Bỏ qua, chơi ngay nốt tiếp theo"),
      option("l5-rest-duration-1", "Im lặng ¼ phách rồi chơi tiếp"),
      option("l5-rest-duration-2", "Im lặng ½ phách rồi chơi tiếp"),
      option("l5-rest-duration-3", "Im lặng 1 phách rồi chơi tiếp"),
    ],
    "l5-rest-duration-1",
    "Đây là dấu lặng móc kép, dài ¼ phách. Ta không đánh nhưng vẫn phải đếm đủ thời gian đó."
  ),
  levelFourMotif("l4-snap-second-entry", "snap", 1,
    "Đếm phách 1 thành 4 móc kép: 1 – 2 – 3 – 4. Nốt thứ hai của cụm móc giật rơi vào số mấy?",
    ["Số 4", "Số 1", "Số 2", "Số 3"],
    "Nốt đầu là móc đơn chấm dôi, chiếm số 1, 2 và 3. Nốt thứ hai rơi vào số 4."),
  levelFourMotif("l4-snap-first-length", "snap", 2,
    "Nốt đầu của cụm móc giật ở phách 2 dài bao nhiêu phách?",
    ["3/4 phách", "1/4 phách", "1/2 phách", "1 phách"],
    "Móc đơn dài nửa phách. Dấu chấm dôi thêm một nửa trường độ đó, tức 1/4 phách."),
  levelFourMotif("l4-snap-remove-dot", "snap", 3,
    "Nếu bỏ dấu chấm dôi ở phách 3 thì phách đó còn thiếu bao nhiêu?",
    ["Một móc kép", "Một móc đơn", "Một nốt đen", "Không thiếu"],
    "Bỏ chấm dôi làm mất nửa giá trị móc đơn, bằng đúng một móc kép."),
  levelFourMotif("l4-snap-length-ratio", "snap", 4,
    "Ở phách 4, nốt đầu dài gấp mấy lần nốt móc kép đứng sau?",
    ["3 lần", "2 lần", "4 lần", "1 lần"],
    "Nốt đầu dài bằng 3 móc kép, nốt sau dài 1 móc kép, nên gấp 3 lần."),
  levelFourMotif("l4-sandwich-attack-grid", "sandwich", 1,
    "Đếm phách 1 thành 4 móc kép: 1 – 2 – 3 – 4. Ba nốt của cụm đòn gánh rơi vào những số nào?",
    ["1, 2 và 4", "1, 2 và 3", "1, 3 và 4", "2, 3 và 4"],
    "Móc kép đầu ở số 1. Móc đơn ở số 2 và ngân qua số 3. Móc kép cuối ở số 4."),
  levelFourMotif("l4-sandwich-edge-total", "sandwich", 2,
    "Cụm đòn gánh ở phách 2: nốt đầu và nốt cuối cộng lại dài bằng nốt nào?",
    ["Một móc đơn", "Một móc kép", "Một móc đơn chấm dôi", "Một nốt đen"],
    "Nốt đầu và nốt cuối đều là móc kép. Hai móc kép dài bằng một móc đơn."),
  levelFourMotif("l4-sandwich-middle-split", "sandwich", 3,
    "Cụm đòn gánh ở phách 3: nếu tách nốt giữa thành hai móc kép thì điều gì thay đổi?",
    ["Thêm một nốt, độ dài không đổi", "Số nốt không đổi, độ dài tăng",
     "Thêm hai nốt, độ dài không đổi", "Bớt một nốt, độ dài giảm"],
    "Một nốt móc đơn trở thành hai nốt móc kép. Hai móc kép vẫn dài bằng đúng một móc đơn."),
  levelFourMotif("l4-sandwich-gap-pair", "sandwich", 4,
    "Cụm đòn gánh ở phách 4: nốt đầu rồi nốt giữa dài lần lượt bằng mấy móc kép?",
    ["1 rồi 2", "2 rồi 1", "1 rồi 1", "2 rồi 2"],
    "Nốt đầu là một móc kép. Nốt giữa là móc đơn, dài bằng 2 móc kép."),
];

const l5ComboPatterns = {
  dottedQuarterEighthHalf: canonicalPattern(
    "l5-combo-dotted-eighth-half",
    fourFour,
    [
      { id: "l5-combo-dotted-quarter", denominator: 4, dots: 1 },
      { id: "l5-combo-eighth", denominator: 8 },
      { id: "l5-combo-half", denominator: 2 },
    ]
  ),
  sixteenthsDottedEighthQuarter: canonicalPattern(
    "l5-combo-sixteenths-dotted-eighth-quarter",
    fourFour,
    [
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `l5-combo-sixteenth-${index + 1}`,
        denominator: 16 as const,
      })),
      {
        id: "l5-combo-beat-two-quarter",
        denominator: 4,
        tieGroupId: "l5-combo-beat-boundary-tie",
      },
      {
        id: "l5-combo-beat-three-tied-eighth",
        denominator: 8,
        tieGroupId: "l5-combo-beat-boundary-tie",
      },
      { id: "l5-combo-eighth", denominator: 8 },
      { id: "l5-combo-quarter", denominator: 4 },
    ]
  ),
  tiedPairAndSixteenths: canonicalPattern(
    "l5-combo-tied-pair-sixteenths",
    fourFour,
    [
      { id: "l5-combo-final-quarter", denominator: 4 },
      { id: "l5-combo-tie-start", denominator: 4, tieGroupId: "l5-combo-tie" },
      {
        id: "l5-combo-tie-continuation",
        denominator: 4,
        tieGroupId: "l5-combo-tie",
      },
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `l5-combo-tie-sixteenth-${index + 1}`,
        denominator: 16 as const,
      })),
    ]
  ),
  restDottedAndSixteenths: canonicalPattern(
    "l5-combo-rest-dotted-sixteenths",
    fourFour,
    [
      { id: "l5-combo-quarter-rest", kind: "rest", denominator: 4 },
      {
        id: "l5-combo-rest-tie-start",
        denominator: 4,
        tieGroupId: "l5-combo-rest-beat-boundary-tie",
      },
      {
        id: "l5-combo-rest-tie-continuation",
        denominator: 8,
        tieGroupId: "l5-combo-rest-beat-boundary-tie",
      },
      { id: "l5-combo-rest-eighth", denominator: 8 },
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `l5-combo-rest-sixteenth-${index + 1}`,
        denominator: 16 as const,
      })),
    ]
  ),
} as const;

const complexCombinations: QuizQuestion[] = [
  makeQuestion(
    6,
    "l5-combo-dotted-eighth-half",
    "complex-rhythm-combinations",
    "Nốt đen chấm dôi, móc đơn và nốt trắng trong hình dài tổng cộng mấy phách?",
    [
      option("l5-combo-total-3", "3 phách"),
      option("l5-combo-total-4", "4 phách"),
      option("l5-combo-total-5", "5 phách"),
      option("l5-combo-total-6", "6 phách"),
    ],
    "l5-combo-total-4",
    "Nốt đen chấm dôi là 1½ phách, móc đơn là ½ phách, nốt trắng là 2 phách: tổng cộng 4 phách.",
    {
      kind: "canonical",
      pattern: l5ComboPatterns.dottedQuarterEighthHalf,
      caption: "Tổ hợp chấm dôi, móc đơn và nốt trắng trong ô 4/4.",
    }
  ),
  makeQuestion(
    6,
    "l5-combo-sixteenths-dotted-eighth-quarter",
    "complex-rhythm-combinations",
    "Phần đứng trước nốt đen cuối cùng trong hình dài mấy phách?",
    [
      option("l5-combo-part-2", "2 phách"),
      option("l5-combo-part-2-half", "2½ phách"),
      option("l5-combo-part-3", "3 phách"),
      option("l5-combo-part-4", "4 phách"),
    ],
    "l5-combo-part-3",
    "Bốn móc kép bằng 1 phách; nốt đen nối móc đơn giữ tiếng trong 1½ phách, không đánh lại ở phần nối; móc đơn kế tiếp là ½. Tổng cộng 3 phách.",
    {
      kind: "canonical",
      pattern: l5ComboPatterns.sixteenthsDottedEighthQuarter,
      caption:
        "Bốn móc kép; nốt đen nối qua ranh giới phách; móc đơn và nốt đen.",
    }
  ),
  makeQuestion(
    6,
    "l5-combo-tied-pair-sixteenths",
    "complex-rhythm-combinations",
    "Hai nốt đen có dấu nối và bốn móc kép trong hình dài tổng cộng mấy phách?",
    [
      option("l5-combo-tie-sixteenths-2", "2 phách"),
      option("l5-combo-tie-sixteenths-3", "3 phách"),
      option("l5-combo-tie-sixteenths-4", "4 phách"),
      option("l5-combo-tie-sixteenths-5", "5 phách"),
    ],
    "l5-combo-tie-sixteenths-3",
    "Hai nốt đen được nối giữ tiếng trong 2 phách; bốn móc kép bằng 1 phách, tổng cộng 3 phách.",
    {
      kind: "canonical",
      pattern: l5ComboPatterns.tiedPairAndSixteenths,
      caption: "Một nốt đen, hai nốt đen có dấu nối và bốn móc kép.",
    }
  ),
  makeQuestion(
    6,
    "l5-combo-rest-dotted-sixteenths",
    "complex-rhythm-combinations",
    "Phần đứng sau dấu lặng đen trong hình dài mấy phách?",
    [
      option("l5-combo-after-rest-2", "2 phách"),
      option("l5-combo-after-rest-3", "3 phách"),
      option("l5-combo-after-rest-4", "4 phách"),
      option("l5-combo-after-rest-5", "5 phách"),
    ],
    "l5-combo-after-rest-3",
    "Bỏ dấu lặng đầu, phần còn lại gồm nốt đen nối móc đơn (1½ phách), móc đơn kế tiếp (½ phách) và bốn móc kép (1 phách): tổng cộng 3 phách.",
    {
      kind: "canonical",
      pattern: l5ComboPatterns.restDottedAndSixteenths,
      caption: "Dấu lặng, nốt nối qua ranh giới phách, móc đơn và móc kép.",
    }
  ),
];

function eighthCount(meter: RhythmPattern["meter"]): number {
  return deriveMeterStructure(meter, PPQ / 2).subdivisionStarts.length;
}
/** How textbooks beam the eighths of each meter; 3/8 is one group of three. */
function groupingText(meter: RhythmPattern["meter"]): string {
  return Array.from({ length: meter.numerator / 3 }, () => 3).join("+");
}
function mediumEighthBeats(meter: RhythmPattern["meter"]): number[] {
  const structure = deriveMeterStructure(meter, PPQ / 2);
  return structure.accentPositions
    .filter(position => position.level === "medium")
    .map(position => structure.subdivisionStarts.indexOf(position.tick) + 1);
}

const groupingInThrees: QuizQuestion[] = [
  ...([threeEight, sixEight, nineEight] as const).map(meter => {
    const count = eighthCount(meter);
    return makeQuestion(
      5,
      `l6-${meter.numerator}-8-eighth-beats`,
      "eighth-metronome-count",
      `Nhịp ${meter.numerator}/8, đọc từ đầu ô nhịp: ${{ 3: "đen → móc đơn", 6: "đen chấm dôi → đen → móc đơn", 9: "đen chấm dôi → đen → móc đơn → đen chấm dôi" }[meter.numerator as 3 | 6 | 9]}. Ô nhịp này dài bằng mấy móc đơn?`,
      [
        option(`eighth-count-${count - 1}`, `${count - 1} móc đơn`),
        option(`eighth-count-${count}`, `${count} móc đơn`),
        option(`eighth-count-${count + 1}`, `${count + 1} móc đơn`),
        option(`eighth-count-${count + 2}`, `${count + 2} móc đơn`),
      ],
      `eighth-count-${count}`,
      `Số trên của nhịp ${meter.numerator}/8 cho biết một ô có ${count} móc đơn.`
    );
  }),
  ...([threeEight, sixEight, nineEight] as const).map(meter => {
    const groups = groupingText(meter);
    return makeQuestion(
      5,
      `l6-${meter.numerator}-8-grouping`,
      "grouping-in-threes",
      `Nhịp ${meter.numerator}/8, đọc từ đầu ô nhịp: ${Array.from({ length: meter.numerator }, () => "móc đơn").join(" → ")}. Các móc đơn trong ô nhịp này được nối thành mấy nhóm?`,
      [
        option("groups-3", "Một nhóm 3 móc đơn"),
        option("groups-3-3", "Hai nhóm 3 móc đơn"),
        option("groups-3-3-3", "Ba nhóm 3 móc đơn"),
        option("groups-2-2-2", "Ba nhóm 2 móc đơn"),
      ],
      `groups-${groups.replaceAll("+", "-")}`,
      meter.numerator === 3
        ? "Nhịp 3/8 có 3 phách, mỗi phách một móc đơn. Khi viết, 3 móc đơn được nối thành một nhóm."
        : `Nhịp ${meter.numerator}/8 có ${meter.numerator / 3} phách, mỗi phách bằng một nốt đen chấm dôi. Vì vậy các móc đơn được nối theo nhóm ${groups.replaceAll("+", " + ")}.`
    );
  }),
  makeQuestion(
    5,
    "l6-six-eight-medium",
    "compound-group-accent",
    "Nhịp 6/8, đọc từ đầu ô nhịp: móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn. Sáu nốt được nối thành hai nhóm móc đơn. Nhóm móc đơn thứ hai bắt đầu từ nốt số mấy?",
    [
      option("medium-eighth-3", "Nốt số 3"),
      option("medium-eighth-4", "Nốt số 4"),
      option("medium-eighth-6", "Nốt số 6"),
    ],
    `medium-eighth-${mediumEighthBeats(sixEight)[0]}`,
    "Ô 6/8 nối móc thành 3 + 3. Nhóm đầu gồm nốt 1, 2, 3 nên nhóm thứ hai bắt đầu từ nốt số 4."
  ),
  makeQuestion(
    5,
    "l6-nine-eight-medium",
    "compound-group-accent",
    "Nhịp 9/8, đọc từ đầu ô nhịp: móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn → móc đơn. Chín nốt được nối thành ba nhóm móc đơn. Nhóm móc đơn cuối cùng bắt đầu từ nốt số mấy?",
    [
      option("medium-eighths-6", "Nốt số 6"),
      option("medium-eighths-7", "Nốt số 7"),
      option("medium-eighths-8", "Nốt số 8"),
    ],
    `medium-eighths-${mediumEighthBeats(nineEight)[1]}`,
    "Ô 9/8 nối móc thành 3 + 3 + 3. Hai nhóm đầu hết 6 nốt nên nhóm cuối bắt đầu từ nốt số 7."
  ),
  meterIdentityQuestions(5, threeEight, "l6-3-8"),
  makeQuestion(
    5,
    "l6-3-8-incomplete-fill",
    "incomplete-bar-fill",
    "Nhịp 3/8, đọc từ đầu ô nhịp: đen. Ô nhịp này còn thiếu mấy nốt móc đơn?",
    [
      option("missing-1", "1 nốt móc đơn"),
      option("missing-2", "2 nốt móc đơn"),
      option("missing-3", "3 nốt móc đơn"),
      option("missing-4", "4 nốt móc đơn"),
    ],
    "missing-1",
    "Ô 3/8 chứa 3 móc đơn. Nốt đen bằng 2 móc đơn, nên còn thiếu 1."
  ),
];

const FOURTH_OPTION_BY_ID: Readonly<Record<string, QuizOption>> = Object.freeze(
  {
    "l1-four-four-quarter-beats": option("quarter-beats-5", "5 phách"),
    "l1-quarter-value": option("quarter-value-three", "3 phách"),
    "l1-half-value": option("half-as-three-quarters", "3 nốt đen"),
    "l1-whole-value": option("whole-as-one-quarter", "1 nốt đen"),
    "l1-quarter-rest-value": option("quarter-rest-three", "3 phách"),
    "l1-two-half-notes": option("two-halves-six", "6 phách"),
    "l1-one-whole-fills": option(
      "fills-with-dotted-quarter",
      "Nốt đen chấm dôi"
    ),
    "l1-two-beat-note": option("two-beats-dotted-half", "Nốt trắng chấm dôi"),
    "l1-whole-note-staff": option("staff-whole-5", "5 phách"),
    "l2-quarter-two-eighths": option(
      "quarter-to-three-eighths",
      "3 nốt móc đơn"
    ),
    "l2-eighth-rest": option("eighth-rest-quarter-quarter", "¼ phách"),
    "l2-binary-subdivision": option("binary-five", "5 phần bằng nhau"),
    "l2-eighth-is-half-quarter": option(
      "l2-eighth-quarter-third",
      "Một phần ba"
    ),
    "l2-two-eighths-one-beat": option(
      "two-eighth-dotted-quarter",
      "Nốt đen chấm dôi"
    ),
    "l2-eighth-rest-silence": option(
      "rest-shortens-next-beat",
      "Ngân nốt trước thêm nửa phách"
    ),
    "l2-pair-completes-quarter": option("pair-half-note", "Một nốt trắng"),
    "l2-eighth-split-staff": option("staff-eighths-three", "3 phách"),
    "l3-three-four-meter": option("meter-5-4", "5/4"),
    "l3-two-four-meter": option("meter-5-4", "5/4"),
    "l3-four-four-meter": option("meter-5-4", "5/4"),
    "l3-pulse-unit": option("l3-unit-whole", "Nốt tròn"),
    "l4-dotted-half": option("dotted-half-five", "5 nốt đen"),
    "l4-dot-extension": option("dot-add-quarter", "Một phần tư nốt gốc"),
    "l4-dotted-quarter-eighth": option("dotted-plus-eighth-four", "4 nốt đen"),
    "l4-dotted-quarter-eighths": option(
      "dotted-quarter-five-eighths",
      "5 móc đơn"
    ),
    "l4-tied-quarter-total": option("tie-total-three", "3 phách"),
    "l4-tie-notation": option(
      "tie-example-new-onset",
      "Có, nhưng đánh nhẹ hơn nốt đầu"
    ),
    "l4-dotted-notation": option("dotted-staff-two-half", "2½ phách"),
    "l5-sixteenth-rest": option("sixteenth-rest-half-quarter", "Nửa nốt đen"),
    "l6-six-eight-medium": option("medium-eighth-5", "Nốt số 5"),
    "l6-nine-eight-medium": option("medium-eighths-5", "Nốt số 5"),
  }
);

function addFourthOption(question: QuizQuestion): QuizQuestion {
  const options =
    question.options.length === 4
      ? [...question.options]
      : question.options.length === 3 && FOURTH_OPTION_BY_ID[question.id]
        ? [...question.options, FOURTH_OPTION_BY_ID[question.id]]
        : [];
  if (options.length !== 4)
    throw new Error(
      `Question ${question.id} needs exactly four authored options.`
    );
  const optionIds = options.map(candidate => candidate.id);
  const labels = options.map(candidate =>
    candidate.label.trim().toLocaleLowerCase()
  );
  if (
    new Set(optionIds).size !== 4 ||
    new Set(labels).size !== 4 ||
    !options.some(candidate => candidate.id === question.correctOptionId)
  )
    throw new Error(
      `Question ${question.id} has duplicate or invalid options.`
    );
  return Object.freeze({ ...question, options: Object.freeze(options) });
}

const RAW_QUESTION_BANK: Readonly<Record<string, readonly QuizQuestion[]>> = {
  "1": l1,
  "2": l2,
  "3": [...l3, ...l3DottedAndTies],
  "4": l4,
  "5": groupingInThrees,
  "6": complexCombinations,
};

function validateAndFreezeBank(): Readonly<
  Record<string, readonly QuizQuestion[]>
> {
  const questionIds = new Set<string>();
  const result: Record<string, readonly QuizQuestion[]> = {};
  for (const [track, source] of Object.entries(RAW_QUESTION_BANK)) {
    const bank = [...source, ...phraseQuestions(Number(track) as RhythmTrack, new Set(source.map(q => q.prompt)))].map(addFourthOption);
    for (const question of bank) {
      if (questionIds.has(question.id))
        throw new Error(`Duplicate Rhythm Quiz question ID: ${question.id}`);
      if (String(question.track) !== track)
        throw new Error(
          `Question ${question.id} is assigned to the wrong track.`
        );
      assertMeterIdentificationIsUnique(question);
      assertReadableQuizGrouping(question);
      questionIds.add(question.id);
    }
    result[track] = Object.freeze(bank);
  }
  return Object.freeze(result);
}

export const QUIZ_QUESTION_BANK = validateAndFreezeBank();

export const QUIZ_TRACKS: readonly Readonly<{
  id: QuizTrack;
  title: string;
  description: string;
}>[] = Object.freeze([
  {
    id: 1,
    title: "Level 1",
    description: "Khung 4/4 · nốt đen, trắng, tròn và lặng đen",
  },
  {
    id: 2,
    title: "Level 2",
    description: "Móc đơn, lặng móc đơn · chia đôi phách",
  },
  {
    id: 3,
    title: "Level 3",
    description: "Nốt chấm dôi, dấu nối và tổ hợp trường độ trong nhịp đơn",
  },
  { id: 4, title: "Level 4", description: "Móc kép và chia nhỏ phách" },
  {
    id: 5,
    title: "Level 5",
    description: "Nhịp 3/8, 6/8, 9/8 · nhóm ba móc đơn",
  },
  { id: 6, title: "Level 6", description: "Tổ hợp trường độ phức tạp" },
  {
    id: "mixed",
    title: "Hỗn hợp — All Levels",
    description: "Câu hỏi ngẫu nhiên từ Level 1–6",
  },
]);

export const RHYTHM_QUIZ_QUESTION_COUNTS = Object.freeze([
  5, 10, 20, 30, 50,
] as const);
export type RhythmQuizQuestionCount =
  (typeof RHYTHM_QUIZ_QUESTION_COUNTS)[number];
export const DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT: RhythmQuizQuestionCount = 10;
export const SOURCE_TRACKS: readonly RhythmTrack[] = Object.freeze([
  1,
  2,
  3,
  4,
  5,
  6,
]);
export type QuizBank = Readonly<Record<string, readonly QuizQuestion[]>>;

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (const character of seed)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}
function seededRandom(seed: string): () => number {
  let state = hashSeed(seed) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [output[index], output[swapIndex]] = [output[swapIndex], output[index]];
  }
  return output;
}

function freshCryptographicSeed(): string {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues)
    throw new Error("A cryptographic source is required for a fresh Quiz run.");
  const words = cryptoApi.getRandomValues(new Uint32Array(4));
  return `fresh-${Array.from(words, word => word.toString(16).padStart(8, "0")).join("")}`;
}

export function getAvailableQuizQuestionCount(
  track: QuizTrack,
  banks: QuizBank = QUIZ_QUESTION_BANK
): number {
  if (track === "mixed")
    return SOURCE_TRACKS.reduce(
      (total, sourceTrack) => total + (banks[String(sourceTrack)]?.length ?? 0),
      0
    );
  return banks[String(track)]?.length ?? 0;
}

function questionPool(
  track: QuizTrack,
  banks: QuizBank
): readonly QuizQuestion[] {
  if (track !== "mixed") {
    if (!SOURCE_TRACKS.includes(track)) throw new RangeError("Unknown Rhythm Quiz track.");
    const bank = banks[String(track)];
    if (!bank) throw new RangeError("Unknown Rhythm Quiz track.");
    return bank;
  }
  return Object.freeze(
    SOURCE_TRACKS.flatMap(sourceTrack => banks[String(sourceTrack)] ?? [])
  );
}

/** The form of a question: its generated type, or one shared form for hand-written ones. */
export function quizForm(question: QuizQuestion): string {
  return /^rq-\d-(\d+)-/.exec(question.id)?.[1] ?? "written";
}

/** Take the next question whose form has come up least in this run. */
function takeVaried(deck: QuizQuestion[], used: Map<string, number>): QuizQuestion | undefined {
  let best = 0;
  const count = (index: number) => used.get(quizForm(deck[index])) ?? 0;
  for (let index = 1; index < deck.length && count(best) > 0; index += 1)
    if (count(index) < count(best)) best = index;
  const [question] = deck.splice(best, 1);
  if (question) used.set(quizForm(question), (used.get(quizForm(question)) ?? 0) + 1);
  return question;
}

function selectMixedQuestions(
  seed: string,
  questionCount: number,
  banks: QuizBank
): QuizQuestion[] {
  const decks = new Map<RhythmTrack, QuizQuestion[]>();
  for (const sourceTrack of SOURCE_TRACKS) {
    const bank = banks[String(sourceTrack)] ?? [];
    decks.set(
      sourceTrack,
      shuffle(bank, seededRandom(`${seed}:mixed-level:${String(sourceTrack)}`))
    );
  }
  const selected: QuizQuestion[] = [];
  const used = new Map<string, number>();
  let round = 0;
  while (selected.length < questionCount) {
    const levelOrder = shuffle(
      SOURCE_TRACKS,
      seededRandom(`${seed}:mixed-round:${round}`)
    );
    let addedThisRound = false;
    for (const sourceTrack of levelOrder) {
      const question = takeVaried(decks.get(sourceTrack) ?? [], used);
      if (question) {
        selected.push(question);
        addedThisRound = true;
        if (selected.length === questionCount) break;
      }
    }
    if (!addedThisRound)
      throw new RangeError(
        "The eligible Rhythm Quiz question bank is too small."
      );
    round += 1;
  }
  return selected;
}

const LEVEL_FOUR_COVERAGE: Readonly<Partial<Record<string, LevelFourSkill>>> = {
  "l5-sixteenth-rest": "sixteenth-rest",
  "l5-rest-duration": "sixteenth-rest",
  "l4-snap-second-entry": "snap",
  "l4-snap-first-length": "snap",
  "l4-snap-remove-dot": "snap",
  "l4-snap-length-ratio": "snap",
  "l4-sandwich-attack-grid": "sandwich",
  "l4-sandwich-edge-total": "sandwich",
  "l4-sandwich-middle-split": "sandwich",
  "l4-sandwich-gap-pair": "sandwich",
};

export function levelFourCoverage(question: QuizQuestion): LevelFourSkill | undefined {
  if (question.track !== 4) return undefined;
  // Finding a place or a missing value in the bar requires reading its sixteenths.
  if (/^rq-4-[34]-4-\w*s/.test(question.id)) return "sixteenth";
  return LEVEL_FOUR_COVERAGE[question.id];
}

const scoredQuizGroups = {
  1: ["quarter-note", "half-note", "whole-note", "quarter-rest"],
  2: ["quarter-eighth-equivalence", "eighth-rest", "binary-subdivision"],
  3: ["dot-arithmetic", "tie-continuation"],
  4: ["sixteenth", "sixteenth-rest", "snap", "sandwich"],
  5: ["l6-3-8-grouping", "l6-6-8-grouping", "l6-9-8-grouping"],
  6: ["triplet-duration", "onset", "rest-or-tie"],
} as const;

export function scoredQuizCoverage(question: QuizQuestion): string | undefined {
  if (question.track === 4) return levelFourCoverage(question);
  if (question.track === 5)
    {
      // The bar-completion operation requires knowing the capacity of the named meter.
      const match = /^rq-5-4-(3|6|9)-/.exec(question.id);
      if (match) return `l6-${match[1]}-8-grouping`;
      if (!question.id.startsWith("rq-") && ["grouping-in-threes","compound-group-accent","eighth-metronome-count","incomplete-bar-fill"].includes(question.concept)) {
        const meter = /\b(3|6|9)\/8\b/i.exec(question.prompt);
        if (meter) return `l6-${meter[1]}-8-grouping`;
      }
      return undefined;
    }
  if (question.track === 6) {
    // Generated IDs preserve both the operation and the written rhythmic cells.
    const authored = /^rq-6-(\d)-4-([a-zA-Z]+)(?:-(\d+))?$/.exec(question.id);
    if (!authored) return undefined;
    const [, task, cells] = authored;
    if (/[345]/.test(task) && /[ab]/.test(cells)) return "triplet-duration";
    if (task === "1") return "onset";
    if (task === "2") return "rest-or-tie";
    return undefined;
  }
  return question.concept;
}

export function createScoredQuizRun(track: RhythmTrack, seed?: string): readonly QuizQuestion[] {
  return makeQuizRun(track, seed, 10, QUIZ_QUESTION_BANK, true);
}

/** Return an exact-length curriculum-eligible deck; explicit seeds remain reproducible. */
export function createQuizRun(
  track: QuizTrack,
  seed?: string,
  questionCount: number = DEFAULT_RHYTHM_QUIZ_QUESTION_COUNT,
  banks: QuizBank = QUIZ_QUESTION_BANK
): readonly QuizQuestion[] {
  return makeQuizRun(track, seed, questionCount, banks, false);
}

function varied(
  questions: readonly QuizQuestion[],
  count: number,
  already: readonly QuizQuestion[] = []
): QuizQuestion[] {
  const deck = [...questions];
  const used = new Map<string, number>();
  for (const question of already)
    used.set(quizForm(question), (used.get(quizForm(question)) ?? 0) + 1);
  return Array.from({ length: count }, () => takeVaried(deck, used)!);
}

function makeQuizRun(
  track: QuizTrack,
  seed: string | undefined,
  questionCount: number,
  banks: QuizBank,
  scored: boolean
): readonly QuizQuestion[] {
  if (seed !== undefined && !seed.trim())
    throw new RangeError("An explicit quiz seed must not be empty.");
  if (!Number.isSafeInteger(questionCount) || questionCount < 1)
    throw new RangeError("Quiz question count must be a positive integer.");
  const bank = questionPool(track, banks);
  if (questionCount > bank.length)
    throw new RangeError(
      `Only ${bank.length} unique questions are available for ${String(track)}.`
    );
  const bankIds = bank.map(question => question.id);
  if (
    new Set(bankIds).size !== bank.length ||
    (track !== "mixed" &&
      bank.some(question => String(question.track) !== String(track)))
  )
    throw new Error(
      `Rhythm Quiz track ${String(track)} has invalid bank identities.`
    );
  const runSeed =
    seed ?? `rhythm-quiz-${String(track)}:${freshCryptographicSeed()}`;
  const random = seededRandom(`${runSeed}:deck`);
  const shuffled = shuffle(bank, random);
  let selected =
    track === "mixed"
      ? selectMixedQuestions(runSeed, questionCount, banks)
      : varied(shuffled, questionCount);
  if (scored && track !== "mixed") {
    const required = scoredQuizGroups[track]
      .map(skill => shuffled.find(question => scoredQuizCoverage(question) === skill));
    if (questionCount < required.length || !required.every(question => question !== undefined))
      throw new Error(`Rhythm Quiz Level ${track} Scored coverage is incomplete.`);
    const mandatory = required;
    const remaining = shuffled.filter(question => !mandatory.includes(question));
    selected = shuffle([...mandatory, ...varied(remaining, questionCount - mandatory.length, mandatory)], random);
  }
  if (new Set(selected.map(question => question.id)).size !== selected.length)
    throw new Error("A Rhythm Quiz run cannot contain duplicate question IDs.");
  return Object.freeze(
    selected.map(question =>
      Object.freeze({
        ...question,
        options: Object.freeze(
          // Bars numbered on the staff keep their order; the right one is already random.
          question.options.every(option => /^Ô \d$/.test(option.label))
            ? question.options
            : shuffle(
                question.options,
                seededRandom(`${runSeed}:${question.id}:options`)
              )
        ),
      })
    )
  );
}

/** Import boundary for Owner-authored source banks. Does not author or pad questions. */
export function validateQuizBank(input: unknown): QuizBank {
  const record = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);
  const text = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;
  if (
    !record(input) ||
    Object.keys(input).some(
      key => !SOURCE_TRACKS.some(track => String(track) === key)
    )
  )
    throw new TypeError(
      "Quiz bank must contain only Level 1–6 source keys; Mixed is derived."
    );
  const ids = new Set<string>();
  const fingerprints = new Set<string>();
  const output: Record<string, readonly QuizQuestion[]> = {};
  for (const track of SOURCE_TRACKS) {
    const source = input[String(track)];
    if (!Array.isArray(source))
      throw new TypeError(`Quiz source ${String(track)} must be an array.`);
    output[String(track)] = Object.freeze(
      source.map((raw: unknown) => {
        if (
          !record(raw) ||
          raw.track !== track ||
          !text(raw.id) ||
          !text(raw.concept) ||
          !text(raw.prompt) ||
          !text(raw.explanation) ||
          !text(raw.correctOptionId) ||
          !Array.isArray(raw.options) ||
          raw.options.length !== 4
        )
          throw new TypeError(
            `Invalid Quiz record in source ${String(track)}.`
          );
        const options = raw.options.map((candidate: unknown) => {
          if (
            !record(candidate) ||
            !text(candidate.id) ||
            !text(candidate.label)
          )
            throw new TypeError(`Invalid option in ${raw.id}.`);
          return Object.freeze({ id: candidate.id, label: candidate.label });
        });
        if (
          new Set(options.map(option => option.id)).size !== 4 ||
          new Set(
            options.map(option => option.label.trim().toLocaleLowerCase())
          ).size !== 4 ||
          options.filter(option => option.id === raw.correctOptionId).length !==
            1
        )
          throw new TypeError(
            `Duplicate options or unknown correct identity in ${raw.id}.`
          );
        if (ids.has(raw.id))
          throw new TypeError(`Duplicate Quiz question ID: ${raw.id}`);
        ids.add(raw.id);
        let notation: QuizNotation | undefined;
        if (raw.notation !== undefined) {
          const value = raw.notation;
          if (!record(value) || !text(value.caption))
            throw new TypeError(`Invalid notation in ${raw.id}.`);
          if (value.kind === "canonical") {
            if (
              value.showTimeSignature !== undefined &&
              typeof value.showTimeSignature !== "boolean"
            )
              throw new TypeError(`Invalid signature policy in ${raw.id}.`);
            const pattern = requireValidRhythmPattern(value.pattern);
            const vocabulary = policyForLevel(track);
            if (
              !vocabulary.allowedMeters.some(
                meter =>
                  meter.numerator === pattern.meter.numerator &&
                  meter.denominator === pattern.meter.denominator
              ) ||
              pattern.measures.some(measure =>
                measure.segments.some(
                  segment =>
                    (segment.tupletGroup !== undefined &&
                      !vocabulary.allowTuplets) ||
                    !(
                      segment.kind === "rest"
                        ? vocabulary.restDurations
                        : vocabulary.durations
                    ).some(
                      duration =>
                        duration.denominator === segment.duration.denominator &&
                        duration.dots === segment.duration.dots
                    )
                )
              )
            )
              throw new TypeError(
                `Canonical notation exceeds Level ${String(track)} vocabulary in ${raw.id}.`
              );
            notation = Object.freeze({
              kind: "canonical",
              pattern,
              caption: value.caption,
              ...(value.showTimeSignature === undefined
                ? {}
                : { showTimeSignature: value.showTimeSignature }),
            });
          } else if (value.kind === "illustrative-3-8-partial" && track === 5)
            notation = Object.freeze({
              kind: "illustrative-3-8-partial",
              caption: value.caption,
            });
          else throw new TypeError(`Unsupported notation in ${raw.id}.`);
        }
        const question: QuizQuestion = Object.freeze({
          id: raw.id,
          track,
          concept: raw.concept,
          prompt: raw.prompt,
          options: Object.freeze(options),
          correctOptionId: raw.correctOptionId,
          explanation: raw.explanation,
          ...(notation ? { notation } : {}),
        });
        assertMeterIdentificationIsUnique(question);
        assertReadableQuizGrouping(question);
        // IDs are not content: reject exact duplicate prompts/options/stimuli even under new IDs.
        const stimulus =
          notation?.kind === "canonical"
            ? notationSignature(notation.pattern)
            : (notation?.kind ?? "");
        const fingerprint = JSON.stringify([
          question.prompt.trim().toLocaleLowerCase(),
          options.map(option => option.label.trim().toLocaleLowerCase()).sort(),
          options
            .find(option => option.id === question.correctOptionId)
            ?.label.trim()
            .toLocaleLowerCase(),
          stimulus,
        ]);
        if (fingerprints.has(fingerprint))
          throw new TypeError(`Duplicate Quiz content: ${question.id}`);
        fingerprints.add(fingerprint);
        return question;
      })
    );
  }
  return Object.freeze(output);
}
