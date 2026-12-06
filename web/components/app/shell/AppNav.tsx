import Link from "next/link";
import { Suspense } from "react";
import { ConnectButton } from "@/components/app/wallet/ConnectButton";
import { RolloverMark } from "@/components/arche/primitives/Logo";
import { EpochPill } from "./EpochPill";
import { NavLinks, NavLinksFallback } from "./NavLinks";

export function AppNav() {
  return (
    <header className="sticky top-0 z-40 w-full bg-arche-bg/90 backdrop-blur-[6px]">
      <div className="arche-rails mx-auto flex min-h-[68px] w-full max-w-[1440px] flex-wrap items-center gap-x-[20px] gap-y-[8px] border-b border-dashed border-arche-line px-[30px] py-[12px] phone:px-[15px]">
        <Link href="/" className="arche-logo app-focus inline-flex shrink-0 items-center gap-[8px] text-[22px]! text-black" aria-label="Rollover home">
          <RolloverMark className="h-[22px] w-[22px]" />
          <span>ROLLOVER</span>
        </Link>
        <nav aria-label="App" className="order-3 w-full min-w-0 lg:order-none lg:w-auto">
          <Suspense fallback={<NavLinksFallback />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-[10px]">
          <EpochPill />
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
