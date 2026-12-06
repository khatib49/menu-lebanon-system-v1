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

## AI assistants

Both assistants call the Claude API (`lib/claude.ts`). Set a key before starting the server:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

Without it the assistants answer "not configured" and the rest of the app works normally.
The owner assistant gets a sales snapshot built in `lib/analytics.ts`; the guest assistant gets the menu, the
ingredients, the cart and the table's orders (`lib/assistant.ts`).

## 3D dishes and AR

`public/models/<item-id>.glb` holds one model per dish, shown with `<model-viewer>`. The current models are generated
placeholders at real size (`npm run models`). Replace a file with a real scan of the dish (same file name) to upgrade it.
AR opens on phones (Android Scene Viewer / WebXR, iPhone Quick Look) once the site is served over HTTPS.
Set `NEXT_PUBLIC_MODEL_BASE` to load models from a CDN.

## Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS. The API routes live in `app/api/restaurants/...`.

## v1 limitations

- Data is kept **in memory** (`lib/store.ts`) and resets when the server restarts. Replace the store with a real
  database or backend before going to production.
- Payments are **simulated**: no card is charged. A payment provider still has to be connected.
- The dashboard has no staff login yet.
