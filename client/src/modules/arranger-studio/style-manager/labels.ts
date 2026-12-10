import type { RevisionState } from "../style-library/model";

export const stateText: Readonly<Record<RevisionState, string>> = {
  draft: "Bản nháp", published: "Đang xuất bản", superseded: "Đã được thay thế", withdrawn: "Đã gỡ xuất bản", revoked: "Đã thu hồi",
};
