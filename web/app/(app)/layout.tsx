import type { ReactNode } from "react";
import { AppFooter } from "@/components/app/shell/AppFooter";
import { AppNav } from "@/components/app/shell/AppNav";
import { Providers } from "@/components/app/wallet/Providers";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <div className="flex min-h-dvh flex-col bg-arche-bg text-black">
        <AppNav />
        <main className="arche-rails mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-[30px] pt-[40px] pb-[80px] phone:px-[15px] phone:pt-[24px]">
          {children}
        </main>
        <AppFooter />
      </div>
    </Providers>
  );
}
