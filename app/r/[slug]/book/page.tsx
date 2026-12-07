import { Suspense } from "react";
import { BookScreen } from "@/features/venue/book-screen";

export default function BookPage({ params, searchParams }: PageProps<"/r/[slug]/book">) {
  return (
    <Suspense>
      <BookScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}
