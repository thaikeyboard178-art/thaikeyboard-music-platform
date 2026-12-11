import React from "react";
import { createRoot } from "react-dom/client";
import { StyleManager } from "../style-manager/StyleManager";
import "./styles.css";
import "../style-manager/manager.css";
import "../style-manager/workbench.css";

createRoot(document.getElementById("root")!).render(<StyleManager />);
