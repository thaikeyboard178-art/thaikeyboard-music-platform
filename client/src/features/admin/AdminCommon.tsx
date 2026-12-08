import React, { useId, type ReactNode } from "react";
import { AdminApiError, type TrendPoint } from "./adminData";
import { loginUrl } from "../member/account";

export function Feedback({
  error,
  retry,
}: {
  error?: Error;
  retry: () => void;
}) {
  if (!error)
    return (
      <p className="admin-feedback" role="status">
        Đang tải dữ liệu…
      </p>
    );
  const status = error instanceof AdminApiError ? error.status : 0;
  return (
    <div className="admin-feedback" role="alert">
      <p>
        {status === 401
          ? "Phiên đăng nhập đã hết hạn."
          : status === 403
            ? "Tài khoản này chưa có quyền quản trị."
            : error.message}
      </p>
      {status === 401 ? (
        <a href={loginUrl("/admin")} target="_top">
          Đăng nhập lại
        </a>
      ) : (
        status !== 403 && <button onClick={retry}>Thử lại</button>
      )}
    </div>
  );
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="admin-metrics">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Table({
  head,
  rows,
  empty = "Chưa có dữ liệu.",
}: {
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty?: string;
}) {
  if (!rows.length) return <p className="admin-empty">{empty}</p>;
  return (
    <div
      className="admin-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={head.join(" · ")}
    >
      <table>
        <thead>
          <tr>
            {head.map(h => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, cells }) => (
            <tr key={key}>
              {cells.map((v, i) => (
                <td key={head[i]}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pager({
  page,
  more,
  go,
}: {
  page: number;
  more: boolean;
  go: (n: number) => void;
}) {
  if (!more && page === 1) return null;
  return (
    <div className="admin-pager">
      <button disabled={page === 1} onClick={() => go(page - 1)}>
        Trang trước
      </button>
      <span>Trang {page}</span>
      <button disabled={!more} onClick={() => go(page + 1)}>
        Trang sau
      </button>
    </div>
  );
}
export function Trend({
  points,
  metric,
  title,
}: {
  points: TrendPoint[];
  metric: "sessions" | "members";
  title: string;
}) {
  const id = useId();
  const max = Math.max(0, ...points.map(d => d[metric] ?? 0));
  return (
    <figure className="admin-trend">
      <figcaption id={id}>{title}</figcaption>
      {!max ? (
        <p>Chưa có hoạt động trong 30 ngày qua.</p>
      ) : (
        <>
          <div
            className="admin-bars"
            aria-labelledby={id}
            role="img"
            aria-label={title + " · cao nhất " + max}
          >
            {points.map(d => (
              <span
                key={d.day}
                style={{ height: ((d[metric] ?? 0) / max) * 100 + "%" }}
                title={d.day + " · " + d[metric]}
              />
            ))}
          </div>
          <div className="admin-axis">
            <span>{points[0]?.day}</span>
            <span>{points.at(-1)?.day}</span>
          </div>
          <details>
            <summary>Số liệu từng ngày</summary>
            <Table
              head={["Ngày", title]}
              rows={points.map(p => ({
                key: p.day,
                cells: [p.day, p[metric] ?? 0],
              }))}
            />
          </details>
        </>
      )}
    </figure>
  );
}
