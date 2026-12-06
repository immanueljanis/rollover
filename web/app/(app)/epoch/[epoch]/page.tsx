import type { Metadata } from "next";
import { Suspense } from "react";
import { EpochView } from "@/components/app/dashboard/EpochView";
import { Loading } from "@/components/app/ui/EmptyState";

export const metadata: Metadata = {
  title: "Epoch · Rollover",
  description: "One Rollover epoch: forecast vs actual, reserve, sales, expiry, revenue and the on-chain window.",
};

export default function EpochPage({ params }: { params: Promise<{ epoch: string }> }) {
  return (
    <Suspense fallback={<Loading label="Opening the epoch…" />}>
      {params.then(({ epoch }) => (
        <EpochView epoch={epoch} />
      ))}
    </Suspense>
  );
}
