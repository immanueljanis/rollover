import Link from "next/link";
import type { CSSProperties } from "react";
import { Square } from "./Square";

type ButtonVariant = "primarySmall" | "primaryNav" | "primaryLarge" | "secondary" | "secondarySmall";

type ButtonProps = {
  label: string;
  hoverLabel: string;
  href: string;
  variant: ButtonVariant;
  className?: string;
};

const VARIANTS: Record<ButtonVariant, { box: string; text: string; gap: string; roll: string; primary: boolean }> = {
  primaryNav: {
    box: "h-[45px] w-[130px] tablet:w-[140px] phone:w-[140px] pt-[12px]",
    text: "text-[14px] leading-[22px] capitalize text-white",
    gap: "gap-[8px]",
    roll: "-31px",
    primary: true,
  },
  primarySmall: {
    box: "h-[46px] w-[130px] pt-[12px]",
    text: "text-[14px] leading-[22px] capitalize text-white",
    gap: "gap-[8px]",
    roll: "-30px",
    primary: true,
  },
  primaryLarge: {
    box: "h-[50px] w-[160px] pt-[14px]",
    text: "text-[16px] leading-[24px] text-white",
    gap: "gap-[10px]",
    roll: "-34px",
    primary: true,
  },
  secondary: {
    box: "h-[50px] w-[130px] pt-[14px] bg-arche-bg",
    text: "text-[16px] leading-[24px] text-black",
    gap: "gap-[10px]",
    roll: "-34px",
    primary: false,
  },
  secondarySmall: {
    box: "h-[50px] w-[100px] pt-[13px] bg-arche-bg",
    text: "text-[14px] leading-[22.4px] text-black",
    gap: "gap-[10px]",
    roll: "-32.4px",
    primary: false,
  },
};

export function Button({ label, hoverLabel, href, variant, className = "" }: ButtonProps) {
  const v = VARIANTS[variant];
  const Anchor = href.startsWith("/") ? Link : "a";
  return (
    <Anchor
      href={href}
      className={`arche-btn arche-hover arche-mono relative flex shrink-0 justify-center overflow-hidden font-semibold ${
        v.primary ? "arche-btn-primary bg-black" : ""
      } ${v.box} ${className}`}
      style={{ "--roll": v.roll } as CSSProperties}
    >
      {variant === "secondarySmall" && (
        <span aria-hidden className="pointer-events-none absolute inset-0 border border-solid border-[#D1D1D1B3]" />
      )}
      <span className={`arche-roll flex shrink-0 flex-col items-center whitespace-nowrap ${v.gap} ${v.text}`}>
        <span>{label}</span>
        <span aria-hidden>{hoverLabel}</span>
      </span>
      {!v.primary && <Square className="z-[2]" />}
    </Anchor>
  );
}
