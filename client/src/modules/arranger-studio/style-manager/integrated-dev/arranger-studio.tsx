import { createRoot } from "react-dom/client";
import { Link, Route, Router, Switch } from "wouter";
import ArrangerStudioPage from "../../studio/ArrangerStudioPage";

// DEVELOPMENT ONLY (R07). The User Arranger Studio as a signed-in student sees it, before the Module 5 route exists in the main app
// (that route touches shared files and waits for the owner's approval). It renders the same page component the route will load,
// inside a wouter router like the main app, so "leaving the Studio" can be checked as an in-app navigation (the page unmounts).
const style = document.createElement("style");
style.textContent = "body{margin:0}.r07-dev-bar{display:flex;gap:14px;align-items:center;padding:4px 16px;font:12px system-ui,sans-serif;background:#2b2724;color:#e9e2da}" +
  ".r07-dev-bar a{color:#ffb09f}.r07-left{padding:32px;font:15px system-ui,sans-serif}";
document.head.append(style);

function DevBar() {
  return <div className="r07-dev-bar" data-testid="dev-bar"><b>MÔI TRƯỜNG DEV (không phải production)</b>
    <Link href="/dev/arranger-studio/left" data-testid="leave-studio">Rời Arranger Studio (chuyển trang trong ứng dụng)</Link>
    <a href="/dev/accounts">Đổi tài khoản thử</a></div>;
}

function Left() {
  return <div className="r07-left" data-testid="left-studio"><p>Đã rời Arranger Studio. Không còn âm thanh nào phát.</p>
    <p><Link href="/dev/arranger-studio">Quay lại Arranger Studio</Link></p></div>;
}

createRoot(document.getElementById("root")!).render(<Router>
  <Switch>
    <Route path="/dev/arranger-studio/left" component={Left} />
    <Route><DevBar /><ArrangerStudioPage /></Route>
  </Switch>
</Router>);
