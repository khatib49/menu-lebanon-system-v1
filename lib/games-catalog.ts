import type { GameId, LocalizedText } from "./types";

/** The "while you wait" mini games: Tawla's own small games in classic genres (safe to use in the browser). */
export const games: Array<{ id: GameId; emoji: string; name: LocalizedText; how: LocalizedText }> = [
  {
    id: "falafel-hop",
    emoji: "🧆",
    name: { ar: "قفزة الفلافل", en: "Falafel Hop" },
    how: { ar: "اضغط ليطير الفلافل بين أعمدة الأرز.", en: "Tap to fly the falafel through the cedar gaps." },
  },
  {
    id: "olive-trail",
    emoji: "🫒",
    name: { ar: "درب الزيتون", en: "Olive Trail" },
    how: { ar: "اسحب أو استعمل الأسهم. اجمع الزيتون ولا تصطدم بنفسك.", en: "Swipe or use the arrows. Collect olives, don't bite your own trail." },
  },
  {
    id: "souk-dash",
    emoji: "🏺",
    name: { ar: "ركضة السوق", en: "Souk Dash" },
    how: { ar: "اجمع حبات الفستق في أزقّة السوق وابتعد عن القطط.", en: "Collect the pistachios in the souk alleys and keep away from the cats." },
  },
  {
    id: "kaak-stack",
    emoji: "🥯",
    name: { ar: "برج الكعك", en: "Kaak Stack" },
    how: { ar: "اضغط لتضع كل كعكة فوق الأخرى. ما يخرج عن البرج يسقط.", en: "Tap to drop each kaak on the tower. What hangs over falls off." },
  },
];
