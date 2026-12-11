import React from "react";
import { createRoot } from "react-dom/client";
import { StyleManager } from "../style-manager/StyleManager";
import "./lab-page.css";

// Style Manager imports its own (scoped) stylesheets, so the Lab and the Admin Dashboard load exactly the same component CSS.
// lab-page.css holds the few page-level rules (body margin, page background) that only the stand-alone Lab page wants.
createRoot(document.getElementById("root")!).render(<StyleManager />);
