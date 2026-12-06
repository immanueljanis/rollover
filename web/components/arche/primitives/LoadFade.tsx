"use client";

import { animate } from "motion";
import { useEffect, useRef, type ReactNode } from "react";
import { LOAD_FADE, OVERSHOOT_FADE, SPRING_FADE } from "./tokens";

type LoadFadeKind = "default" | "overshoot" | "spring";

type LoadFadeProps = {
  children?: ReactNode;
  className?: string;
  delay?: number;
  opacity?: number;
  kind?: LoadFadeKind;
  name?: string;
};

const TRANSITIONS = {
  default: LOAD_FADE,
  overshoot: OVERSHOOT_FADE,
  spring: SPRING_FADE,
} as const;

export function LoadFade({ children, className = "", delay, opacity = 1, kind = "default", name }: LoadFadeProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const base = TRANSITIONS[kind];
    const control = animate(el, { opacity: [0.001, opacity] }, delay === undefined ? base : { ...base, delay });
    return () => control.stop();
  }, [delay, opacity, kind]);

  return (
    <div ref={ref} className={`arche-loadfade ${className}`} data-arche={name}>
      {children}
    </div>
  );
}
