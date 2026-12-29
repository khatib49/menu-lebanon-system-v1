import { DEMO_BILL_TABLE, DEMO_TABLE } from "@/lib/demo-slug";
import type { LocalizedText } from "@/lib/types";

export type TeamRole = "waiter" | "kitchen" | "owner";
export type Side = "guest" | TeamRole;

export type DemoLink = { label: LocalizedText; href: string };

export type Step = {
  id: string;
  title: LocalizedText;
  text: LocalizedText;
  /** What it shows, in order. On a wide screen the first one of each kind opens beside the steps. */
  links: DemoLink[];
  /** The step switches this on or off instead of only opening a page. */
  toggle?: "whatsappOrders";
};

export type Chapter = { side: Side; title: LocalizedText; steps: Step[] };

const table = (slug: string, number = DEMO_TABLE) => `/r/${slug}/t/${number}`;

const label = {
  phone: { ar: "تلفون الزبون", en: "Guest's phone" },
  waiter: { ar: "الجرسون", en: "Waiter" },
  kitchen: { ar: "المطبخ", en: "Kitchen" },
  orders: { ar: "طلبات المحل", en: "Owner's orders" },
};

/** The tour, in the order to walk a restaurant owner through it. */
export function tourChapters(slug: string): Chapter[] {
  const waiter = { label: label.waiter, href: `/staff/${slug}?as=waiter` };
  const kitchen = { label: label.kitchen, href: `/staff/${slug}?as=kitchen` };
  const dashboard = `/dashboard/${slug}`;
  const orders = { label: label.orders, href: `${dashboard}/orders` };
  return [
    {
      side: "guest",
      title: { ar: "الزبون", en: "The guest" },
      steps: [
        {
          id: "scan",
          title: { ar: "بيمسح الرمز والمنيو بيفتح", en: "Scan, and the menu opens" },
          text: { ar: "بلا تطبيق وبلا تسجيل، عربي وإنكليزي، بالدولار والليرة.", en: "No app and no sign-up, in Arabic and English, in dollars and pounds." },
          links: [{ label: label.phone, href: table(slug) }],
        },
        {
          id: "order",
          title: { ar: "بيطلب من الطاولة", en: "Order from the table" },
          text: {
            ar: "اكبس + على كم طبق وابعت الطلب. بيبيّن بالمطبخ بثواني. فوق المنيو في \"طلبك المعتاد\" من زيارة سابقة.",
            en: "Tap + on a few dishes and send. It shows in the kitchen within seconds. \"Your usual\", from an earlier visit, is at the top of the menu.",
          },
          links: [{ label: label.phone, href: `${table(slug)}/menu` }, kitchen],
        },
        {
          id: "3d",
          title: { ar: "بيشوف الطبق 3D", en: "See a dish in 3D" },
          text: { ar: "اكبس 3D وبرم البرغر. عالتلفون فيك تحطو على طاولتك.", en: "Tap 3D and turn the burger. On a phone you can place it on your own table." },
          links: [{ label: label.phone, href: `${table(slug)}/menu?item=franchise` }],
        },
        {
          id: "group",
          title: { ar: "الطاولة بتطلب سوا", en: "The table orders together" },
          text: {
            ar: "افتح نفس الطاولة على تلفون تاني: كل واحد بيضيف طلبو على طلب واحد للطاولة. وفي فلتر للحساسية واقتراح حسب الميزانية.",
            en: "Open the same table on a second phone: everyone adds to one table order. There is also an allergy filter, and a suggestion for your budget.",
          },
          links: [{ label: label.phone, href: `${table(slug)}/menu` }],
        },
        {
          id: "service",
          title: { ar: "بياخد الواي فاي وبينده الجرسون", en: "Get the Wi-Fi, call the waiter" },
          text: {
            ar: "الواي فاي بيطلع بس يكتب الزبون رقمو، والرقم بيوصل لصاحب المحل. النداء بيبيّن عند الجرسون.",
            en: "The Wi-Fi password shows once the guest leaves a number, which goes to the owner. A call shows on the waiter's screen.",
          },
          links: [{ label: label.phone, href: table(slug) }, waiter],
        },
        {
          id: "pay",
          title: { ar: "بيقسّم الفاتورة وبيدفع", en: "Split the bill and pay" },
          text: {
            ar: "تلات رفقات على طاولة 2: كل واحد عن طلبو، بالتساوي أو أي مبلغ. الدفع هون تجريبي. جرّب كود الهدية GIFTDEMO25، وبعد الدفع التقييم وبطاقة الأختام.",
            en: "Three friends at table 2: by item, equally, or any amount. Payment here is simulated. Try the gift code GIFTDEMO25; after paying come the rating and the stamp card.",
          },
          links: [{ label: label.phone, href: `${table(slug, DEMO_BILL_TABLE)}/pay` }, orders],
        },
        {
          id: "link",
          title: { ar: "رابط المنيو لإنستغرام والتيك أواي", en: "Menu link for Instagram, and takeaway" },
          text: { ar: "نفس المنيو من رابط: بيطلب ليستلم بنفسو أو بالسيارة.", en: "The same menu from a link: order ahead, then collect it or have it brought to the car." },
          links: [{ label: label.phone, href: `/${slug}` }, orders],
        },
        {
          id: "more",
          title: { ar: "حجز، هدايا وألعاب", en: "Bookings, gift cards and games" },
          text: { ar: "حجز طاولة أو سهرة، بطاقة هدية من أي بلد، وألعاب بالانتظار.", en: "Book a table or an event, buy a gift card from anywhere, and play while waiting." },
          links: [
            { label: { ar: "الحجز", en: "Book" }, href: `/r/${slug}/book` },
            { label: { ar: "بطاقة هدية", en: "Gift card" }, href: `/r/${slug}/gift` },
            { label: { ar: "الألعاب", en: "Games" }, href: `/r/${slug}/play` },
          ],
        },
        {
          id: "whatsapp",
          title: { ar: "أو الطلب على واتساب", en: "Or take orders on WhatsApp" },
          text: {
            ar: "لمحل صغير بيرد عالتلفون: زر الطلب بيفتح واتساب والرسالة جاهزة. شغّلو، اطلب، وشوف الطلب ناطر تأكيد صاحب المحل.",
            en: "For a small place that answers its phone: the order button opens WhatsApp with the message ready. Turn it on, order, and see it wait for the owner to confirm.",
          },
          links: [{ label: label.phone, href: `${table(slug)}/menu` }, orders],
          toggle: "whatsappOrders",
        },
      ],
    },
    {
      side: "kitchen",
      title: { ar: "المطبخ", en: "The kitchen" },
      steps: [
        {
          id: "kitchen",
          title: { ar: "بيبلّش الطلب وبيخلّصو", en: "Start an order, mark it ready" },
          text: { ar: "الطلبات مع الملاحظات والوقت، بلا أسعار ولا أرقام زباين.", en: "Orders with their notes and waiting time, with no prices or customer details." },
          links: [kitchen],
        },
      ],
    },
    {
      side: "waiter",
      title: { ar: "الجرسون", en: "The waiter" },
      steps: [
        {
          id: "waiter",
          title: { ar: "شو ناطرو هلّق", en: "What is waiting now" },
          text: { ar: "النداءات، الطلبات الجاهزة، الكاش والفراطة، وإكرامياتو اليوم.", en: "Calls, orders ready to serve, cash and change to bring, and their own tips today." },
          links: [waiter],
        },
      ],
    },
    {
      side: "owner",
      title: { ar: "صاحب المحل", en: "The owner" },
      steps: [
        {
          id: "overview",
          title: { ar: "المحل بنظرة", en: "The place at a glance" },
          text: { ar: "مبيعات اليوم، الطاولات المفتوحة والدفعات، بتتحدّث لحالها.", en: "Today's sales, open tables and payments, updating by themselves." },
          links: [{ label: { ar: "اللوحة", en: "Overview" }, href: dashboard }],
        },
        {
          id: "orders",
          title: { ar: "الطلبات ودفعات Whish", en: "Orders and Whish payments" },
          text: { ar: "طاولات وتيك أواي سوا، ودفعة Whish ناطرة تأكيد، وسيارة برّا.", en: "Tables and takeaway together, with a Whish payment to confirm and a car waiting outside." },
          links: [orders],
        },
        {
          id: "bookings",
          title: { ar: "الحجوزات والوارد", en: "Bookings and inbox" },
          text: { ar: "حجوزات بدها جواب، سهرة، وزباين ناطرين طبق يرجع.", en: "Bookings to answer, an event, and guests waiting for a dish to come back." },
          links: [
            { label: { ar: "الحجوزات", en: "Bookings" }, href: `${dashboard}/bookings` },
            { label: { ar: "الوارد", en: "Inbox" }, href: `${dashboard}/inbox` },
          ],
        },
        {
          id: "customers",
          title: { ar: "الزباين والمكافآت", en: "Customers and rewards" },
          text: { ar: "أكواد مجانية، أعياد ميلاد، جيب صديق، ورسائل جاهزة للإرسال.", en: "Free-dish codes, birthdays, bring a friend, and messages ready to send." },
          links: [{ label: { ar: "الزباين", en: "Customers" }, href: `${dashboard}/customers` }],
        },
        {
          id: "insights",
          title: { ar: "شو عم ينباع وإيمتى", en: "What sells, and when" },
          text: { ar: "الأكثر والأبطأ مبيعاً، ساعات الذروة، وأطباق بيفتحوها وما بيطلبوها.", en: "Best and slowest sellers, busy hours, and dishes guests open but rarely order." },
          links: [{ label: { ar: "الأرقام", en: "Insights" }, href: `${dashboard}/insights` }],
        },
        {
          id: "growth",
          title: { ar: "عروض، واي فاي وولاء", en: "Offers, Wi-Fi and loyalty" },
          text: { ar: "ساعة سعيدة بمواعيد، أرقام الواي فاي، بطاقة الأختام، بطاقات الهدايا وتجربة صورتين.", en: "Scheduled happy hours, the Wi-Fi numbers, the stamp card, gift cards and a test between two photos." },
          links: [{ label: { ar: "النمو", en: "Growth" }, href: `${dashboard}/growth` }],
        },
        {
          id: "menu",
          title: { ar: "المنيو والتصميم", en: "Menu and design" },
          text: { ar: "غيّر سعر أو وقّف طبق، والزبون بيشوفو بس يفتح المنيو من جديد. رفع الصور موقّف بالعرض.", en: "Change a price or mark a dish sold out, and guests see it when they open the menu again. Uploading photos is off in the demo." },
          links: [
            { label: { ar: "المنيو", en: "Menu" }, href: `${dashboard}/menu` },
            { label: { ar: "التصميم", en: "Design" }, href: `${dashboard}/brand` },
          ],
        },
        {
          id: "staff",
          title: { ar: "الفريق ورموز الطاولات", en: "Staff and table codes" },
          text: { ar: "دخول لكل جرسون وللمطبخ، ورمز QR لكل طاولة جاهز للطباعة.", en: "A sign-in for each waiter and the kitchen, and a QR code per table, ready to print." },
          links: [
            { label: { ar: "الفريق", en: "Staff" }, href: `${dashboard}/staff` },
            { label: { ar: "رموز QR", en: "QR codes" }, href: `${dashboard}/tables` },
          ],
        },
      ],
    },
  ];
}

/** Which of the two frames a page belongs in. */
export const isTeamPage = (href: string): boolean => href.startsWith("/staff/") || href.startsWith("/dashboard/");
