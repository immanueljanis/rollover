import { useId } from "react";
import { parseUnits } from "viem";

export function parseAmount(input: string, decimals: number): bigint | null {
  const text = input.trim();
  if (!/^\d*\.?\d*$/.test(text) || text === "" || text === ".") return null;
  try {
    return parseUnits(text, decimals);
  } catch {
    return null;
  }
}

export function AmountField({
  label,
  unit,
  value,
  onChange,
  onMax,
  disabled,
  hint,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  onMax?: () => void;
  disabled?: boolean;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-[6px]">
      <label htmlFor={id} className="arche-mono text-[12px] leading-[18px] text-app-muted">
        {label}
      </label>
      <div className="flex items-stretch">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.0"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.replace(",", "."))}
          className="wl-field app-num min-w-0 flex-1 px-[12px] py-[10px] text-[18px] leading-[26px]"
        />
        <span className="arche-mono flex items-center border border-l-0 border-dashed border-arche-line px-[12px] text-[13px] text-app-muted">{unit}</span>
        {onMax && (
          <button
            type="button"
            onClick={onMax}
            disabled={disabled}
            className="wl-btn arche-mono cursor-pointer border border-l-0 border-dashed border-arche-line px-[12px] text-[12px] font-semibold text-arche-accent"
          >
            Max
          </button>
        )}
      </div>
      {hint && <p className="arche-mono text-[12px] leading-[18px] text-app-faint">{hint}</p>}
    </div>
  );
}
