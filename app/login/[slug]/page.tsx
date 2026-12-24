import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { StaffLoginScreen } from "@/features/staff/staff-login-screen";
import { getPlatform, publicEntity } from "@/lib/store";

export const metadata: Metadata = { title: "Staff sign-in · Tawla", robots: { index: false } };

/** Sign-in of a business's waiters and kitchen: the link the owner sends them. */
export default function StaffLoginPage({ params }: PageProps<"/login/[slug]">) {
  return (
    <Suspense>
      <StaffLogin params={params} />
    </Suspense>
  );
}

async function StaffLogin({ params }: { params: PageProps<"/login/[slug]">["params"] }) {
  const { slug } = await params;
  // The plan check behind publicEntity reads the current time, so it has to run per request (Cache Components).
  await io();
  if (!getPlatform().venues.has(slug)) {
    notFound();
  }
  const { name, brand } = publicEntity(slug);
  return <StaffLoginScreen slug={slug} place={name} logo={brand.logo} />;
}
