import { Suspense } from "react";
import { GiftScreen } from "@/features/venue/gift-screen";

export default function GiftPage({ params }: PageProps<"/r/[slug]/gift">) {
  return (
    <Suspense>
      <GiftScreen params={params} />
    </Suspense>
  );
}
