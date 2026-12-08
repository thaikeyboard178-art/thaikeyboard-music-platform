import React from "react";
import { Link } from "wouter";
import { CircleUserRound } from "lucide-react";
import { loginUrl, logoutUrl, refreshAccount, useAccount } from "./account";
import { retrySaves, useUnsent } from "./savePractice";
import "./member.css";

export function MemberMenu() {
  const { user, status } = useAccount();
  const count = useUnsent(user?.id);
  return (
    <div className="member-menu">
      <details>
        <summary>
          <CircleUserRound size={18} aria-hidden="true" />
          <span>{user?.name || "Tài khoản"}</span>
        </summary>
        <div className="member-dropdown">
          {user ? (
            <>
              {user.role === "admin" && <Link href="/admin">Quản trị hệ thống</Link>}
              <Link href="/member">Tổng quan</Link>
              <Link href="/member/profile">Hồ sơ của tôi</Link>
              <Link href="/member/progress">Tiến độ học tập</Link>
              <Link href="/member/history">Lịch sử luyện tập</Link>
              <a href={logoutUrl} target="_top">
                Đăng xuất
              </a>
            </>
          ) : status === "error" ? (
            <button onClick={() => void refreshAccount()}>
              Thử tải lại tài khoản
            </button>
          ) : (
            <>
              <a href={loginUrl()} target="_top">
                Đăng nhập
              </a>
              <Link href="/member/register">Đăng ký miễn phí</Link>
            </>
          )}
        </div>
      </details>
      {count > 0 && (
        <div className="member-save-error" role="status">
          {count} kết quả đang chờ lưu.{" "}
          <button onClick={retrySaves}>Thử lưu lại</button>
        </div>
      )}
    </div>
  );
}
