import { useEffect, useState } from "react";
import type { SessionDto } from "../style-library/api";
import { HttpCatalogStore } from "../style-library/http-store";
import { describeError } from "../style-manager/catalog-instance";
import { ArrangerStudio } from "./ArrangerStudio";
import "./studio.css";

/**
 * The Arranger Studio page as the platform will route it (Module 5). The Style Library is the server library (R04): the signed-in
 * platform session decides who the person is. This page is ready for the Module 5 route; the route and the Home entry are shared
 * files and wait for the owner's approval (see docs/arranger-studio/user-studio-r07.md).
 */
export default function ArrangerStudioPage() {
  const [catalog] = useState(() => new HttpCatalogStore({ label: "Thư viện Style trên máy chủ" }));
  const [session, setSession] = useState<SessionDto>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setError("");
    catalog.whoAmI().then(setSession, failure => setError(describeError(failure).message));
  }, [catalog, attempt]);
  if (error) return <div className="arranger-studio as-gate" data-testid="studio-gate">
    <div className="as-welcome" style={{ margin: 24, padding: 20, background: "#fff", borderRadius: 12 }}>
      <h2>Arranger Studio</h2>
      <p className="as-error" role="alert">{error}</p>
      <p className="as-hint">Đăng nhập tài khoản THAIKEYBOARD để dùng Thư viện Style.</p>
      <button type="button" className="as-primary" style={{ marginTop: 10 }} onClick={() => setAttempt(value => value + 1)}>Thử lại</button>
    </div>
  </div>;
  if (!session) return <div className="arranger-studio" data-testid="studio-gate"><p className="as-muted" style={{ padding: 24 }}>Đang mở Arranger Studio…</p></div>;
  return <ArrangerStudio catalog={catalog} who={session.name} />;
}
