import type { ReactNode } from "react";

export type StatProps = {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "accent" | "alert" | "expired";
  size?: "md" | "lg" | "xl";
  className?: string;
};

const SIZES = {
  md: "text-[28px] leading-[32px] phone:text-[24px] phone:leading-[28px]",
  lg: "text-[44px] leading-[44px] phone:text-[34px] phone:leading-[36px]",
  xl: "text-[104px] leading-[92px] tablet:text-[72px] tablet:leading-[68px] phone:text-[60px] phone:leading-[56px]",
} as const;

const TONES = {
  default: "",
  accent: "text-arche-accent",
  alert: "text-app-alert",
  expired: "text-app-expired-ink",
} as const;

export function Stat({ label, value, unit, sub, tone = "default", size = "md", className = "" }: StatProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-[8px] ${className}`}>
      <div className="arche-mono text-[12px] leading-[18px] opacity-70">{label}</div>
      <div className={`arche-mono app-num flex flex-wrap items-baseline gap-x-[8px] font-medium ${SIZES[size]} ${TONES[tone]}`}>
        <span className="min-w-0">{value}</span>
        {unit && <span className="text-[13px] leading-none font-normal tracking-normal opacity-60">{unit}</span>}
      </div>
      {sub && <div className="arche-mono text-[12px] leading-[18px] text-pretty opacity-70">{sub}</div>}
    </div>
  );
}
