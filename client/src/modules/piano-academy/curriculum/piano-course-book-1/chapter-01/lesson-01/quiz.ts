import type { QuizDefinition } from "../../../../lesson-definition";

const questions = [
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

export const lessonOneQuiz = {
  id: "final-quiz",
  version: 1,
  passingScore: 7,
  questions,
} satisfies QuizDefinition;
