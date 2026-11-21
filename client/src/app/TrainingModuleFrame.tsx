import React, { type ReactNode, type Ref } from "react";
import { BarChart3, Check, ChevronRight, Music2, Settings2 } from "lucide-react";
import { Link } from "wouter";
import { TrainingFooter, TrainingHeader } from "./TrainingShell";
import "./training-module.css";

export type TrainingStage = "setup" | "practice" | "result";

const stages = [
  { id: "setup", label: "Thiết lập", icon: Settings2 },
  { id: "practice", label: "Thực hành", icon: Music2 },
  { id: "result", label: "Kết quả", icon: BarChart3 },
] as const;

export function TrainingSteps({ current, label, rhythm = false }: {
  current: TrainingStage;
  label: string;
  rhythm?: boolean;
}) {
  const currentIndex = stages.findIndex(stage => stage.id === current);
  return (
    <nav className="training-steps" aria-label={label}
      data-testid={rhythm ? "rhythm-step-progress" : undefined} data-current-step={current}>
      <ol>
        {stages.map(({ id, label: name, icon }, index) => {
          const state = index === currentIndex ? "current" : index < currentIndex ? "completed" : "waiting";
          const Icon = state === "completed" ? Check : icon;
          return (
            <li key={id} data-step={id} data-state={state} aria-current={state === "current" ? "step" : undefined}
              data-testid={rhythm ? "rhythm-step" : undefined}>
              <span className="training-step-icon" aria-hidden="true"><Icon size={16} /></span>
              <span>{name}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function TrainingModuleFrame({ moduleId, title, description, stage, actions, className, mainClassName, mainRef, children }: {
  moduleId: NonNullable<Parameters<typeof TrainingHeader>[0]["currentModuleId"]>;
  title: string;
  description: string;
  stage: TrainingStage | null;
  actions?: ReactNode;
  className?: string;
  mainClassName?: string;
  mainRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <div className={["training-app", "training-module", className].filter(Boolean).join(" ")}>
      <TrainingHeader currentModuleId={moduleId} />
      <main ref={mainRef} className={["module-main", "training-module-main", mainClassName].filter(Boolean).join(" ")}>
        <div className="module-breadcrumb">
          <Link href="/" aria-label="Trang chủ từ đường dẫn">Trang chủ</Link><ChevronRight size={14} aria-hidden="true" /><span>{title}</span>
        </div>
        <div className="training-module-heading">
          <div><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>
          {actions}
        </div>
        {stage && <TrainingSteps current={stage}
          label={moduleId === "rhythm-training" ? "Tiến trình luyện tiết tấu" : `Tiến trình ${title.toLocaleLowerCase("vi")}`}
          rhythm={moduleId === "rhythm-training"} />}
        {children}
        <TrainingFooter />
      </main>
    </div>
  );
}
