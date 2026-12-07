import { Suspense } from "react";
import { SignupScreen } from "@/features/platform/signup-screen";

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <Suspense>
      <SignupScreen searchParams={searchParams} />
    </Suspense>
  );
}
