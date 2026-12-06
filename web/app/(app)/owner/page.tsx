import type { Metadata } from "next";
import { OwnerConsole } from "@/components/app/owner/OwnerConsole";
import { PageHead } from "@/components/app/wallet/PageHead";

export const metadata: Metadata = {
  title: "Owner console · Rollover",
  description: "Your rCAP balance and its value in CAP, your capacity allowance per epoch, deposit and redeem, and free owner chat.",
};

export default function OwnerPage() {
  return (
    <>
      <PageHead eyebrow="Owner console" title="Your capacity, rolled over into yield.">
        Owners deposit CAP and hold rCAP. The agent reserves your forecast use every epoch and sells the rest; the revenue compounds back into
        CAP. Chat here for free within your share.
      </PageHead>
      <OwnerConsole />
    </>
  );
}
