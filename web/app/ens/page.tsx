import type { Metadata } from "next";
import { Footer } from "@/components/arche/Footer";
import { Navbar } from "@/components/arche/Navbar";
import { SmoothScroll } from "@/components/arche/SmoothScroll";
import { EnsDiscovery } from "@/components/ens/EnsDiscovery";

export const metadata: Metadata = {
  title: "ENS discovery · Rollover",
  description: "vault.rollover.eth resolved live on Sepolia: the vault address, its text records, the gateway, and the agents' primary names.",
};

export default function EnsPage() {
  return (
    <div className="mx-auto flex w-[1440px] flex-col tablet:w-[810px] phone:w-[390px]">
      <SmoothScroll />
      <Navbar anchorBase="/" />
      <main className="arche-rails relative flex w-full flex-col">
        <EnsDiscovery />
      </main>
      <Footer anchorBase="/" />
    </div>
  );
}
