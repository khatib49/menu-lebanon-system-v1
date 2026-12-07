# Tawla: QR menu & pay-at-table for Lebanese businesses

Tawla is a platform: a **super admin** adds businesses of any kind (restaurant, coffee shop, bakery, bar, pharmacy,
shop…), gives them a **free trial** and then a **monthly or yearly subscription** to a plan, and each plan switches
features on or off. Each business owner signs in to their own dashboard, edits the menu and styles it with their brand.

Each table gets a QR code. Guests scan it (no app, no sign-up) to:

- browse a bilingual **digital menu** (Arabic RTL / English, prices in USD with the LBP equivalent)
- **order** from their phone, with modifiers and kitchen notes
- see the table's **live bill** and **split** it: pay in full, split equally, pay for their own items, or pay a custom amount
- add a **tip** (preset % or custom), choose a payment method and **pay**
- get a **receipt** and leave a **rating**
- tap **+** on any dish to add one portion instantly (default options), then use the − / + stepper
- follow each order live (received → preparing → ready → served)
- switch the menu to **3D** and open any dish in 3D, or see it **on their table in AR** (real size)
- ask the **AI waiter** what to order, what is in a dish, or for something vegetarian; after sending an order it suggests
  matching sides or desserts

Restaurants get a **dashboard** with today's sales, tips and ratings, live table status (open / partly paid / paid),
recent payments, reviews, top sellers, a **kitchen orders board** (new → preparing → ready → served, or cancel),
an **AI business assistant** (revenue, best and worst sellers, peak hours, week-over-week, reviews), **menu management** and printable **QR codes** for each table.

## Run it

```bash
npm install
export SUPER_ADMIN_PASSWORD=choose-one   # otherwise a random one is printed in the server log
npm run dev                              # http://localhost:3000
```

- Guest demo: `/r/beit-beirut/t/3` (tables 3, 5 and 8 start with open bills)
- Owner dashboard: `/login` → `owner@beitbeirut.demo` / `demo1234`
- Super admin: `/admin`
- Other sample businesses: `najmeh-coffee` (coffee shop, Pro trial), `pharmacie-hamra` (pharmacy, Starter, paid
  monthly; uses "Products" and "Counter"), `furn-el-saha` (bakery, trial ended: menu visible, ordering off). Owners:
  `nour@najmeh.demo`, `maya@pharmaciehamra.demo`, `georges@furnelsaha.demo`, all with `demo1234`.

| Setting | What it does |
| --- | --- |
| `SUPER_ADMIN_PASSWORD` | Super admin password. Required in production. |
| `SESSION_SECRET` | Signs the sign-in cookies. Set it so sessions survive restarts. |
| `DEMO_OWNER_PASSWORD` | Password of the sample owners (default `demo1234`). |
| `NEXT_PUBLIC_SHOW_DEMO_LOGINS=false` | Hides the demo accounts on the sign-in page. |
| `ANTHROPIC_API_KEY` | Turns on the AI assistants and the AI design helper. |

## Platform: businesses, trials, subscriptions and plans

- **Super admin** (`/admin`): every business with its owner, plan, status (trial / active / cancelled / expired /
  suspended), end date and last-30-day orders; MRR and money collected. Add a business (type, names, link, owner,
  plan, monthly or yearly, trial days or paid from today): the owner's password is shown once. Per business: record a
  payment (cash, transfer, OMT… a payment starts or extends the month/year and ends the trial), change plan, extend
  the trial, cancel renewal, suspend / resume, new owner password, delete.
- **Plans** (`lib/platform.ts`): Starter ($19/mo, $190/yr), Pro ($49/$490) and Premium ($99/$990), each with its
  features and table limit, editable from **Plans & features**. Features: ordering, payments, table service, loyalty
  & rewards, 3D menu & AR, AI menu assistant, AI business assistant, custom branding. The digital menu itself is always on.
- Features are enforced on the server (`requireFeature` in `lib/store.ts`): a feature outside the plan answers 403,
  the guest screens hide it, and the owner's dashboard shows it locked. When a trial or paid period ends, guests still
  see the menu but every feature stops until a payment is recorded. Subscription payments are recorded by hand; no
  card is charged for subscriptions yet.
- **Sign-in** (`lib/auth.ts`): HttpOnly signed cookie sessions, scrypt password hashes, and a lock after 5 wrong
  passwords. Owners only reach their own business; the super admin reaches all of them.

## Owner: menu, offers and brand

- **Menu & offers**: categories with a banner photo and a short line, reordered with arrows; items with names and
  descriptions in Arabic and English, photo, price, **hot offer price**, availability, "most loved" and tags.
