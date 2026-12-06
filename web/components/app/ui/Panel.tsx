import type { ComponentProps, ReactNode } from "react";
import { Eyebrow } from "@/components/arche/primitives/Eyebrow";
import { Square } from "@/components/arche/primitives/Square";

export type PanelProps = Omit<ComponentProps<"section">, "title"> & {
  eyebrow: string;
  title?: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  tone?: "default" | "accent";
};

export function Panel({ eyebrow, title, description, aside, tone = "default", className = "", children, ...rest }: PanelProps) {
  const accent = tone === "accent";
  return (
    <section
      className={`relative flex min-w-0 flex-col p-[24px] phone:p-[16px] ${accent ? "bg-arche-accent text-white" : "bg-arche-bg text-black"} ${className}`}
      {...rest}
    >
      <Square tone={accent ? "white" : "accent"} className="pointer-events-none" />
      <header className="relative mb-[20px] flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <PanelEyebrow text={eyebrow} tone={tone} />
          {title && (
            <h2 className="mt-[10px] font-serif text-[34px] leading-[34px] tracking-[-0.5px] text-balance phone:text-[28px] phone:leading-[30px]">
              {title}
            </h2>
          )}
          {description && (
            <p className={`arche-mono mt-[10px] max-w-[66ch] text-[13px] leading-[20px] text-pretty ${accent ? "text-white/80" : "text-app-muted"}`}>
              {description}
            </p>
          )}
        </div>
        {aside && <div className="relative shrink-0">{aside}</div>}
      </header>
      <div className="relative flex min-w-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export function PanelEyebrow({ text, tone = "default", className = "" }: { text: string; tone?: "default" | "accent"; className?: string }) {
  return (
    <Eyebrow
      text={text}
      mode="static"
      phoneFade={false}
      tone={tone === "accent" ? "white" : "accent"}
      className={className}
      textClassName="text-[13px]! leading-[20px]! phone:text-[12px]!"
    />
  );
}
