# Tawla: QR menu & pay-at-table for Lebanese restaurants

Each table gets a QR code. Guests scan it (no app, no sign-up) to:

- browse a bilingual **digital menu** (Arabic RTL / English, prices in USD with the LBP equivalent)
- **order** from their phone, with modifiers and kitchen notes
- see the table's **live bill** and **split** it: pay in full, split equally, pay for their own items, or pay a custom amount
- add a **tip** (preset % or custom), choose a payment method and **pay**
- get a **receipt** and leave a **rating**

Restaurants get a **dashboard** with today's sales, tips and ratings, live table status (open / partly paid / paid),
recent payments, reviews, **menu management** (price and availability) and printable **QR codes** for each table.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

- Guest demo: `/r/beit-beirut/t/3` (tables 3, 5 and 8 start with open bills)
- Dashboard: `/dashboard/beit-beirut`

## Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS. The API routes live in `app/api/restaurants/...`.

## v1 limitations

- Data is kept **in memory** (`lib/store.ts`) and resets when the server restarts. Replace the store with a real
  database or backend before going to production.
- Payments are **simulated**: no card is charged. A payment provider still has to be connected.
- The dashboard has no staff login yet.
