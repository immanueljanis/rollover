import type { ComponentProps, CSSProperties } from "react";
import { Square } from "@/components/arche/primitives/Square";

type ActionButtonProps = Omit<ComponentProps<"button">, "children"> & {
  label: string;
  hoverLabel?: string;
  tone?: "primary" | "accent" | "secondary";
  size?: "small" | "large";
};

const SIZES = {
  small: { box: "h-[46px] px-[20px] pt-[12px]", text: "text-[14px] leading-[22px] gap-[8px]", roll: "-30px" },
  large: { box: "h-[50px] px-[26px] pt-[14px]", text: "text-[16px] leading-[24px] gap-[10px]", roll: "-34px" },
} as const;

const TONES = {
  primary: "arche-btn-primary bg-black text-white",
  accent: "arche-btn-primary bg-arche-accent text-white",
  secondary: "bg-arche-bg text-black",
} as const;

export function ActionButton({
  label,
  hoverLabel = label,
  tone = "primary",
  size = "small",
  type = "button",
  className = "",
  style,
  ...rest
}: ActionButtonProps) {
  const s = SIZES[size];
  return (
    <button
      type={type}
      className={`arche-btn arche-hover arche-mono wl-btn relative flex shrink-0 cursor-pointer justify-center overflow-hidden font-semibold ${TONES[tone]} ${s.box} ${className}`}
      style={{ "--roll": s.roll, ...style } as CSSProperties}
      {...rest}
    >
      <span className={`arche-roll flex shrink-0 flex-col items-center whitespace-nowrap ${s.text}`}>
        <span>{label}</span>
        <span aria-hidden>{hoverLabel}</span>
      </span>
      {tone === "secondary" && <Square className="z-[2]" />}
    </button>
  );
}
