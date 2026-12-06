# Tawla: QR menu & pay-at-table for Lebanese restaurants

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
an **AI business assistant** (revenue, best and worst sellers, peak hours, week-over-week, reviews), **menu management** (price and availability) and printable **QR codes** for each table.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

- Guest demo: `/r/beit-beirut/t/3` (tables 3, 5 and 8 start with open bills)
- Dashboard: `/dashboard/beit-beirut`

## Tests

The API tests (`tests/api.test.mjs`) drive a running server through ordering, the kitchen, every way to pay,
reward codes, table service, uploads, the AI endpoints and every page. Data is kept in memory, so test a fresh server:

```bash
npm run build && npm start   # terminal 1
npm test                     # terminal 2 (BASE_URL=http://localhost:3000 by default)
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
- The dashboard has no staff login yet.
