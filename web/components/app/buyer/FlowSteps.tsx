import type { ReactNode } from "react";
import { Badge } from "@/components/app/ui/Badge";

export type StepStatus = "todo" | "active" | "done" | "failed";

export interface FlowStepView {
  readonly id: string;
  readonly title: string;
  readonly status: StepStatus;
  readonly detail: ReactNode;
}

const STATUS_BADGE = {
  todo: null,
  active: <Badge tone="live">Now</Badge>,
  done: <Badge tone="accent">Done</Badge>,
  failed: <Badge tone="alert">Stopped</Badge>,
} as const;

const BAR = {
  todo: "bg-arche-accent/12",
  active: "bg-arche-accent/45",
  done: "bg-arche-accent",
  failed: "bg-app-alert",
} as const;

export function FlowSteps({ steps }: { steps: readonly FlowStepView[] }) {
  return (
    <ol aria-label="Payment flow" className="grid grid-cols-5 gap-[12px] tablet:grid-cols-5 phone:grid-cols-1">
      {steps.map((step, i) => (
        <li key={step.id} aria-current={step.status === "active" ? "step" : undefined} className="flex min-w-0 flex-col gap-[10px]">
          <span aria-hidden className={`wl-step-line h-[3px] w-full ${BAR[step.status]}`} />
          <div className="flex items-center justify-between gap-[8px]">
            <span className={`arche-mono text-[12px] leading-[16px] ${step.status === "todo" ? "text-app-faint" : "text-arche-accent"}`}>
              {String(i + 1).padStart(2, "0")}
            </span>
            {STATUS_BADGE[step.status]}
          </div>
          <p
            className={`font-serif text-[30px] leading-[30px] tracking-[-0.5px] phone:text-[26px] phone:leading-[28px] ${
              step.status === "todo" ? "text-black/35" : step.status === "failed" ? "text-app-alert" : "text-black"
            }`}
          >
            {step.title}
          </p>
          <div className="arche-mono min-h-[36px] text-[12px] leading-[18px] text-pretty text-app-muted">{step.detail}</div>
        </li>
      ))}
    </ol>
  );
}
