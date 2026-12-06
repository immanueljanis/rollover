"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cross } from "@/components/arche/primitives/Square";

export const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", also: ["/epoch"] },
  { label: "Agent", href: "/agent", also: [] },
  { label: "Try as buyer", href: "/try", also: [] },
  { label: "Owner", href: "/owner", also: [] },
  { label: "ENS", href: "/ens", also: [] },
] as const;

const LINK = "arche-eyebrow flex h-[32px] shrink-0 items-center gap-[6px] whitespace-nowrap px-[8px] text-[13px]! transition-opacity duration-300";

function isActive(pathname: string, href: string, also: readonly string[]) {
  return [href, ...also].some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex min-w-0 items-center gap-[2px] overflow-x-auto">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href, item.also);
        return (
          <li key={item.href}>
            <Link href={item.href} aria-current={active ? "page" : undefined} className={`${LINK} app-focus ${active ? "text-black" : "text-black/55 hover:text-black"}`}>
              <Cross className={active ? "" : "opacity-0"} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinksFallback() {
  return (
    <ul className="flex min-w-0 items-center gap-[2px] overflow-x-auto">
      {NAV_ITEMS.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className={`${LINK} text-black/55`}>
            <Cross className="opacity-0" />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
