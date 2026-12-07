import { FeatureGate } from "@/features/dashboard/dashboard-shell";
import { BookingsScreen } from "@/features/dashboard/bookings-screen";

export default function DashboardBookingsPage() {
  return (
    <FeatureGate feature="reservations">
      <BookingsScreen />
    </FeatureGate>
  );
}
