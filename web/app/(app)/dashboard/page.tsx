import type { Metadata } from "next";
import { DashboardView } from "@/components/app/dashboard/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard · Rollover",
  description: "Live Rollover vault: utilization gain, owner misses, the rCAP rate, the live quote, rejected agent actions and recent sales.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
