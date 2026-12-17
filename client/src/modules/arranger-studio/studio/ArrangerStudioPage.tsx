import React, { useEffect, useState } from "react";
import { t, useLang } from "./i18n";
import { Link } from "wouter";
import { loginUrl } from "@/features/member/account";
import type { SessionDto } from "../style-library/api";
import { HttpCatalogStore } from "../style-library/http-store";
import { describeError } from "../style-manager/catalog-instance";
import { arrangerStudioPath } from "../platform/paths";
import { ArrangerStudio } from "./ArrangerStudio";
import "./studio.css";

const pageTitle = "Arranger Studio — THAIKEYBOARD";

/**
 * The Arranger Studio page, at /arranger-studio in the main app (Module 5). The Style Library is the server library (R04): the signed-in
 * platform session decides who the person is. Without a session the page says so and offers the platform's own sign-in, which returns here.
 */
export default function ArrangerStudioPage() {
  const [catalog] = useState(() => new HttpCatalogStore({ label: "Thư viện Style trên máy chủ" }));
  const [session, setSession] = useState<SessionDto>();
  const [error, setError] = useState<{ message: string; code?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const before = document.title;
    document.title = pageTitle;
    return () => { document.title = before; };
  }, []);
  useEffect(() => {
    setError(undefined);
    catalog.whoAmI().then(setSession, failure => setError(describeError(failure)));
  }, [catalog, attempt]);
  if (error) {
    const signedOut = error.code === "unauthenticated";
    return <div className="arranger-studio as-gate" data-testid="studio-gate">
      <div className="as-welcome" style={{ margin: 24, padding: 20, background: "#fff", borderRadius: 12 }}>
        <h2>{t("Arranger Studio")}</h2>
        <p className="as-error" role="alert">{error.message}</p>
        <p className="as-hint">{signedOut
          ? "Arranger Studio dùng Thư viện Style của THAIKEYBOARD, nên cần đăng nhập tài khoản THAIKEYBOARD."
          : "Thư viện Style trên máy chủ chưa trả lời. Kiểm tra kết nối rồi thử lại."}</p>
        <p style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
          {signedOut && <a className="as-primary" data-testid="studio-sign-in" href={loginUrl(arrangerStudioPath)} target="_top"
            style={{ display: "inline-flex", alignItems: "center", padding: "6px 14px", borderRadius: 8, textDecoration: "none" }}>{t("Đăng nhập")}</a>}
          <button type="button" className={signedOut ? undefined : "as-primary"} onClick={() => setAttempt(value => value + 1)}>{t("Thử lại")}</button>
          <Link href="/" data-testid="studio-home" style={{ alignSelf: "center" }}>{t("Về trang chủ")}</Link>
        </p>
      </div>
    </div>;
  }
  if (!session) return <div className="arranger-studio" data-testid="studio-gate"><p className="as-muted" style={{ padding: 24 }}>{t("Đang mở Arranger Studio…")}</p></div>;
  return <ArrangerStudio catalog={catalog} who={session.name} account={session.account} homeHref="/" />;
}
