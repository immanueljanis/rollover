import Link from "next/link";

type MenuLinkProps = { label: string; href: string; onClick?: () => void };

const LINK_CLASS = "arche-dim arche-eyebrow flex h-[24px] shrink-0 items-start whitespace-nowrap text-black";

export function MenuLink({ label, href, onClick }: MenuLinkProps) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} onClick={onClick} className={LINK_CLASS}>
        {label}
      </Link>
    );
  }
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      onClick={onClick}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      className={LINK_CLASS}
    >
      {label}
    </a>
  );
}
