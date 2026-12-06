import { Suspense } from "react";
import { GuestShell } from "@/features/guest/guest-shell";

export default function GuestLayout({ children, params }: LayoutProps<"/r/[slug]/t/[table]">) {
  return (
    <Suspense>
      <GuestShell params={params}>{children}</GuestShell>
    </Suspense>
  );
}
