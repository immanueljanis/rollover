import type { Metadata } from "next";
import { AdminConsole } from "@/components/app/admin/AdminConsole";
import { PageHead } from "@/components/app/wallet/PageHead";

export const metadata: Metadata = {
  title: "Admin · Rollover",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Vault controls.">
        Trigger the mined rejection demo and schedule the owners&apos; policy. Only the vault owner&apos;s wallet can use this page.
      </PageHead>
      <AdminConsole />
    </>
  );
}
