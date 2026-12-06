import type { ReactNode } from "react";

export function EmptyState({
  title,
  children,
  tone = "neutral",
  action,
  className = "",
}: {
  title: ReactNode;
  children?: ReactNode;
  tone?: "neutral" | "alert";
  action?: ReactNode;
  className?: string;
}) {
  const alert = tone === "alert";
  return (
    <div
      role={alert ? "alert" : undefined}
      className={`flex min-h-[160px] flex-1 flex-col items-center justify-center gap-[8px] border border-dashed px-[24px] py-[32px] text-center ${
        alert ? "border-app-alert/50 bg-app-alert/5" : "border-arche-line bg-app-wash"
      } ${className}`}
    >
      <p className={`font-serif text-[24px] leading-[26px] ${alert ? "text-app-alert" : "text-black"}`}>{title}</p>
      {children && <div className="arche-mono max-w-[48ch] text-[12px] leading-[18px] text-pretty text-app-muted">{children}</div>}
      {action && <div className="mt-[6px]">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-[14px] w-[120px]" }: { className?: string }) {
  return <span aria-hidden className={`app-skel ${className}`} />;
}

export function Loading({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div role="status" className={`flex min-h-[160px] flex-1 flex-col justify-center gap-[10px] ${className}`}>
      <Skeleton className="h-[12px] w-2/3" />
      <Skeleton className="h-[12px] w-1/2" />
      <Skeleton className="h-[12px] w-1/3" />
      <span className="arche-mono text-[12px] text-app-faint">{label}</span>
    </div>
  );
}
