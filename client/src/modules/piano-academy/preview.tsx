import React from "react";
import { createRoot } from "react-dom/client";
import { PianoAcademyPlayer } from "./index";
import { AcademyStorage } from "./academy-storage";
import { lessonOneDefinition } from "./lesson-one";
createRoot(document.getElementById("root")!).render(
  <AcademyStorage>
    <PianoAcademyPlayer lesson={lessonOneDefinition} />
  </AcademyStorage>
);
