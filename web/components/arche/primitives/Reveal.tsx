"use client";

import { animate, inView, type AnimationPlaybackControls } from "motion";
import { useEffect, useRef, type ReactNode } from "react";
import { REDUCED_QUERY, SPRING_REVEAL } from "./tokens";

type RevealProps = {
  children: ReactNode;
  delay?: number;
  className?: string;
  name?: string;
};

const REDUCED_FADE_SECONDS = 0.3;

export function Reveal({ children, delay = 0, className = "", name }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    let control: AnimationPlaybackControls | undefined;
    const stop = inView(
      el,
      () => {
        stop();
        control = reduced
          ? animate(el, { opacity: [0, 1] }, { duration: REDUCED_FADE_SECONDS, delay })
          : animate(el, { opacity: [0, 1], transform: ["translateY(40px)", "translateY(0px)"] }, { ...SPRING_REVEAL, delay });
        control.finished.then(() => {
          el.style.transform = "none";
        }, () => undefined);
      },
      { amount: 0 },
    );
    return () => {
      stop();
      control?.stop();
    };
  }, [delay]);

  return (
    <div ref={ref} className={`arche-rise ${className}`} data-arche={name}>
      {children}
    </div>
  );
}
