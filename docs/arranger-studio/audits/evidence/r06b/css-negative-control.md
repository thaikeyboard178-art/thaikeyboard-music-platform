# Đối chứng âm: CSS trước R06B có rò rỉ thật

Phép thử của `check-r06b-admin.mjs` chỉ có giá trị nếu nó bắt được rò rỉ khi rò rỉ tồn tại. Đối chứng: nạp trang `/admin/members` và `/` của dev server tích hợp, chụp computed style (margin-top, min-height, font-size, background-color, border-radius, font-family) của `body, h1, h2, p, button, input, select`, rồi chèn **nguyên văn ba file CSS trước R06B** (`git show 7bed54c:…/styles.css manager.css workbench.css`, 541 dòng, chưa scope) bằng `<style>` và chụp lại.

| Trang | Phần tử bị đổi bởi CSS cũ |
| --- | --- |
| `/admin/members` | body, h1, button, input, select |
| `/` (Home) | body, p, button, select |

Sau khi scope (`.style-manager …`), cùng phép so sánh trên 9 trang × 11 phần tử × 21 thuộc tính không có khác biệt (`r06b-css-leak.json`, `differences: []`).
