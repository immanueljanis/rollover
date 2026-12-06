"use client";

import { animate, inView, type AnimationPlaybackControls } from "motion";
import { useEffect, useRef, type CSSProperties, type ElementType } from "react";
import { LOAD_FADE, PHONE_QUERY, REDUCED_QUERY, SPRING_TEXT, TWEEN_TEXT, WORD_STAGGER } from "./tokens";

type Split = "word" | "line";

type PresetConfig = {
  split: Split;
  trigger: "mount" | "view";
  start: number;
  amount: number;
  transition: typeof TWEEN_TEXT | typeof SPRING_TEXT;
};

const PRESETS = {
  heroTitle: { split: "word", trigger: "mount", start: 0, amount: 0, transition: TWEEN_TEXT },
  eyebrow: { split: "word", trigger: "mount", start: 0.2, amount: 0, transition: TWEEN_TEXT },
  heading: { split: "word", trigger: "view", start: 0, amount: 0, transition: SPRING_TEXT },
  body: { split: "word", trigger: "view", start: 0.2, amount: 0, transition: TWEEN_TEXT },
  bodyLine: { split: "line", trigger: "view", start: 0.2, amount: 0, transition: TWEEN_TEXT },
  cardTitle: { split: "word", trigger: "view", start: 0, amount: 0.5, transition: SPRING_TEXT },
  cardBody: { split: "word", trigger: "view", start: 0.2, amount: 0.5, transition: TWEEN_TEXT },
  quoteBody: { split: "word", trigger: "view", start: 0.2, amount: 0, transition: TWEEN_TEXT },
} satisfies Record<string, PresetConfig>;

export type TextRevealPreset = keyof typeof PRESETS;

type PhoneFade = { delay: number; opacity?: number };

type TextRevealProps = {
  text: string;
  preset: TextRevealPreset;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  phoneFade?: PhoneFade;
  restOpacity?: number;
};

const LONG_WORD = 12;
const LINE_TOLERANCE_PX = 2;

const HIDDEN = { opacity: 0.001, filter: "blur(5px)", transform: "translateY(10px)" };
const SHOWN = { opacity: 1, filter: "blur(0px)", transform: "translateY(0px)" };

function finalizeTokens(tokens: HTMLElement[]) {
  for (const token of tokens) {
    token.style.opacity = "1";
    token.style.filter = "none";
    token.style.transform = "none";
  }
}

function groupByLine(tokens: HTMLElement[]) {
  const lines: HTMLElement[][] = [];
  let top = Number.NEGATIVE_INFINITY;
  for (const token of tokens) {
    if (Math.abs(token.offsetTop - top) > LINE_TOLERANCE_PX) {
      lines.push([]);
      top = token.offsetTop;
    }
    lines[lines.length - 1].push(token);
  }
  return lines;
}

function renderTokens(text: string, split: Split) {
  const words = text.split(" ");
  return words.map((word, i) => {
    const space = i > 0 ? " " : null;
    if (split === "word") {
      return (
        <span key={i}>
          {space}
          <span className="arche-tok">{word}</span>
        </span>
      );
    }
    return (
      <span key={i}>
        {space}
        <span aria-hidden style={word.length <= LONG_WORD ? { whiteSpace: "nowrap" } : undefined}>
          {Array.from(word).map((char, j) => (
            <span key={j} className="arche-tok">
              {char}
            </span>
          ))}
        </span>
      </span>
    );
  });
}

export function TextReveal({
  text,
  preset,
  as: Tag = "p",
  className = "",
  style,
  phoneFade,
  restOpacity = 1,
}: TextRevealProps) {
  const ref = useRef<HTMLElement>(null);
  const config: PresetConfig = PRESETS[preset];
  const phoneDelay = phoneFade?.delay;
  const phoneOpacity = phoneFade?.opacity ?? restOpacity;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tokens = Array.from(el.querySelectorAll<HTMLElement>(".arche-tok"));
    const controls: AnimationPlaybackControls[] = [];
    const phoneQuery = window.matchMedia(PHONE_QUERY);
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    let stopView: (() => void) | undefined;

    const settle = () => {
      stopView?.();
      controls.forEach((c) => c.complete());
      finalizeTokens(tokens);
      el.style.opacity = String(restOpacity);
    };

    if (phoneDelay !== undefined && phoneQuery.matches) {
      finalizeTokens(tokens);
      controls.push(animate(el, { opacity: [0.001, phoneOpacity] }, { ...LOAD_FADE, delay: phoneDelay }));
    } else {
      if (phoneDelay !== undefined) el.style.opacity = String(restOpacity);
      const play = () => {
        const groups = config.split === "line" ? groupByLine(tokens) : tokens.map((t) => [t]);
        const keyframes = reduced
          ? { opacity: [HIDDEN.opacity, SHOWN.opacity] }
          : {
              opacity: [HIDDEN.opacity, SHOWN.opacity],
              filter: [HIDDEN.filter, SHOWN.filter],
              transform: [HIDDEN.transform, SHOWN.transform],
            };
        groups.forEach((group, i) => {
          const control = animate(group, keyframes, {
            ...config.transition,
            delay: config.start + WORD_STAGGER * i,
          });
          control.finished.then(() => finalizeTokens(group), () => undefined);
          controls.push(control);
        });
      };
      if (config.trigger === "mount") {
        play();
      } else {
        stopView = inView(
          el,
          () => {
            stopView?.();
            play();
          },
          { amount: config.amount },
        );
      }
    }

    const onBreakpoint = () => settle();
    phoneQuery.addEventListener("change", onBreakpoint);
    return () => {
      phoneQuery.removeEventListener("change", onBreakpoint);
      stopView?.();
      controls.forEach((c) => c.stop());
    };
  }, [config, phoneDelay, phoneOpacity, restOpacity]);

  return (
    <Tag
      ref={ref}
      className={`${className} ${phoneFade ? "arche-phonefade" : ""}`}
      style={style}
      aria-label={config.split === "line" ? text : undefined}
    >
      {renderTokens(text, config.split)}
    </Tag>
  );
}
