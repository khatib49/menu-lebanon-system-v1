import { Suspense } from "react";
import { PlayScreen } from "@/features/games/play-screen";

export default function PlayPage({ params, searchParams }: PageProps<"/r/[slug]/play">) {
  return (
    <Suspense>
      <PlayScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}
