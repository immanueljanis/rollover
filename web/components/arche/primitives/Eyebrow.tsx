import { PhoneOnlyFade } from "./PhoneOnlyFade";
import { Cross } from "./Square";
import { TextReveal } from "./TextReveal";

type EyebrowProps = {
  text: string;
  tone?: "accent" | "white";
  mode?: "reveal" | "static";
  phoneFade?: boolean;
  className?: string;
  textClassName?: string;
};

const PHONE_FADE = { delay: 0.6 };

export function Eyebrow({ text, tone = "accent", mode = "reveal", phoneFade = true, className = "", textClassName = "" }: EyebrowProps) {
  const textClass = `arche-eyebrow ${tone === "white" ? "text-white" : "text-black"} ${textClassName}`;
  return (
    <div className={`flex items-center gap-[8px] phone:gap-[4px] ${className}`} data-arche="Eyebrow">
      <Cross tone={tone} />
      {mode === "reveal" ? (
        <TextReveal text={text} preset="eyebrow" className={textClass} phoneFade={phoneFade ? PHONE_FADE : undefined} />
      ) : phoneFade ? (
        <PhoneOnlyFade text={text} className={textClass} />
      ) : (
        <p className={textClass}>{text}</p>
      )}
    </div>
  );
}
