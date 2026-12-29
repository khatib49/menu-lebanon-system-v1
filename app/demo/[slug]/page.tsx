import { Suspense } from "react";
import type { Metadata } from "next";
import { TourScreen } from "@/features/demo/tour-screen";

export const metadata: Metadata = { title: "Tawla demo", robots: { index: false } };

/** The tour of one visitor's copy. Opening the same link on a phone and a laptop shows the same tables and orders. */
export default function DemoTourPage({ params }: PageProps<"/demo/[slug]">) {
  return (
    <Suspense>
      <TourScreen params={params} />
    </Suspense>
  );
}
