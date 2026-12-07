import { FeatureGate } from "@/features/dashboard/dashboard-shell";
import { OrdersBoard } from "@/features/dashboard/orders-board";

export default function DashboardOrdersPage() {
  return (
    <FeatureGate feature="ordering">
      <OrdersBoard />
    </FeatureGate>
  );
}
