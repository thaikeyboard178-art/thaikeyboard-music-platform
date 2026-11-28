import { book } from "./curriculum/piano-course-book-1/chapter-01/lesson-01/content";
import { lesson } from "./lesson-progress";

// Increment when the questions, choices or answer key change.
const quizVersion = 1;
const key = `thaikeyboard:piano-academy:${book.id}:${lesson.id}:final-quiz:v${quizVersion}`;
export const passingScore = 7;

export const questions = [
  {
    prompt: "Có những nhóm phím đen nào trên đàn Piano?",
    choices: ["Nhóm 1 và 2 phím", "Nhóm 2 và 3 phím", "Nhóm 3 và 4 phím"],
    correct: 1,
    explanation: "Các phím đen tạo thành từng nhóm hai hoặc ba phím.",
  },
  {
    prompt:
      "Bắt đầu từ một nhóm hai phím đen, các nhóm tiếp tục theo thứ tự nào?",
    choices: ["2 – 2 – 3 – 3", "2 – 3 – 3 – 2", "2 – 3 – 2 – 3"],
    correct: 2,
    explanation: "Nhóm hai và nhóm ba phím đen xen kẽ nhau.",
  },
  {
    prompt: "Nốt Sol có ký hiệu quốc tế nào?",
    choices: ["G", "F", "A", "E"],
    correct: 0,
    explanation: "Sol được ký hiệu là G.",
  },
  {
    prompt: "Khi đi lên qua Si, nốt tự nhiên kế tiếp là nốt nào?",
    choices: ["Rê", "La", "Đô", "Mi"],
    correct: 2,
    explanation: "Sau Si, chuỗi bảy nốt bắt đầu lại từ Đô ở quãng tám cao hơn.",
  },
  {
    prompt: "Phím trắng ngay bên trái một nhóm hai phím đen là nốt nào?",
    choices: ["Mi", "Đô", "Rê", "Fa"],
    correct: 1,
    explanation: "Nhóm hai phím đen nằm giữa các phím trắng Đô, Rê và Mi.",
  },
  {
    prompt: "Dãy nốt Đô nào đi từ âm trầm đến âm cao?",
    choices: ["C8 – C4 – C1", "C4 – C1 – C8", "C1 – C4 – C8"],
    correct: 2,
    explanation: "Các nốt Đô từ C1 đến C8 cao dần từ trái sang phải.",
  },
  {
    prompt:
      "Khi đặt hai tay ở vị trí năm nốt đã học, ngón nào đặt lên C3 và C4?",
    choices: [
      "C3 tay trái ngón 5, C4 tay phải ngón 1",
      "C3 tay trái ngón 1, C4 tay phải ngón 5",
      "C3 tay trái ngón 3, C4 tay phải ngón 3",
    ],
    correct: 0,
    explanation:
      "Ở C3–G3 tay trái bắt đầu bằng ngón út (5). Ở C4–G4 tay phải bắt đầu bằng ngón cái (1).",
  },
  {
    prompt: "Chỉ số BPM trên máy đếm nhịp cho biết điều gì?",
    choices: [
      "Số nốt trong một ô nhịp",
      "Số phách trong một phút",
      "Số lần lặp bài tập",
    ],
    correct: 1,
    explanation:
      "BPM là số phách trong một phút. Tăng BPM thì phách chạy nhanh hơn.",
  },
];

type QuizResult = {
  lessonId: string;
  quizVersion: number;
  latestScore: number;
  bestScore: number;
  passed: boolean;
  lastAttemptAt: string;
  latestAnswers: number[];
};

function score(answers: number[]) {
  return questions.filter(
    (question, index) => answers[index] === question.correct
  ).length;
}

export function readReviewResult(): QuizResult | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      value?.lessonId !== lesson.id ||
      value.quizVersion !== quizVersion ||
      !Array.isArray(value.latestAnswers) ||
      value.latestAnswers.length !== questions.length ||
      !value.latestAnswers.every(
        (answer: number, index: number) =>
          Number.isInteger(answer) &&
          answer >= 0 &&
          answer < questions[index].choices.length
      ) ||
      value.latestScore !== score(value.latestAnswers) ||
      !Number.isInteger(value.bestScore) ||
      value.bestScore < value.latestScore ||
      value.bestScore > questions.length ||
      value.passed !== value.bestScore >= passingScore ||
      !Number.isFinite(Date.parse(value.lastAttemptAt))
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

export function recordReviewResult(
  answers: number[],
  previous: QuizResult | null
): QuizResult {
  const latestScore = score(answers);
  const bestScore = Math.max(
    latestScore,
    previous?.bestScore ?? 0,
    readReviewResult()?.bestScore ?? 0
  );
  const result = {
    lessonId: lesson.id,
    quizVersion,
    latestScore,
    bestScore,
    passed: bestScore >= passingScore,
    lastAttemptAt: new Date().toISOString(),
    latestAnswers: answers,
  };
  try {
    localStorage.setItem(key, JSON.stringify(result));
  } catch {
    // The result remains available in the current session.
  }
  return result;
}
