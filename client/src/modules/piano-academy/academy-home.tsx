import React from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { firstLessonPath } from "./paths";
import "./academy-home.css";

const volumes = [1, 2, 3, 4] as const;

export default function AcademyHome() {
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
              <Link href={firstLessonPath}>
                Bài 01 — Làm quen với Piano <ArrowUpRight size={19} />
              </Link>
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
