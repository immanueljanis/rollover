import type { Metadata } from "next";
import { AgentView } from "@/components/app/dashboard/AgentView";

export const metadata: Metadata = {
  title: "Agent · Rollover",
  description: "Timeline of the Rollover planning agent: windows opened, compounds, settled batches, dropped payments and vault rejections.",
};

export default function AgentPage() {
  return <AgentView />;
}
