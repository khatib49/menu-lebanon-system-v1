"use client";

import { useState, type ReactNode } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui";

/** A button that runs one action: it spins until the screen is up to date, and says so when it didn't work. */
export function ActButton({
  run,
  children,
  variant,
  className,
}: {
  run: () => Promise<void>;
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const press = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await run();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className={className}>
      <Button variant={variant} loading={busy} onClick={() => void press()} className="min-h-12 w-full">
        {children}
      </Button>
      {failed ? (
        <span role="alert" className="mt-1 block text-xs text-terracotta">
          {t("somethingWrong")}
        </span>
      ) : null}
    </span>
  );
}
