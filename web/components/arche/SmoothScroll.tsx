"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { REDUCED_QUERY } from "./primitives/tokens";

const LENIS_DURATION = 1.2;
const expoOut = (t: number) => Math.min(1, 1.001 - 2 ** (-10 * t));

function anchorTarget(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return null;
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
  const id = link?.getAttribute("href")?.slice(1);
  if (!id) return null;
  return document.getElementById(id);
}

export function SmoothScroll() {
  useEffect(() => {
    const reducedQuery = window.matchMedia(REDUCED_QUERY);
    let lenis: Lenis | undefined;

    const start = () => {
      lenis = new Lenis({
        duration: LENIS_DURATION,
        easing: expoOut,
        smoothWheel: true,
        syncTouch: false,
        autoRaf: true,
      });
      const hashTarget = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
      if (hashTarget) lenis.scrollTo(hashTarget, { immediate: true, offset: -(parseFloat(getComputedStyle(hashTarget).scrollMarginTop) || 0) });
      else lenis.scrollTo(0, { immediate: true });
    };
    const stop = () => {
      lenis?.destroy();
      lenis = undefined;
    };

    const onClick = (event: MouseEvent) => {
      if (!lenis) return;
      const target = anchorTarget(event);
      if (!target) return;
      event.preventDefault();
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      lenis.scrollTo(target, { offset: -margin });
    };

    const onPreference = () => (reducedQuery.matches ? stop() : start());

    if (!reducedQuery.matches) start();
    document.addEventListener("click", onClick);
    reducedQuery.addEventListener("change", onPreference);
    return () => {
      document.removeEventListener("click", onClick);
      reducedQuery.removeEventListener("change", onPreference);
      stop();
    };
  }, []);

  return null;
}
