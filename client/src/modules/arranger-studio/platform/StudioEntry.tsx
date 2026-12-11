import React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { arrangerStudioPath } from "./paths";
import "./studio-entry.css";

/**
 * The Home page entry to the Arranger Studio (Module 5). A banner of its own, like the Piano Academy banner: the Studio is a workstation,
 * not a training module, so it is not in the module registry and has no XP, Level or Scoring. Importing this file does not load the Studio:
 * the route loads it lazily when it is opened.
 */
export function ArrangerStudioBanner() {
  return (
    <section className="arranger-entry-banner" aria-labelledby="arranger-entry-title">
      <div>
        <small>ARRANGER STUDIO</small>
        <h2 id="arranger-entry-title">Arranger Studio — Đệm theo Style</h2>
        <p>Chọn một Style trong thư viện, nhập vòng hợp âm, sắp xếp Intro, Main, Fill và Outro, chỉnh Mixer rồi xuất WAV hoặc MIDI.</p>
        <ul>
          <li>Thư viện Style của THAIKEYBOARD</li>
          <li>Hợp âm theo ô nhịp</li>
          <li>Dự án lưu trên thiết bị này</li>
        </ul>
      </div>
      <Link href={arrangerStudioPath}>Mở Arranger Studio <ArrowRight size={17} aria-hidden="true" /></Link>
    </section>
  );
}
