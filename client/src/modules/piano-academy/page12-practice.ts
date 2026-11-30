import { useEffect, useMemo, useState } from "react";
import { useAcademyStorageScope } from "./academy-storage";
import { lessonTwo } from "./curriculum/piano-course-book-1/chapter-01/lesson-02/content";
import { lessonStorageKey } from "./lesson-definition";
import {
  practiceExercises,
  readingPitches,
  type NoteBeats,
  type ReadingBar,
  type ReadingPitch,
  type ReadingScore,
  type RequiredPracticeId,
} from "./piano-reading-scores";
import { createProgressJournal, progressChanged } from "./progress-storage";

const pitches = Object.keys(readingPitches) as ReadingPitch[];
const randomTitle = "Bài tập ngẫu nhiên";

type Supplement = {
  generatorVersion: 1;
  meter: "2/4";
  bars: ReadingScore["bars"];
};

function isNote(value: unknown, beats: NoteBeats) {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "string" &&
    Object.hasOwn(readingPitches, value[0]) &&
    value[1] === beats
  );
}

function isBar(value: unknown): value is ReadingBar {
  return (
    Array.isArray(value) &&
    ((value.length === 1 && isNote(value[0], 2)) ||
      (value.length === 2 && isNote(value[0], 1) && isNote(value[1], 1)))
  );
}

function areBars(value: unknown): value is ReadingScore["bars"] {
  return (
    Array.isArray(value) && value.length === 8 && Array.from(value).every(isBar)
  );
}

export function isSupplement(value: unknown): value is Supplement {
  if (typeof value !== "object" || value === null) return false;
  const { generatorVersion, meter, bars } = value as Partial<Supplement>;
  return generatorVersion === 1 && meter === "2/4" && areBars(bars);
}

export function generateSupplement(
  previous?: ReadingScore["bars"],
  rng = Math.random
): Supplement {
  const pitch = () => pitches[Math.floor(rng() * pitches.length)];
  const bars = Array.from(
    { length: 8 },
    (): ReadingBar =>
      rng() < 0.5
        ? [[pitch(), 2]]
        : [
            [pitch(), 1],
            [pitch(), 1],
          ]
  );
  if (previous && JSON.stringify(bars) === JSON.stringify(previous)) {
    const first = bars[0];
    const next = pitches[(pitches.indexOf(first[0][0]) + 1) % pitches.length];
    bars[0] = first.length === 1 ? [[next, 2]] : [[next, 1], first[1]];
  }
  if (!areBars(bars)) throw new Error("Invalid generated piano exercise");
  return { generatorVersion: 1, meter: "2/4", bars };
}

export function createPage12PracticeStore(scope: string, persistent = true) {
  const prefix = `${lessonStorageKey(lessonTwo)}:practice:v1:${scope}:page-04:`;
  const journal = createProgressJournal(
    prefix,
    ({ target, priority, value }) => {
      if (priority !== 1) return false;
      if (target === "random") return isSupplement(value);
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
    const random =
      record && isSupplement(record.value)
        ? {
            id: record.operation.id,
            score: { title: randomTitle, bars: record.value.bars },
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
      if (!read().random) write("random", generateSupplement());
    },
    replaceSupplement(expectedId: string) {
      const current = read().random;
      if (current?.id === expectedId)
        write("random", generateSupplement(current.score.bars));
    },
    confirmSupplement(id: string) {
      const current = read().random;
      if (current?.id === id && !current.practiced)
        write("random-practiced", id);
    },
  };
}

export function usePage12Practice(enabled: boolean) {
  const { scope, persistent } = useAcademyStorageScope();
  const store = useMemo(
    () => (enabled ? createPage12PracticeStore(scope, persistent) : null),
    [enabled, scope, persistent]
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
