export const EASE_FRAMER = [0.44, 0, 0.56, 1] as const;
export const EASE_TEXT_IN = [0.12, 0.23, 0.17, 0.98] as const;
export const EASE_OVERSHOOT_FADE = [0.46, -0.63, 0.02, 1.97] as const;

export const TWEEN_TEXT = { duration: 0.5, ease: EASE_TEXT_IN } as const;
export const SPRING_TEXT = { type: "spring", bounce: 0.2, duration: 2 } as const;
export const SPRING_REVEAL = { type: "spring", stiffness: 300, damping: 64, mass: 1 } as const;
export const SPRING_UI = { type: "spring", bounce: 0.2, duration: 0.4 } as const;
export const SPRING_UI_06 = { type: "spring", bounce: 0.2, duration: 0.6 } as const;
export const SPRING_ACCORDION = { type: "spring", stiffness: 400, damping: 40, mass: 1 } as const;
export const SPRING_FADE = { type: "spring", bounce: 0, duration: 0.6 } as const;

export const LOAD_FADE = { duration: 0.4, ease: EASE_FRAMER } as const;
export const OVERSHOOT_FADE = { duration: 1.5, ease: EASE_OVERSHOOT_FADE, delay: 0.6 } as const;

export const WORD_STAGGER = 0.05;
export const PHONE_QUERY = "(max-width: 809.98px)";
export const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
