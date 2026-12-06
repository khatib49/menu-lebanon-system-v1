import { Suspense } from "react";
import { JoinScreen } from "@/features/guest/join-screen";

/** Landing page of a "bring a friend" invite link: /r/<slug>/join?ref=<invite code>. */
export default function JoinPage({ params, searchParams }: PageProps<"/r/[slug]/join">) {
  return (
    <Suspense>
      <JoinScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}
