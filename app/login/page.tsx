import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/login-screen";

export default function OwnerLoginPage() {
  return (
    <Suspense>
      <LoginScreen mode="owner" />
    </Suspense>
  );
}
