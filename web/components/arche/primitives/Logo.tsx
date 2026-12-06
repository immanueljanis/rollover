import Link from "next/link";

export function RolloverMark({ className = "h-[22px] w-[22px]" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="216 216 592 592"
      className={`shrink-0 ${className}`}
      fill="none"
    >
      <path
        d="M 786 266 L 696 266 L 696 306 L 623.91 378.09 A 212 212 0 1 1 553.42 331.44"
        stroke="currentColor"
        strokeWidth="60"
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <rect x="436" y="490" width="76" height="76" fill="#0700FF" />
    </svg>
  );
}

export function Logo({ className = "", href = "#hero" }: { className?: string; href?: string }) {
  const classes = `flex shrink-0 items-center gap-[8px] text-black ${className}`;
  const content = (
    <>
      <RolloverMark className="h-[22px] w-[22px]" />
      <p className="arche-logo">Rollover</p>
    </>
  );
  return href.startsWith("/") ? (
    <Link href={href} aria-label="Rollover home" className={classes}>
      {content}
    </Link>
  ) : (
    <a href={href} aria-label="Rollover home" className={classes}>
      {content}
    </a>
  );
}
