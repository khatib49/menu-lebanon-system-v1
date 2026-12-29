"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button, Logo } from "@/components/ui";
import { api } from "@/lib/api-client";
import { isDemoSlug } from "@/lib/demo-slug";

const storageKey = "tawla:demo";

/** The copy this browser started before, so coming back to `/demo` continues it. */
function rememberedCopy(): string | null {
  try {
    const slug = window.localStorage.getItem(storageKey);
    return slug && isDemoSlug(slug) ? slug : null;
  } catch {
    return null;
  }
}

export function rememberCopy(slug: string): void {
  try {
    window.localStorage.setItem(storageKey, slug);
  } catch {
    // Private mode: the link itself still works.
  }
}

export const newCopy = (): Promise<string> => api<{ slug: string }>("/api/demo", { method: "POST" }).then(({ slug }) => slug);

/** `/demo`: gives the visitor a copy and goes to its tour. */
export function StartScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    const known = rememberedCopy();
    // A copy from before the server's signing key changed no longer exists: then a new one is made.
    const works = known ? await api(`/api/restaurants/${known}`).then(() => true, () => false) : false;
    router.replace(`/demo/${works ? known : await newCopy()}`);
  }, [router]);

  // Once per visit, also when React runs effects twice in development.
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      start().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong")));
    }
  }, [start, t]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo className="text-lg" />
      <p role="status" className="text-muted">
        {error ?? t("demoPreparing")}
      </p>
      {error ? (
        <Button
          onClick={() => {
            setError(null);
            start().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong")));
          }}
        >
          {t("demoStart")}
        </Button>
      ) : null}
    </main>
  );
}
