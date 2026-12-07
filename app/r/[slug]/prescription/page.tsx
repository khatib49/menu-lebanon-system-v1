import { Suspense } from "react";
import { PrescriptionScreen } from "@/features/venue/prescription-screen";

export default function PrescriptionPage({ params }: PageProps<"/r/[slug]/prescription">) {
  return (
    <Suspense>
      <PrescriptionScreen params={params} />
    </Suspense>
  );
}
