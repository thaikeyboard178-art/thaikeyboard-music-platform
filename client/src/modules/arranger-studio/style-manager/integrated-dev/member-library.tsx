import React from "react";
import { createRoot } from "react-dom/client";
import { StyleManager } from "../StyleManager";

// DEVELOPMENT ONLY (R06B). The main app has no Member screen for the Style Library yet (outside this task), so the owner checks a
// published Style from a Member account here: the same Style Manager component and server library, which for a Member shows
// only "Thư viện người dùng" — exactly the User Style Library a user will see.
createRoot(document.getElementById("root")!).render(<StyleManager library="server" />);
