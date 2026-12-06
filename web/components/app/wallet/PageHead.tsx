import type { ReactNode } from "react";
import { PanelEyebrow } from "@/components/app/ui/Panel";

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-[28px] flex min-w-0 flex-col">
      <PanelEyebrow text={eyebrow} />
      <h1 className="mt-[12px] font-serif text-[64px] leading-[60px] tracking-[-1px] text-balance phone:text-[40px] phone:leading-[40px]">{title}</h1>
      {children && <div className="arche-mono mt-[14px] max-w-[72ch] text-[14px] leading-[22px] text-pretty text-app-muted">{children}</div>}
    </div>
  );
}
