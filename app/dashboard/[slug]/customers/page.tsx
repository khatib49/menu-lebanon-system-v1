import { FeatureGate } from "@/features/dashboard/dashboard-shell";
import { CustomersScreen } from "@/features/dashboard/customers-screen";

export default function DashboardCustomersPage() {
  return (
    <FeatureGate feature="rewards">
      <CustomersScreen />
    </FeatureGate>
  );
}
