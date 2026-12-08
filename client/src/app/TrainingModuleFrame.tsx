import React, { type ReactNode, type Ref } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { TrainingFooter, TrainingHeader } from "./TrainingShell";
import "./training-module.css";

export type TrainingStage = "setup" | "practice" | "result";

export function TrainingModuleFrame({ moduleId, title, description, stage, actions, className, mainClassName, mainRef, children }: {
  moduleId: NonNullable<Parameters<typeof TrainingHeader>[0]["currentModuleId"]>;
  title: string;
  description: string;
  stage: TrainingStage | null;
  actions?: ReactNode;
  className?: string;
  mainClassName?: string;
  mainRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const [guideOpen, setGuideOpen] = React.useState(false);
  const guide = moduleId === "note-reading" ? [
    "Chọn khóa Sol hoặc Fa, phạm vi nốt và chế độ luyện, rồi bấm Bắt đầu luyện.",
    "Nhìn vị trí nốt trên khuông. Với trắc nghiệm, chọn tên nốt hoặc nhấn phím 1–7. Với piano ảo, chọn đúng phím và quãng tám.",
    "Sau mỗi câu, xem đáp án rồi tiếp tục. Có thể bật tự động chuyển câu trong thiết lập."
  ] : moduleId === "chord-recognition" ? [
    "Chọn Visual Recognition để đọc hợp âm trên khuông hoặc piano. Chọn Ear Training để nghe hợp âm rồi trả lời.",
    "Chọn level, số câu và cách luyện, sau đó bấm Bắt đầu luyện.",
    "Mở Tra cứu hợp âm để xem cấu tạo và nghe thử. Bấm lại Visual hoặc Ear để tiếp tục phiên đang luyện."
  ] : moduleId === "pitch-interval" ? [
    "Visual Training: đọc từ trái sang phải trên khuông hoặc so sánh phím A và B. Bắt đầu từ quãng 2 và quãng 3.",
    "Ear Training: Giai điệu phát lần lượt hai nốt. Hòa thanh phát hai nốt cùng lúc. Level 1 và bài tìm nốt từ âm tham chiếu dùng giai điệu để bạn nghe được thứ tự hai nốt.",
    "Cảm âm tương đối dùng khoảng cách giữa hai nốt. Với bài tìm nốt, ứng dụng cho biết tên âm tham chiếu trước khi bạn nghe.",
    "Trong Absolute Pitch, chọn Perfect Pitch để đoán một nốt piano, hoặc Relative Pitch để nghe La4 làm mẫu rồi đoán nốt tiếp theo. Chọn đáp án để xem phản hồi, bấm Câu tiếp theo hoặc kết thúc phiên để xem kết quả."
  ] : null;
  return (
    <div className={["training-app", "training-module", className].filter(Boolean).join(" ")}>
      <TrainingHeader currentModuleId={moduleId} />
      <main data-training-stage={stage ?? undefined} ref={mainRef} className={["module-main", "training-module-main", mainClassName].filter(Boolean).join(" ")}>
        <div className="module-breadcrumb">
          <Link href="/" aria-label="Trang chủ từ đường dẫn">Trang chủ</Link><ChevronRight size={14} aria-hidden="true" /><span>{title}</span>
        </div>
        <div className="training-module-heading">
          <div><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>
          <div className="training-heading-actions">{actions}
            {guide && <button type="button" className="training-secondary" aria-controls="module-guide" aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}>Hướng dẫn</button>}
          </div>
        </div>
        {guide && guideOpen && <section id="module-guide" className="module-guide" aria-label="Hướng dẫn cách chơi">
          <h2>Hướng dẫn cách chơi</h2><ol>{guide.map(line => <li key={line}>{line}</li>)}</ol>
        </section>}
        {children}
        <TrainingFooter />
      </main>
    </div>
  );
}