- **Brand & design**: logo, cover photo, main / offer / background colours and a font style (modern, rounded, elegant),
  with a live phone preview. The **AI design helper** looks at the logo (Claude, with vision) and suggests a palette,
  a font, feedback on the logo and tips; without an API key it still suggests a palette from the logo's colours
  (picked out in the browser). Buttons are darkened automatically when white text would be hard to read.
- **Plan & settings**: the plan, what it includes, the trial or period end, and the business details.

## Guest menu design

The menu opens on a home page in the business's colours: the cover and logo, search, a **Hot offers** carousel (old
price struck through, % off), a mosaic of **category banners**, and **Most loved**. A banner opens that category's
page, with its items and the other categories one tap away (`/r/<slug>/t/<table>/menu/<category>`).

## Tests

The API tests (`tests/api.test.mjs`) drive a running server through ordering, the kitchen, every way to pay,
reward codes, table service, uploads, the AI endpoints and every page. Data is kept in memory, so test a fresh server:

```bash
npm run build && SUPER_ADMIN_PASSWORD=test npm start   # terminal 1
SUPER_ADMIN_PASSWORD=test npm test                     # terminal 2 (BASE_URL=http://localhost:3000 by default)
```

## Customer retention

- **Free appetizer offer:** the first time a guest opens the menu they are asked "Would you like a free appetizer on
  your next visit?". Yes → name, phone (WhatsApp), optional birthday and consent → a unique code, valid from the next
  visit for 14 days. Several people at one table can join from the same phone.
- **Extra week:** a code that runs out unused gets one extra week, and a reminder is queued for the customer.
- **Birthdays:** a free dessert code from 7 days before to 7 days after the birthday, with a greeting; if it runs out
  unused, the same reminder and extension apply.
- **Bring a friend:** every member gets an invite link (`/r/<slug>/join?ref=<code>`). The friend joins and gets 20% off
  when they come together; when the friend uses it, the member gets a 20% code for their next visit.
- **Codes** are applied to the table's bill by the guest (home or bill page) or by staff (Customers page). A free dish
  takes the priciest eligible dish off the bill; one percentage discount per bill.
- **Table service:** call the waiter, ask for the bill, or order a birthday cake for someone at the table (people who
  joined at the table are listed, birthdays first). Calls appear on top of every dashboard page until handled.
- **Customers page:** members, their codes, birthdays, friends invited, code redemption and the messages to send.
  Messages open WhatsApp with the text ready (`wa.me`); connect the WhatsApp Business API (or an SMS provider) to send
  them automatically. The rules live in `restaurant.rewards` (`lib/seed.ts`), the logic in `lib/retention.ts`.

Demo codes: `HUMMUS` (free appetizer), `FRIEND` (20% friend discount), `KNEFEH` (birthday dessert, table 8).

## AI assistants

Both assistants call the Claude API (`lib/claude.ts`). Set a key before starting the server:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

Without it the assistants answer "not configured" and the rest of the app works normally.
The owner assistant gets a sales snapshot built in `lib/analytics.ts`; the guest assistant gets the menu, the
ingredients, the cart and the table's orders (`lib/assistant.ts`).

## Dish photos, 3D and AR

- Every dish shows a **real photo**. Upload the restaurant's own photos per dish in **Dashboard → Menu** (JPG/PNG/WebP).
  The sample photos come from Wikimedia Commons and are credited under each photo (`lib/dish-media.ts`).
- The **3D menu** only lists dishes with a real 3D model. For the most realistic result, scan the actual dish with a
  3D scanning app (Polycam, KIRI Engine, Luma, or Reality Composer / Object Capture on iPhone), export **GLB**
  (and **USDZ** for iPhone, optional) at real size, and upload it in **Dashboard → Menu**.
- For flat, round dishes a quick option is to build a 3D plate from a top-down photo:
  `python3 scripts/photo-dish-model.py photo.jpg public/models/<id>.glb --center 0.5,0.5 --radius 0.45 --diameter 0.27`.
- **AR** ("See it on your table") opens on phones (Android Scene Viewer / WebXR, iPhone Quick Look) once the site is
  served over HTTPS, and places the dish at its real size.
- Uploads are saved on the server's disk (`.data/media`, see `lib/media.ts`); use object storage when running more
  than one server.

## Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS. The API routes live in `app/api/restaurants/...`.

## v1 limitations

- Data is kept **in memory** (`lib/store.ts`) and resets when the server restarts. Replace the store with a real
  database or backend before going to production.
- Payments are **simulated**: no card is charged. A payment provider still has to be connected.
- One sign-in per business (the owner); staff accounts with roles are not built yet.
- Subscription payments are recorded by the super admin; online billing is not connected.
