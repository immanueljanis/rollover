type SquareProps = {
  tone?: "accent" | "white";
  className?: string;
};

const CORNERS = ["-left-[2px] -top-[2px]", "-right-[2px] -top-[2px]", "-left-[2px] -bottom-[2px]", "-right-[2px] -bottom-[2px]"];

export function Square({ tone = "accent", className = "" }: SquareProps) {
  return (
    <span aria-hidden className={`arche-sq ${className}`} data-tone={tone === "white" ? "white" : undefined}>
      {CORNERS.map((corner) => (
        <span key={corner} className={`arche-x ${corner}`} />
      ))}
    </span>
  );
}

export function Cross({ tone = "accent", className = "" }: SquareProps) {
  return (
    <span
      aria-hidden
      className={`arche-x relative! shrink-0 ${className}`}
      data-tone={tone === "white" ? "white" : undefined}
    />
  );
}
