import { Suspense } from "react";
import { DashboardShell } from "@/features/dashboard/dashboard-shell";

export default function DashboardLayout({ children, params }: LayoutProps<"/dashboard/[slug]">) {
  return (
    <Suspense>
      <DashboardShell params={params}>{children}</DashboardShell>
    </Suspense>
  );
}
