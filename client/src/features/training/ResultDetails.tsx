import React from "react";
import "./result-details.css";

export function DetailTable({
  children,
  footer,
  testId,
  label,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
  label: string;
}) {
  return (
    <details className="result-detail" data-testid={testId}>
      <summary>Bảng điểm chi tiết</summary>
      <div
        className="result-detail-scroll"
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        {children}
      </div>
      {footer}
    </details>
  );
}

const labels = {
  correct: "Đúng",
  incorrect: "Sai",
  skipped: "Bỏ qua",
  unanswered: "Chưa trả lời",
  unknown: "Chưa có dữ liệu",
};
export type DetailStatus = keyof typeof labels;
export type DetailRow = {
  number?: number;
  prompt?: string;
  choice?: string | null;
  answer?: string | null;
  status: DetailStatus;
  explanation?: string;
};

export function answerStatus(
  choice?: string | null,
  answer?: string | null,
  skipped?: boolean
): DetailStatus {
  if (skipped) return "skipped";
  if (!choice) return "unanswered";
  return answer ? (choice === answer ? "correct" : "incorrect") : "unknown";
}

export function QuestionDetails({ rows }: { rows: DetailRow[] }) {
  if (!rows.length) return null;
  return (
    <DetailTable label="Kết quả từng câu">
      <table className="question-detail-table" aria-label="Kết quả từng câu">
        <thead>
          <tr>
            {["Câu", "Kết quả", "Bạn chọn", "Đáp án đúng"].map(label => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.number ?? i}>
              <th scope="row">
                <span>Câu {row.number ?? i + 1}</span>
                {row.prompt &&
                  (row.prompt.length > 60 ? (
                    <details className="detail-explanation">
                      <summary>Xem câu hỏi</summary>
                      <p>{row.prompt}</p>
                    </details>
                  ) : (
                    <span className="detail-stimulus">{row.prompt}</span>
                  ))}
                {row.explanation && (
                  <details className="detail-explanation">
                    <summary>Giải thích</summary>
                    <p>{row.explanation}</p>
                  </details>
                )}
              </th>
              <td>
                <span className={"answer-status status-" + row.status}>
                  {labels[row.status]}
                </span>
              </td>
              <td>{row.choice ?? "—"}</td>
              <td>{row.answer ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DetailTable>
  );
}
