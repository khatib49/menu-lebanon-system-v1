import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/login-screen";

export default function AdminLoginPage() {
  return (
    <Suspense>
      <LoginScreen mode="super" />
    </Suspense>
  );
}
