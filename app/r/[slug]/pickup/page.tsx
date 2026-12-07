import { Suspense } from "react";
import { PickupScreen } from "@/features/venue/pickup-screen";

export default function PickupPage({ params, searchParams }: PageProps<"/r/[slug]/pickup">) {
  return (
    <Suspense>
      <PickupScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}
