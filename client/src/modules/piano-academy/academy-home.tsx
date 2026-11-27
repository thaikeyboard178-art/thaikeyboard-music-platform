import React from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { firstLessonPath } from "./paths";
import { lesson, progressStore } from "./lesson-progress";
import "./academy-home.css";

const volumes = [1, 2, 3, 4] as const;

export default function AcademyHome() {
  const progress = progressStore.read();
  const status = progressStore.status(progress);
  const resume = lesson.pages.find(
    page => page.id === progressStore.nextPage(progress)
  );
  return (
    <div className="academy-home">
      <header className="academy-mast">
        <span>
          <b>THAIKEYBOARD</b> / Piano Academy
        </span>
        <Link href="/">
          <ArrowLeft size={16} /> Trang chủ Music Platform
        </Link>
      </header>
      <main className="academy-shelf">
        <h1>Hành trình học Piano của bạn</h1>
        <section
          className="academy-volume"
          aria-labelledby="academy-volume-title"
        >
          <div className="academy-cover" aria-hidden="true">
            <small>THAIKEYBOARD</small>
            <strong>
              Piano
              <br />
              Course Book
            </strong>
            <b>1</b>
            <div className="academy-cover-keys" />
          </div>
          <div className="academy-volume-copy">
            <p className="academy-series">Piano Course Book 1</p>
            <h2 id="academy-volume-title">Căn bản nhập môn</h2>
            <p>
              Làm quen với bàn phím, nhận biết nhóm phím đen và tìm nốt Đô đầu
              tiên trên đàn.
            </p>
            <div className="academy-lesson">
              <small>Chương I · Làm quen với đàn</small>
              <strong>Bài 01 — Làm quen với Piano</strong>
              {status !== "not-started" && (
                <p>
                  {status === "completed" ? (
                    "Đã hoàn thành"
                  ) : (
                    <>
                      Đã học xong {progressStore.completedCount(progress)}/
                      {lesson.pages.length} trang
                      {status === "waiting" && (
                        <>
                          <br />
                          Đang chờ nội dung tiếp theo.
                        </>
                      )}
                      {resume && (
                        <>
                          <br />
                          Trang {resume.pageNumber} · {resume.title}
                        </>
                      )}
                    </>
                  )}
                </p>
              )}
              <div className="academy-lesson-actions">
                <Link
                  href={
                    status === "in-progress"
                      ? firstLessonPath + "?resume=1"
                      : status === "not-started"
                        ? firstLessonPath
                        : firstLessonPath + "?start=1"
                  }
                >
                  {status === "not-started"
                    ? "Bắt đầu học"
                    : status === "completed" || status === "waiting"
                      ? "Xem lại"
                      : "Tiếp tục học"}
                  <ArrowUpRight size={19} />
                </Link>
                {status !== "not-started" && (
                  <Link href={firstLessonPath + "?start=1"}>
                    Học lại từ đầu
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
        <div className="academy-upcoming">
          {volumes.slice(1).map(volume => (
            <section key={volume}>
              <span aria-hidden="true" className="academy-book-spine">
                {volume}
              </span>
              <div>
                <h2>Piano Course Book {volume}</h2>
                <p>Sắp ra mắt</p>
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
