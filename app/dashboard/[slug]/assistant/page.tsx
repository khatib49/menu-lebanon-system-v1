import { FeatureGate } from "@/features/dashboard/dashboard-shell";
import { OwnerAssistant } from "@/features/dashboard/owner-assistant";

export default function DashboardAssistantPage() {
  return (
    <FeatureGate feature="ai_business_assistant">
      <OwnerAssistant />
    </FeatureGate>
  );
}
