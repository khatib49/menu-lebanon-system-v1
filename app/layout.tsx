import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { LocaleProvider } from "@/components/locale-provider";
import { DemoFrame } from "@/features/demo/demo-frame";
import "./globals.css";

export const metadata: Metadata = {
  // Absolute links for share previews (the menu link's Open Graph image). Set it to the real domain in production;
  // on Render the service's own onrender.com address is used when it is not set.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000"),
  title: "Tawla · Scan, order & pay at the table",
  description: "QR menu, ordering, bill splitting, tipping and payments for restaurants in Lebanon.",
};

export const viewport: Viewport = {
  themeColor: "#1f6f4a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full font-sans">
        <LocaleProvider>
          <Suspense>
            <DemoFrame />
          </Suspense>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
