"use client";

import { use, useState } from "react";
import { Camera, CheckCircle2, MessageCircle } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card } from "@/components/ui";
import { upload } from "@/lib/api-client";
import { guestName } from "@/features/guest/device";
import type { PublicEntity } from "@/lib/types";
import { Field, SubmitRow, VenueShell, fieldClass } from "./venue-shell";

/** A pharmacy customer sends a photo of a prescription; the pharmacist confirms on WhatsApp. */
export function PrescriptionScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t } = useLocale();
  return (
    <VenueShell slug={slug} title={t("prescriptionTitle")}>
      {(entity) => (entity.options.prescriptions ? <PrescriptionForm entity={entity} /> : <p className="px-8 py-20 text-center text-muted">{t("serviceNotOffered")}</p>)}
    </VenueShell>
  );
}

function PrescriptionForm({ entity }: { entity: PublicEntity }) {
  const { t } = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const choose = (chosen: File | null) => {
    if (preview) {
      URL.revokeObjectURL(preview);
    }
    setFile(chosen);
    setPreview(chosen ? URL.createObjectURL(chosen) : null);
  };
  const [name, setName] = useState(() => guestName.get());
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!file) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("name", name);
      form.set("phone", phone);
      form.set("note", note);
      await upload(`/api/restaurants/${entity.slug}/prescriptions`, form);
      guestName.set(name);
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Card className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-12 text-cedar" />
        <p className="font-display text-xl font-bold">{t("prescriptionSent")}</p>
        <p className="text-sm text-muted">{t("prescriptionSentHint")}</p>
        {entity.options.whatsapp ? (
          <a href={`https://wa.me/${entity.options.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-sand bg-white px-4 py-3 font-semibold">
            <MessageCircle className="size-5" />
            {t("chatOnWhatsapp")}
          </a>
        ) : null}
        <Button variant="secondary" className="w-full" onClick={() => { setSent(false);
            choose(null);
            setNote(""); }}>
          {t("sendAnother")}
        </Button>
      </Card>
    );
  }

  return (
    <>
      <p className="text-sm text-muted">{t("prescriptionIntro")}</p>
      <Card className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-sand bg-white p-6 text-center">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="max-h-56 rounded-2xl object-contain" />
          ) : (
            <Camera className="size-10 text-muted" />
          )}
          <span className="text-sm font-semibold">{file ? t("changePhoto") : t("takePrescriptionPhoto")}</span>
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t("takePrescriptionPhoto")} onChange={(event) => choose(event.target.files?.[0] ?? null)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("yourName")}>
            <input value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
          </Field>
          <Field label={t("phone")}>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" placeholder="03 123 456" dir="ltr" className={fieldClass} />
          </Field>
        </div>
        <Field label={t("note")}>
          <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} placeholder={t("prescriptionNotePlaceholder")} className={fieldClass} />
        </Field>
        <SubmitRow busy={busy} disabled={!file || !name.trim() || !phone.trim()} label={t("sendPrescription")} error={error} onClick={send} />
        <p className="text-center text-xs text-muted">{t("prescriptionPrivacy")}</p>
      </Card>
    </>
  );
}
