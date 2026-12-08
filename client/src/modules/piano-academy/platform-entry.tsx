import React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { academyPath } from "./paths";
import "./platform-entry.css";

export function AcademyIntroduction() {
  return (
    <div className="academy-intro">
      <p>
        Bạn chưa biết gì về âm nhạc? Hãy bắt đầu với khóa học Piano từ cơ bản,
        được hướng dẫn theo từng bài học.
      </p>
      <Link href={academyPath}>
        Khám phá khóa học <ArrowRight size={15} />
      </Link>
    </div>
  );
}

export function AcademyBanner() {
  return (
    <section className="academy-banner" aria-labelledby="academy-banner-title">
      <div>
        <small>PIANO ACADEMY</small>
        <h2 id="academy-banner-title">Học Piano từ con số 0</h2>
        <p>
          Từ làm quen bàn phím, nhận biết nốt nhạc đến luyện ngón và chơi những
          giai điệu đầu tiên.
        </p>
        <ul>
          <li>Giáo trình theo từng bài</li>
          <li>Bàn phím tương tác</li>
          <li>Nghe và thực hành trực tiếp</li>
        </ul>
      </div>
      <Link href={academyPath}>
        Bắt đầu học <ArrowRight size={17} />
      </Link>
    </section>
  );
}
