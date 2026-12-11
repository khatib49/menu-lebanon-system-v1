import { ImageResponse } from "next/og";
import { getPlatform, getRestaurant } from "@/lib/store";

export const alt = "Menu on Tawla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The preview shown when the menu link is shared on Instagram, WhatsApp or Facebook: brand colours and name. */
export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entity = getPlatform().venues.has(slug) ? getRestaurant(slug) : null;
  const primary = entity?.brand.primary ?? "#1f6f4a";
  const accent = entity?.brand.accent ?? "#d9a441";
  // The built-in font has Latin letters only, so the preview uses the English name.
  const name = entity?.name.en ?? "Tawla";
  const tagline = entity?.tagline.en ?? "Scan, order and pay";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: primary, color: "white", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, opacity: 0.9 }}>
          <div style={{ width: 22, height: 22, borderRadius: 11, background: accent }} />
          Tawla
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.05 }}>{name}</div>
          <div style={{ fontSize: 40, opacity: 0.88 }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", gap: 18, fontSize: 32 }}>
          {["Menu", "Dine-in", "Takeaway", "USD · LBP"].map((label) => (
            <div key={label} style={{ display: "flex", background: "rgba(255,255,255,0.16)", borderRadius: 999, padding: "12px 28px" }}>
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
