import type { Birthday, Customer, LocalizedText, MessageKind, Restaurant, Voucher, VoucherKind } from "./types";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Letters and digits that cannot be confused when read aloud or typed (no 0/O, 1/I/L). */
const codeAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function randomCode(length: number, random: () => number = Math.random): string {
  let code = "";
  for (let index = 0; index < length; index++) {
    code += codeAlphabet[Math.floor(random() * codeAlphabet.length)];
  }
  return code;
}

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Turns what a guest types into an international number. Lebanese numbers can be
 * typed as 03 123 456, 70123456, 961 70 123 456 or +961…; other countries need "+".
 * Returns null when it does not look like a phone number.
 */
export function normalizePhone(input: string): string | null {
  // Arabic keyboards can type ٧٠١٢٣٤٥٦.
  const trimmed = input.trim().replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
    const international = trimmed.startsWith("00") ? digits.slice(2) : digits;
    if (international.startsWith("961")) {
      return normalizePhone(international.slice(3));
    }
    return international.length >= 8 && international.length <= 15 ? `+${international}` : null;
  }
  let local = digits.startsWith("961") && digits.length > 9 ? digits.slice(3) : digits;
  local = local.replace(/^0/, "");
  // Lebanese mobiles: 3xxxxxx, or 70/71/76/78/79/81 + 6 digits. Landlines: 1/4/5/6/7/8/9 + 6 digits.
  if (/^3\d{6}$/.test(local) || /^(7[016789]|81)\d{6}$/.test(local) || /^[14-9]\d{6}$/.test(local)) {
    return `+961${local}`;
  }
  return null;
}

export function isValidBirthday(birthday: Birthday): boolean {
  const { month, day } = birthday;
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) {
    return false;
  }
  // 2024 is a leap year, so 29 February is accepted.
  return day <= new Date(2024, month, 0).getDate();
}

/** The birthday nearest to `now` (this year, or last/next year around New Year). */
export function nearestBirthday(birthday: Birthday, now: Date): Date {
  const candidates = [-1, 0, 1].map((offset) => {
    const year = now.getFullYear() + offset;
    // 29 February falls on 28 February in non-leap years.
    const lastDay = new Date(year, birthday.month, 0).getDate();
    return new Date(year, birthday.month - 1, Math.min(birthday.day, lastDay));
  });
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate.getTime() - now.getTime()) < Math.abs(best.getTime() - now.getTime()) ? candidate : best,
  );
}

export function startOfDay(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

export function endOfDay(date: Date): Date {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export const voucherLabels: Record<VoucherKind, LocalizedText> = {
  welcome: { ar: "مقبّلات مجانية", en: "Free appetizer" },
  birthday: { ar: "حلوى مجانية لعيد ميلادك", en: "Free birthday dessert" },
  friend: { ar: "خصم صديق", en: "Friend discount" },
  friend_thanks: { ar: "خصم لأنك جبت صديق", en: "Thanks for bringing a friend" },
  stamp: { ar: "هدية بطاقة الأختام", en: "Stamp card reward" },
};

/** The discount a code gives: a free dish from some categories, or a percentage. */
export function voucherReward(
  kind: VoucherKind,
  restaurant: Restaurant,
): { type: "free_item"; categoryIds: string[] } | { type: "percent"; percent: number } {
  if (kind === "welcome") {
    return { type: "free_item", categoryIds: restaurant.rewards.appetizerCategoryIds };
  }
  if (kind === "birthday") {
    return { type: "free_item", categoryIds: restaurant.rewards.dessertCategoryIds };
  }
  if (kind === "stamp") {
    const categoryIds = restaurant.options.stampCard.categoryIds;
    return { type: "free_item", categoryIds: categoryIds.length ? categoryIds : restaurant.categories.map((category) => category.id) };
  }
  return { type: "percent", percent: restaurant.rewards.friendPercent };
}

function formatDay(iso: string, locale: "ar" | "en"): string {
  return new Date(iso).toLocaleDateString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { day: "numeric", month: "long" });
}

/** WhatsApp / SMS text for each reminder, in the customer's language. */
export function messageBody(
  kind: MessageKind,
  customer: Customer,
  voucher: Voucher | undefined,
  restaurant: Restaurant,
): string {
  const locale = customer.locale;
  const name = firstName(customer.name);
  const place = restaurant.name[locale];
  const code = voucher?.code ?? "";
  const until = voucher ? formatDay(voucher.expiresAt, locale) : "";
  const percent = restaurant.rewards.friendPercent;
  const ar: Record<MessageKind, string> = {
    welcome: `أهلا ${name}! شكرا لزيارتك ${place}. المقبّلات عنّا بزيارتك الجاية 🎁 الكود: ${code} — صالح لغاية ${until}.`,
    extension: `${name}، اشتقنالك! كود المقبّلات المجانية خلص، بس عطيناك أسبوع زيادة 🎁 الكود: ${code} — صالح لغاية ${until}.`,
    birthday: `عيد ميلاد سعيد ${name}! 🎂 من ${place}: حلوى مجانية بأي زيارة لغاية ${until}. الكود: ${code}.`,
    birthday_extension: `${name}، لسّا بدنا نحتفل فيك! 🎂 مدّدنا هدية عيد ميلادك (حلوى مجانية) لغاية ${until}. الكود: ${code}.`,
    friend_thanks: `شكرا ${name} لأنك جبت صديق على ${place}! إلك خصم ${percent}% بزيارتك الجاية. الكود: ${code} — صالح لغاية ${until}.`,
    stamp: `مبروك ${name}! كمّلت بطاقة الأختام بـ${place} 🎉 الهدية علينا. الكود: ${code} — صالح لغاية ${until}.`,
    back_in_stock: `${name}، الشي يلي طلبته رجع متوفّر بـ${place}.`,
    gift: `${name}، وصلتك هدية من ${place} 🎁 الكود: ${code}.`,
  };
  const en: Record<MessageKind, string> = {
    welcome: `Hi ${name}! Thanks for visiting ${place}. Your next appetizer is on us 🎁 Code: ${code}, valid until ${until}.`,
    extension: `${name}, we miss you! Your free appetizer code ran out, so we're giving you an extra week 🎁 Code: ${code}, valid until ${until}.`,
    birthday: `Happy birthday ${name}! 🎂 ${place} invites you to a free dessert on any visit until ${until}. Code: ${code}.`,
    birthday_extension: `${name}, we still want to celebrate you! 🎂 Your free birthday dessert is extended until ${until}. Code: ${code}.`,
    friend_thanks: `Thanks for bringing a friend to ${place}, ${name}! Enjoy ${percent}% off your next visit. Code: ${code}, valid until ${until}.`,
    stamp: `Congrats ${name}! Your stamp card at ${place} is full 🎉 The reward is on us. Code: ${code}, valid until ${until}.`,
    back_in_stock: `${name}, what you asked for is back in stock at ${place}.`,
    gift: `${name}, you received a gift from ${place} 🎁 Code: ${code}.`,
  };
  return (locale === "ar" ? ar : en)[kind];
}

/** Click-to-chat link that opens WhatsApp with the message ready to send. */
export function whatsappLink(phone: string, body: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(body)}`;
}
