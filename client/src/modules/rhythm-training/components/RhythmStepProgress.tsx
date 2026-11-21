import React from "react";
import { TrainingSteps, type TrainingStage } from "@/app/TrainingModuleFrame";

export function RhythmStepProgress({ current }: { current: TrainingStage }) {
  return <TrainingSteps current={current} label="Tiến trình luyện tiết tấu" rhythm />;
}

export default RhythmStepProgress;
