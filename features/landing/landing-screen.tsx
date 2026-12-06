"use client";

import Link from "next/link";
import { BookOpen, Divide, HandCoins, LayoutDashboard, QrCode, Star } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Logo } from "@/components/ui";

const demoSlug = "beit-beirut";

const copy = {
  ar: {
    title: "امسح، اطلب، قسّم وادفع من الطاولة",
    subtitle:
      "طاولة يعطي كل طاولة في مطعمك رمز QR. الزبون يفتح المنيو، يطلب، يقسّم الفاتورة مع أصحابه، يترك إكرامية ويدفع بدون انتظار.",
    tryGuest: "جرّب كزبون (طاولة ٣)",
    tryDashboard: "لوحة تحكم المطعم",
    features: [
      ["QR لكل طاولة", "رمز خاص بكل طاولة يفتح المنيو والفاتورة"],
      ["منيو رقمي", "عربي وإنكليزي، بالدولار والليرة"],
      ["تقسيم الفاتورة", "بالتساوي، حسب الأصناف أو بمبلغ مخصّص"],
      ["إكراميات", "نسب جاهزة أو مبلغ مخصّص للفريق"],
      ["تقييمات", "تقييم فوري بعد الدفع"],
      ["لوحة تحكم مباشرة", "الطاولات، الدفعات والإكراميات لحظة بلحظة"],
    ],
  },
  en: {
    title: "Scan, order, split and pay at the table",
    subtitle:
      "Tawla gives every table in your restaurant a QR code. Guests open the menu, order, split the bill with friends, tip and pay without waiting.",
    tryGuest: "Try it as a guest (table 3)",
    tryDashboard: "Restaurant dashboard",
    features: [
      ["QR per table", "A unique code that opens the menu and that table's bill"],
      ["Digital menu", "Arabic and English, in USD and LBP"],
      ["Bill splitting", "Equally, by item, or a custom amount"],
      ["Tips", "Preset percentages or a custom tip for the team"],
      ["Reviews", "Instant rating right after payment"],
      ["Live dashboard", "Tables, payments and tips in real time"],
    ],
  },
};

const icons = [QrCode, BookOpen, Divide, HandCoins, Star, LayoutDashboard];

export function LandingScreen() {
  const { locale } = useLocale();
  const text = copy[locale];

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <Logo className="text-lg" />
        <LanguageToggle />
      </header>

      <section className="py-16 text-center md:py-24">
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight md:text-5xl">{text.title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">{text.subtitle}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href={`/r/${demoSlug}/t/3`}
            className="rounded-2xl bg-cedar px-6 py-3.5 font-semibold text-white shadow-md hover:bg-cedar-dark"
          >
            {text.tryGuest}
          </Link>
          <Link
            href={`/dashboard/${demoSlug}`}
            className="rounded-2xl border border-sand bg-white px-6 py-3.5 font-semibold hover:bg-sand/50"
          >
            {text.tryDashboard}
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {text.features.map(([title, description], index) => {
          const Icon = icons[index];
          return (
            <div key={title} className="rounded-3xl border border-sand bg-white p-6">
              <span className="grid size-11 place-items-center rounded-2xl bg-cedar-soft text-cedar">
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 font-bold">{title}</h2>
              <p className="mt-1 text-sm text-muted">{description}</p>
            </div>
          );
        })}
      </section>

      <footer className="mt-auto pt-16 text-center text-xs text-muted">Tawla · Beirut</footer>
    </div>
  );
}
