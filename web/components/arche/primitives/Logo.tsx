import Link from "next/link";

export function Logo({ className = "", href = "#hero" }: { className?: string; href?: string }) {
  const classes = `flex w-[140px] shrink-0 items-center text-black ${className}`;
  const wordmark = <p className="arche-logo">Rollover</p>;
  return href.startsWith("/") ? (
    <Link href={href} aria-label="Rollover home" className={classes}>
      {wordmark}
    </Link>
  ) : (
    <a href={href} aria-label="Rollover home" className={classes}>
      {wordmark}
    </a>
  );
}
