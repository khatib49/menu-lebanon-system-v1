import type { Metadata } from "next";
import { StartScreen } from "@/features/demo/start-screen";

export const metadata: Metadata = { title: "Tawla demo", robots: { index: false } };

/** The link to share: gives each visitor a demo of their own, then shows its tour. */
export default function DemoStartPage() {
  return <StartScreen />;
}
