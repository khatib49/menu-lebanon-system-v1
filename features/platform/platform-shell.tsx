"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LanguageToggle, Logo, cn } from "@/components/ui";

/** Frame of the platform-wide guest pages (discover, wallet, sign-up). */
export function PlatformShell({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto flex min-h-dvh w-full flex-col px-4 py-5", wide ? "max-w-3xl" : "max-w-md")}>
      <header className="flex items-center justify-between">
        <Link href="/">
          <Logo className="text-lg" />
        </Link>
        <LanguageToggle />
      </header>
      <div className="mb-4 mt-6">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      <main className="flex flex-1 flex-col gap-4 pb-10">{children}</main>
    </div>
  );
}
