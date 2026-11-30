import { useEffect, useMemo, useState } from "react";
import { useAcademyStorageScope } from "./academy-storage";
import { lessonTwo } from "./curriculum/piano-course-book-1/chapter-01/lesson-02/content";
import { lessonStorageKey } from "./lesson-definition";
import {
  practiceExercises,
  practicePitches,
  readingMeasure,
  type PianoScore,
  type ReadingMeasure,
  type TwoClefScore,
  type NoteBeats,
  type ReadingBar,
  type ReadingHand,
  type ReadingPitch,
  type ReadingScore,
  type RequiredPracticeId,
} from "./piano-reading-scores";
import { createProgressJournal, progressChanged } from "./progress-storage";

const randomTitle = "Bài tập ngẫu nhiên";

type Supplement = {
  generatorVersion: 1;
  meter: "2/4";
  bars: ReadingScore["bars"];
};

function isNote(
  value: unknown,
  beats: NoteBeats,
  pitches: readonly ReadingPitch[]
) {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "string" &&
    pitches.includes(value[0] as ReadingPitch) &&
    value[1] === beats
  );
}

function isBar(
  value: unknown,
  pitches: readonly ReadingPitch[]
): value is ReadingBar {
  return (
    Array.isArray(value) &&
    ((value.length === 1 && isNote(value[0], 2, pitches)) ||
      (value.length === 2 &&
        isNote(value[0], 1, pitches) &&
        isNote(value[1], 1, pitches)))
  );
}

function areBars(
  value: unknown,
  pitches: readonly ReadingPitch[]
): value is ReadingScore["bars"] {
  return (
    Array.isArray(value) &&
    value.length === 8 &&
    Array.from(value).every(bar => isBar(bar, pitches))
  );
}

export function isSupplement(
  value: unknown,
  hand: ReadingHand = "right"
): value is Supplement {
  if (typeof value !== "object" || value === null) return false;
  const { generatorVersion, meter, bars } = value as Partial<Supplement>;
  return (
    generatorVersion === 1 &&
    meter === "2/4" &&
    areBars(bars, practicePitches[hand])
  );
}

type AlternatingSupplement = Pick<Supplement, "generatorVersion" | "meter"> &
  Pick<TwoClefScore, "measures">;
type PracticeMode = ReadingHand | "alternating";

function handForMeasure(index: number): ReadingHand {
  return index % 2 === 0 ? "right" : "left";
}

function areAlternatingMeasures(
  value: unknown
): value is TwoClefScore["measures"] {
  return (
    Array.isArray(value) &&
    value.length === 8 &&
    Array.from(value).every((item: unknown, index) => {
      if (typeof item !== "object" || item === null) return false;
      const hand = handForMeasure(index);
      const measure = item as Partial<ReadingMeasure>;
      return (
        measure.hand === hand &&
        measure.staff === (hand === "right" ? "treble" : "bass") &&
        isBar(measure.notes, practicePitches[hand])
      );
    })
  );
}

export function isAlternatingSupplement(
  value: unknown
): value is AlternatingSupplement {
  if (typeof value !== "object" || value === null) return false;
  const { generatorVersion, meter, measures } =
    value as Partial<AlternatingSupplement>;
  return (
    generatorVersion === 1 &&
    meter === "2/4" &&
    areAlternatingMeasures(measures)
  );
}

function generateBar(
  pitches: readonly ReadingPitch[],
  rng: () => number
): ReadingBar {
  const pitch = () => pitches[Math.floor(rng() * pitches.length)];
  return rng() < 0.5
    ? [[pitch(), 2]]
    : [
        [pitch(), 1],
        [pitch(), 1],
      ];
}

function changeFirstPitch(
  bar: ReadingBar,
  pitches: readonly ReadingPitch[]
): ReadingBar {
  const next = pitches[(pitches.indexOf(bar[0][0]) + 1) % pitches.length];
  return bar.length === 1 ? [[next, 2]] : [[next, 1], bar[1]];
}

