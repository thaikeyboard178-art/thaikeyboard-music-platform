import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { navigateLessonTabs } from "./lesson-tabs";
import { LessonHeading } from "./lesson-heading";
import correctSeat from "./posture-assets/01-tu-the-ngoi-dung.webp";
import roundedBack from "./posture-assets/02-gu-lung.webp";
import lowBench from "./posture-assets/03-ghe-qua-thap.webp";
import unsupportedFeet from "./posture-assets/04-chan-thieu-diem-tua.webp";
import handSide from "./posture-assets/05-ban-tay-goc-nghieng.webp";
import handAngled from "./posture-assets/06-ban-tay-goc-cheo.webp";
import straightFingers from "./posture-assets/07-ngon-tay-qua-thang.webp";
import lowWrist from "./posture-assets/08-co-tay-qua-thap.webp";
import highWrist from "./posture-assets/09-co-tay-qua-cao.webp";

type Illustration = {
  src: string;
  alt: string;
  hint: string;
};

const correctPosture: Illustration = {
  src: correctSeat,
  alt: "Tư thế ngồi đúng nhìn từ bên",
  hint: "Dáng ngồi cân bằng giúp cơ thể di chuyển thoải mái đến mọi vùng bàn phím.",
};

const postureIssues = [
  {
    src: roundedBack,
    label: "Gù lưng",
    alt: "Người chơi gù lưng và đổ người về phía trước",
    hint: "Đưa lưng về dáng thẳng tự nhiên, không ưỡn quá mức.",
  },
  {
    src: lowBench,
    label: "Ghế quá thấp",
    alt: "Ghế quá thấp, khuỷu tay thấp hơn mặt phím",
    hint: "Điều chỉnh ghế để cẳng tay gần ngang mặt phím mà vai vẫn thả lỏng.",
  },
  {
    src: unsupportedFeet,
    label: "Chân không có điểm tựa vững",
    alt: "Bàn chân lơ lửng chưa có điểm tựa",
    hint: "Dùng bục kê chắc chắn khi bàn chân chưa chạm sàn.",
  },
];

const handViews = [
  {
    src: handSide,
    label: "Đúng · Góc nghiêng",
    alt: "Bàn tay cong tự nhiên và cổ tay cân bằng nhìn từ bên",
    hint: "Cổ tay nối tự nhiên với cẳng tay, các khớp ngón cong mềm và có điểm tựa.",
  },
  {
    src: handAngled,
    label: "Đúng · Từ trên",
    alt: "Năm ngón phân bố tự nhiên trên phím đàn nhìn từ trên",
    hint: "Các ngón mở tự nhiên trên mặt phím, bàn tay và cẳng tay không bị xoắn lệch.",
  },
  {
    src: straightFingers,
    label: "Ngón tay quá thẳng",
    alt: "Các ngón tay duỗi quá thẳng trên mặt phím",
    hint: "Thả lỏng rồi nâng nhẹ vòm bàn tay để các ngón cong tự nhiên.",
  },
  {
    src: lowWrist,
    label: "Cổ tay quá thấp",
    alt: "Cổ tay hạ thấp xuống dưới mặt phím",
    hint: "Đưa cổ tay về vị trí cân bằng, gần thẳng hàng với cẳng tay.",
  },
  {
    src: highWrist,
    label: "Cổ tay quá cao",
    alt: "Cổ tay nâng quá cao so với mặt phím",
    hint: "Giảm căng và để cổ tay linh hoạt, không giữ cố định ở vị trí cao.",
  },
];

type CheckId = "seat" | "relaxed" | "hand";

const checks: { id: CheckId; label: string }[] = [
  { id: "seat", label: "Tư thế ngồi thoải mái." },
  { id: "relaxed", label: "Cánh tay và vai thả lỏng." },
  { id: "hand", label: "Bàn tay cong tự nhiên." },
];

function PostureIllustration({ illustration }: { illustration: Illustration }) {
  return (
    <figure className="posture-figure-wrap">
      <img
        className="posture-illustration"
        src={illustration.src}
        alt={illustration.alt}
        width={768}
        height={512}
        loading="lazy"
        decoding="async"
      />
      <figcaption className="posture-caption" aria-live="polite">
        {illustration.hint}
      </figcaption>
    </figure>
  );
}

