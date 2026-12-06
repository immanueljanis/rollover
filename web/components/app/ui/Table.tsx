import type { ComponentProps } from "react";

const TABLE =
  "arche-mono w-full whitespace-nowrap text-left text-[13px] leading-[18px] app-num tracking-normal [&_th]:px-[10px] [&_td]:px-[10px] [&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0 [&_th]:pb-[10px] [&_th]:text-[11px] [&_th]:font-medium [&_th]:uppercase [&_th]:tracking-[0.06em] [&_th]:text-app-faint [&_td]:py-[11px] [&_tbody_tr]:border-t [&_tbody_tr]:border-dashed [&_tbody_tr]:border-arche-line";

export function Table({ className = "", ...rest }: ComponentProps<"table">) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className={`${TABLE} ${className}`} {...rest} />
    </div>
  );
}