export function generateSupplement(
  previous?: ReadingScore["bars"],
  rng = Math.random,
  hand: ReadingHand = "right"
): Supplement {
  const pitches = practicePitches[hand];
  const bars = Array.from({ length: 8 }, () => generateBar(pitches, rng));
  if (previous && JSON.stringify(bars) === JSON.stringify(previous)) {
    bars[0] = changeFirstPitch(bars[0], pitches);
  }
  if (!areBars(bars, pitches))
    throw new Error("Invalid generated piano exercise");
  return { generatorVersion: 1, meter: "2/4", bars };
}

export function generateAlternatingSupplement(
  previous?: TwoClefScore["measures"],
  rng = Math.random
): AlternatingSupplement {
  const measures = Array.from({ length: 8 }, (_, index) => {
    const hand = handForMeasure(index);
    return readingMeasure(hand, generateBar(practicePitches[hand], rng));
  });
  if (previous && JSON.stringify(measures) === JSON.stringify(previous)) {
    measures[0] = readingMeasure(
      "right",
      changeFirstPitch(measures[0].notes, practicePitches.right)
    );
  }
  if (!areAlternatingMeasures(measures))
    throw new Error("Invalid generated two-clef exercise");
  return { generatorVersion: 1, meter: "2/4", measures };
}

const practicePage = {
  right: "page-04",
  left: "page-07",
  alternating: "page-08",
};

export function createReadingPracticeStore(
  scope: string,
  persistent = true,
  mode: PracticeMode = "right"
) {
  const prefix = `${lessonStorageKey(lessonTwo)}:practice:v1:${scope}:${practicePage[mode]}:`;
  function decode(value: unknown): PianoScore | null {
    if (mode === "alternating")
      return isAlternatingSupplement(value)
        ? { title: randomTitle, measures: value.measures }
        : null;
    return isSupplement(value, mode)
      ? { title: randomTitle, bars: value.bars }
      : null;
  }

  function generate(previous?: PianoScore) {
    return mode === "alternating"
      ? generateAlternatingSupplement(
          previous && "measures" in previous ? previous.measures : undefined
        )
      : generateSupplement(
          previous && "bars" in previous ? previous.bars : undefined,
          undefined,
          mode
        );
  }

  const journal = createProgressJournal(
    prefix,
    ({ target, priority, value }) => {
      if (priority !== 1) return false;
      if (target === "random") return decode(value) !== null;
      if (target === "random-practiced")
        return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
      return (
        value === true &&
        practiceExercises.some(exercise => exercise.id === target)
      );
    },
    undefined,
    persistent
  );

  function read() {
    const { registers, saved } = journal.read();
    const confirmed = practiceExercises
      .filter(exercise => registers.has(exercise.id))
      .map(exercise => exercise.id);
    const record = registers.get("random");
    const score = decode(record?.value);
    const random =
      record && score
        ? {
            id: record.operation.id,
            score,
            practiced:
              registers.get("random-practiced")?.value === record.operation.id,
          }
        : null;
    return { confirmed, random, saved };
  }

  function write(target: string, value: unknown) {
    journal.append([{ target, value, priority: 1 }]);
  }

  return {
    prefix,
    read,
    confirm(id: RequiredPracticeId) {
      if (!read().confirmed.includes(id)) write(id, true);
    },
    openSupplement() {
      if (!read().random) write("random", generate());
    },
    replaceSupplement(expectedId: string) {
      const current = read().random;
      if (current?.id === expectedId) write("random", generate(current.score));
    },
    confirmSupplement(id: string) {
      const current = read().random;
      if (current?.id === id && !current.practiced)
        write("random-practiced", id);
    },
  };
}

export function useReadingPractice(mode: PracticeMode, enabled: boolean) {
  const { scope, persistent } = useAcademyStorageScope();
  const store = useMemo(
    () =>
      enabled ? createReadingPracticeStore(scope, persistent, mode) : null,
    [enabled, scope, persistent, mode]
  );
  const [revision, setRevision] = useState(0);
  const snapshot = useMemo(() => store?.read(), [store, revision]);

  useEffect(() => {
    if (!store) return;
    const { prefix } = store;
    const refresh = () => setRevision(previous => previous + 1);
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key.startsWith(prefix)) refresh();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(progressChanged, refresh);
    window.addEventListener("pageshow", refresh);
    refresh();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(progressChanged, refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [store]);

  return { store, snapshot, persistent };
}
