import React, { type ReactNode, type Ref } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { TrainingFooter, TrainingHeader } from "./TrainingShell";
import "./training-module.css";

export type TrainingStage = "setup" | "practice" | "result";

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
      <main data-training-stage={stage ?? undefined} ref={mainRef} className={["module-main", "training-module-main", mainClassName].filter(Boolean).join(" ")}>
        <div className="module-breadcrumb">
          <Link href="/" aria-label="Trang chủ từ đường dẫn">Trang chủ</Link><ChevronRight size={14} aria-hidden="true" /><span>{title}</span>
        </div>
        <div className="training-module-heading">
          <div><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>
          {actions}
        </div>
        {children}
        <TrainingFooter />
      </main>
    </div>
  );
}
