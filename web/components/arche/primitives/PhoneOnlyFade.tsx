"use client";

import { animate } from "motion";
import { useEffect, useRef } from "react";
import { LOAD_FADE, PHONE_QUERY } from "./tokens";

const PHONE_FADE_DELAY = 0.6;

export function PhoneOnlyFade({ text, className = "" }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const phone = window.matchMedia(PHONE_QUERY).matches;
    const control = phone ? animate(el, { opacity: [0.001, 1] }, { ...LOAD_FADE, delay: PHONE_FADE_DELAY }) : undefined;
    if (!phone) el.style.opacity = "1";
    return () => control?.stop();
  }, []);

  return (
    <p ref={ref} className={`arche-phonefade ${className}`}>
      {text}
    </p>
  );
}
