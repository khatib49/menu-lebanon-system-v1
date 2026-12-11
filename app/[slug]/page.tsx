import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { LinkMenuScreen } from "@/features/link-menu/link-menu-screen";
import { getPlatform, publicEntity } from "@/lib/store";
import type { PublicEntity } from "@/lib/types";

/** The business, or null when the link is wrong. */
function findEntity(slug: string): PublicEntity | null {
  return getPlatform().venues.has(slug) ? publicEntity(slug) : null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // The plan check reads the current time, so it has to run per request (Cache Components).
  await io();
  const entity = findEntity(slug);
  if (!entity) {
    notFound();
  }
  const title = `${entity.name.en} · ${entity.name.ar}`;
  const description = `${entity.tagline.en} — Menu, dine-in and takeaway. ${entity.tagline.ar}`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "Tawla" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * Public menu link (tawla.app/<slug>) for Instagram and WhatsApp: no table QR code needed.
 * The page shell streams first (Cache Components), so a wrong link shows the not-found page with
 * a `noindex` tag rather than an HTTP 404.
 */
export default function LinkMenuPage({ params }: PageProps<"/[slug]">) {
  return (
    <Suspense>
      <LinkMenu params={params} />
    </Suspense>
  );
}

async function LinkMenu({ params }: { params: PageProps<"/[slug]">["params"] }) {
  const { slug } = await params;
  await io();
  const entity = findEntity(slug);
  if (!entity) {
    notFound();
  }
  return <LinkMenuScreen slug={slug} initial={entity} />;
}