function PrincipleList({ items }: { items: string[] }) {
  return (
    <ul className="posture-principles">
      {items.map(item => (
        <li key={item}>
          <Check aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const guideTabs = [
  { id: "seat", label: "Tư thế toàn thân" },
  { id: "hand", label: "Bàn tay & ngón tay" },
] as const;

export function PostureLesson({
  completed,
  onComplete,
}: {
  completed: boolean;
  onComplete: () => void;
}) {
  const [guide, setGuide] = useState<(typeof guideTabs)[number]["id"]>("seat");
  const [postureView, setPostureView] = useState<"correct" | "adjust">(
    "correct"
  );
  const [postureIssue, setPostureIssue] = useState(postureIssues[0]);
  const [handView, setHandView] = useState(handViews[0]);
  const [confirmed, setConfirmed] = useState<CheckId[]>(
    completed ? checks.map(item => item.id) : []
  );
  const [finished, setFinished] = useState(completed);

  useEffect(() => {
    if (!completed) return;
    setConfirmed(checks.map(item => item.id));
    setFinished(true);
  }, [completed]);

  const posture = postureView === "correct" ? correctPosture : postureIssue;
  const ready = confirmed.length === checks.length;
  const checklistTitle = useRef<HTMLHeadingElement>(null);
  const checklistLink = useRef<HTMLButtonElement>(null);

  function reveal(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start" });
  }

  return (
    <>
      <LessonHeading
        number={5}
        title="Tư thế ngồi và cách đặt bàn tay"
        intro="Tư thế thoải mái giúp đôi tay chuyển động tự nhiên khi chơi Piano."
      />

      <section className="posture-section">
        <div className="posture-guide-actions">
          <div
            className="posture-guide-tabs"
            role="tablist"
            onKeyDown={navigateLessonTabs}
            aria-label="Hướng dẫn tư thế"
          >
            {guideTabs.map(({ id, label }) => (
              <button
                key={id}
                id={`posture-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={guide === id}
                aria-controls={`posture-panel-${id}`}
                tabIndex={guide === id ? 0 : -1}
                onClick={() => setGuide(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="posture-jump"
            ref={checklistLink}
            onClick={() => reveal(checklistTitle.current)}
          >
            Tự kiểm tra tư thế
          </button>
        </div>
        <div
          id="posture-panel-seat"
          role="tabpanel"
          aria-labelledby="posture-tab-seat"
          hidden={guide !== "seat"}
        >
          <div className="posture-section-heading">
            <div>
              <p className="posture-eyebrow">Tư thế toàn thân</p>
              <h2 id="posture-seat-title">Ngồi đúng tư thế</h2>
            </div>
            <div
              className="posture-segments"
              role="group"
              aria-label="Chọn hình tư thế ngồi"
            >
              <button
                type="button"
                aria-pressed={postureView === "correct"}
                onClick={() => setPostureView("correct")}
              >
                Đúng tư thế
              </button>
              <button
                type="button"
                aria-pressed={postureView === "adjust"}
                onClick={() => setPostureView("adjust")}
              >
                Cần điều chỉnh
              </button>
            </div>
          </div>
          {postureView === "adjust" && (
            <div
              className="posture-subsegments"
              role="group"
              aria-label="Chọn lỗi tư thế"
            >
              {postureIssues.map(item => (
                <button
                  type="button"
                  key={item.src}
                  aria-pressed={postureIssue === item}
                  onClick={() => setPostureIssue(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <div className="posture-visual-grid">
            <PostureIllustration illustration={posture} />
            <PrincipleList
              items={[
                "Ngồi ở phần trước ghế, đối diện trung tâm bàn phím.",
                "Lưng thẳng tự nhiên, không gù hoặc ưỡn quá mức.",
                "Vai thả lỏng, không nhấc cao.",
                "Điều chỉnh ghế để cẳng tay gần ngang mặt phím, khuỷu tay thoải mái.",
                "Hai chân có điểm tựa vững; dùng bục kê phù hợp khi cần.",
              ]}
            />
          </div>
        </div>

        <div
          id="posture-panel-hand"
          role="tabpanel"
          aria-labelledby="posture-tab-hand"
          hidden={guide !== "hand"}
        >
          <div className="posture-section-heading">
            <div>
              <p className="posture-eyebrow">Bàn tay và cổ tay</p>
              <h2 id="posture-hand-title">Đặt bàn tay tự nhiên</h2>
            </div>
          </div>
          <div
            className="hand-view-picker"
            role="group"
            aria-label="Chọn góc nhìn và lỗi bàn tay"
          >
            {handViews.map(item => (
              <button
                type="button"
                key={item.src}
                aria-pressed={handView === item}
                onClick={() => setHandView(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="posture-visual-grid hand-grid">
            <PostureIllustration illustration={handView} />
            <PrincipleList
              items={[
                "Thả lỏng bàn tay và cổ tay.",
                "Các ngón cong nhẹ, không duỗi thẳng cứng.",
                "Giữ các khớp ngón không bị sụp khi ấn phím.",
                "Cổ tay ở vị trí tự nhiên, không gập quá cao hoặc quá thấp.",
                "Dùng đầu ngón hoặc phần đệm gần đầu ngón, không cố bấm bằng móng.",
              ]}
            />
          </div>
        </div>
      </section>

      <section
        className="posture-section posture-check"
        aria-labelledby="posture-check-title"
      >
        <div className="posture-section-heading">
          <div>
            <p className="posture-eyebrow">Tự quan sát có hướng dẫn</p>
            <h2 id="posture-check-title" ref={checklistTitle} tabIndex={-1}>
              Bạn đã sẵn sàng chơi Piano chưa?
            </h2>
          </div>
          <p>
            Điều chỉnh ghế, thả lỏng vai và đặt tay lên phím. Sau đó tự xác nhận
            từng mục.
          </p>
        </div>
        <div className="posture-check-items">
          {checks.map(item => {
            const checked = confirmed.includes(item.id);
            return (
              <button
                type="button"
                key={item.id}
                aria-pressed={checked}
                onClick={() => {
                  if (finished) return;
                  setConfirmed(current =>
                    current.includes(item.id)
                      ? current.filter(id => id !== item.id)
                      : [...current, item.id]
                  );
                }}
              >
                <span className="posture-check-icon" aria-hidden="true">
                  {checked && <Check />}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="posture-complete-row">
          <p aria-live="polite">
            {finished
              ? "Bạn đã sẵn sàng bắt đầu luyện tập!"
              : "Đây là hoạt động tự kiểm tra; hệ thống không dùng camera để chấm tư thế."}
          </p>
          <button
            type="button"
            disabled={!ready || finished}
            onClick={() => {
              setFinished(true);
              onComplete();
            }}
          >
            {finished ? "Đã hoàn tất kiểm tra" : "Hoàn tất kiểm tra tư thế"}
          </button>
        </div>
        <button
          type="button"
          className="posture-jump"
          onClick={() => reveal(checklistLink.current)}
        >
          Về hướng dẫn tư thế
        </button>
      </section>
    </>
  );
}
