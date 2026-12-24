import { Suspense } from "react";
import type { Metadata } from "next";
import { StaffApp } from "@/features/staff/staff-app";

export const metadata: Metadata = { title: "Tawla", robots: { index: false } };

/** The screen of a signed-in waiter or kitchen. */
export default function StaffPage({ params }: PageProps<"/staff/[slug]">) {
  return (
    <Suspense>
      <StaffApp params={params} />
    </Suspense>
  );
}
