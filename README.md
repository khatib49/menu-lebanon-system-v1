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

- Public menu link (for Instagram and WhatsApp): `/beit-beirut`
- Mini games: `/r/beit-beirut/play`
- Guest demo: `/r/beit-beirut/t/3` (tables 3, 5 and 8 start with open bills)
- Owner dashboard: `/login` → `owner@beitbeirut.demo` / `demo1234`
- Soubra's (Saida) demo with their real menu: `/soubras`, guest table `/r/soubras/t/2` (tables 2, 4 and 7 start with open bills), owner `owner@soubras.demo` / `demo1234`
- **Guided demo of everything, as Soubra's: `/demo`** (see "The full demo" below)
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
| `ANTHROPIC_API_KEY` | Turns on the AI assistants, the AI design helper and the menu import. |
| `NEXT_PUBLIC_SITE_URL` | Public address (e.g. `https://tawla.app`), used for menu link previews. |

## The full demo

`/demo` walks a restaurant owner through every feature that runs today, in Arabic or English: 19 steps through the guest's,
kitchen's, waiter's and owner's screens. On a computer the guest's phone and the team's screen stand side by side, so an order
sent on one shows on the other; on a phone each step opens its screen, and the strip at the top leads back to the tour.

- Each visitor gets a **private copy** of Soubra's (`/demo/demo-soubras-<code>`), filled with two months of made-up orders,
  guests, staff and bookings (`lib/seed-demo.ts`). Whoever has the link can open all four sides of it without signing in.
  This opens nothing else: `requireOwner` and `requireStaff` skip the sign-in only for a link name that this server signed.
- Copies live **in memory only** (`lib/demo.ts`). They are never saved to the database, never on Discover or in the admin's
  list, and don't touch the `/soubras` page. **Start again** makes a new one. A copy unused for 6 hours is dropped, and after a
  restart its link opens again from the sample data. At most 40 at a time, and 30 new ones an hour from one address.
- Every Soubra's screen says **Tawla demo · sample data**. Phone numbers are from the range kept for fiction, and links to
  WhatsApp and Google show what would open instead of opening it (`features/demo/outside.tsx`).
- Left out: what needs the AI key (both assistants, menu import), uploads, and what a burger restaurant has no use for
  (prescriptions, barcodes, arguileh coal). Card, Apple Pay, Google Pay and OMT stay simulated, as everywhere in Tawla.
- Links that start with `demo-`, and `demo` itself, can't be used by a real business.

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
  passwords. Owners only reach their own business; the super admin reaches all of them; staff only reach their own screen.

## Owner: menu, offers and brand

- **Menu & offers**: categories with a banner photo and a short line, reordered with arrows; items with names and
  descriptions in Arabic and English, photo, price, **hot offer price**, availability, "most loved" and tags.
- **Import from a photo or PDF** (`/dashboard/<slug>/menu/import`): the owner uploads up to 10 photos or PDFs of a printed
  menu and Claude copies the categories, dishes and prices in Arabic and English. The owner checks every dish, then adds
  the ticked ones to the menu. See "Menu import" below.
- **Brand & design**: logo, cover photo, main / offer / background colours and a font style (modern, rounded, elegant),
  with a live phone preview. The **AI design helper** looks at the logo (Claude, with vision) and suggests a palette,
  a font, feedback on the logo and tips; without an API key it still suggests a palette from the logo's colours
  (picked out in the browser). Buttons are darkened automatically when white text would be hard to read.
- **Plan & settings**: the plan, what it includes, the trial or period end, and the business details.

## Guest menu design

The menu opens on a home page in the business's colours: the cover and logo, search, a **Hot offers** carousel (old
price struck through, % off), a mosaic of **category banners**, and **Most loved**. A banner opens that category's
page, with its items and the other categories one tap away (`/r/<slug>/t/<table>/menu/<category>`).

## Growth and Lebanon extras

**Guests at the table**
- Allergy filter (nuts, gluten, dairy, egg, sesame, fish): pick what to avoid and matching dishes are hidden.
- **Surprise me**: give the number of people and a budget and get a whole order. Claude picks it when the
  menu assistant is on; otherwise simple rules do.
- "Because you liked…" suggestions, the dish's story, video and prep time, combos ("Mezze for two"), and a
  live wait-time estimate.
- **Group ordering**: everyone at a table adds to one shared table order from their own phone, then anyone
  sends it. The bill tags each line with who ordered it, and "Select what I ordered" pays your own lines.
- **Barcode search** (shops, pharmacies): scan a product with the phone camera. This uses the browser's
  BarcodeDetector, so it works on Android Chrome and not every browser.
- **Back in stock**: a sold-out item takes a name and phone; the message goes out when the owner marks it available.
- **Offline**: once a guest has opened the menu, it opens again with no connection (a service worker caches it),
  and an order placed offline is sent when the connection returns.
- **Arguileh**: guests can call for fresh coal.

**Paying**
- Whish Money, OMT Pay and **cash**, alongside card, Apple Pay and Google Pay.
- The cash calculator takes dollars and/or pounds and gives change in USD or LBP (rounded down to LBP 1,000).
- A tip goes to the waiter assigned to that table. Guests can rate the waiter.
- 4–5 star reviews are invited to post on Google; 1–3 stars stay private for the owner.
- A **stamp card**: one stamp per paid visit, and a full card gives a free treat.

**Pages that are not tied to a table**
- `/r/<slug>/book`: table bookings, and events with a capacity (live music, match nights, iftar). Guests get a
  booking code to check or cancel.
- `/r/<slug>/pickup`: order ahead, pay at the counter, and follow the order until it is ready.
- `/r/<slug>/gift`: buy a gift card (for example from abroad for family in Lebanon) and send the code on WhatsApp.
  It is redeemed under "Have a code?" when paying.
- `/r/<slug>/prescription` (pharmacies): send a photo of a prescription.
- `/wallet`: everything saved on this phone, with live gift card balances.
- `/discover`: deals, happy hours and events across every business.
- `/signup`: a business opens its own account with a 14-day Pro trial. A referral code (`?ref=`) gives the
  business that referred it a free month when the new business first pays.

**Owner dashboard**
- **Insights**: best and slowest sellers, dishes guests open but rarely order, peak hours, orders per day and average
  order, over 7 days, 30 days or 3 months. See "Insights" below.
- **Inbox**: pick-up orders, prescriptions and back-in-stock requests.
- **Bookings**: confirm, decline or seat bookings (with a WhatsApp link), and manage events.
- **Growth**:
  - scheduled promotions (happy hour / end-of-day sale, by day and hour in Beirut time), with **Smart suggest**
    for the slowest hours from the order history
  - service switches, WhatsApp number and Google review link, and stamp card rules
  - stamp, review and gift card figures, photo A/B test results, and the referral link
- **Staff**: waiters and kitchen, their logins, each waiter's tables, and their tips and ratings. See "Staff logins" below.
- Menu editor: allergens, story, video, prep time, barcode, combo items, and a test photo B.
- Brand page: ready-made themes.
- Overview: a quick edit of today's dollar rate.

Plans:
- Starter adds pick-up.
- Pro adds pick-up, bookings and promotions.
- Premium adds everything, including gift cards.

## Menu link, dine-in or takeaway, Whish and mini games

**Menu link.** Every business has a short public link, `/<business>` (for example `/beit-beirut`), to put in an
Instagram bio or send on WhatsApp. It is a light, mobile-first menu with prices in USD and LBP, a clear
**Order now** button and a preview image for WhatsApp, Instagram and other apps (Open Graph). Owners copy or
share it from **Growth** or **Tables & QR**. Words such as `admin`, `dashboard` or `play` can't be used as business links.

**Dine-in or takeaway.** On checkout the guest picks one (there is no delivery):
- *Dine-in*: they type their table number and land on that table's cart, the same flow as scanning the table QR.
- *Takeaway*: name, phone and pick-up time (ASAP or a 15-minute slot), then the pick-up tracker.

The orders board tags each order **Dine-in** or **Takeaway** and shows "via link" for orders from the menu link.

**Takeaway your way.** Takeaway guests get the same dish options as at the table: size, spice level, extras
and a note for the kitchen. Dishes that need a choice open their options instead of being added blindly. In
**Growth → Takeaway** the owner sets:
- the kitchen time (the earliest pick-up time is now plus this) and pick-up times every 15 or 30 minutes;
- takeaway hours (Beirut time, can run past midnight), and a minimum order;
- pick-up instructions shown to the guest, and car pick-up: the guest describes their car and taps
  **I'm outside**, and the order lights up on the board.

**Pause takeaway** on the orders board stops new takeaway orders during a rush in one tap. A greyed-out
order button always says what's missing ("Add your phone number", "Add $5 more").

**Whish or cash, confirmed by hand.** In **Growth → Services**, the owner adds the Whish number (and optionally a
name and a QR image). Then:
1. The guest sees the number, the amount and a reference code, sends the money in their Whish app and taps **I've sent it**.
2. The order or the table payment waits under **Whish to confirm** on the dashboard.
3. The owner checks their Whish app and taps **Received** or **Not received**.

Until it is confirmed, a table payment holds its share of the bill so nobody pays it twice. Cash is paid at the
counter or table. Everything goes through `lib/whish.ts` (`whishProvider`), so a real Whish integration can
replace the manual step later. A business without a Whish number keeps the simulated payment.

**Table orders on WhatsApp.** For small places that answer their phone rather than watch a dashboard. Off by default; the
owner switches it on in **Growth → Services**, under the WhatsApp number it needs. Then:
1. The cart's button becomes **Send order on WhatsApp**. It opens WhatsApp to the business with the table, dishes, choices,
   notes, total and a short order code written out, in the guest's language. The guest presses send there.
2. Tawla can't see whether they did, so the order waits on the orders board with the same code. It is not on the bill, the
   guest's order tracker, the kitchen's wait time or the sales figures yet.
3. The staff tap **It arrived, start preparing** and it becomes an ordinary order on the table's bill, or **It never
   arrived, remove**. One left alone leaves the board after 6 hours and never counts.

The shared table order goes the same way. The message uses current prices, and a dish that just sold out has to be removed
first. With no connection to Tawla, WhatsApp still opens and the order reaches the board later. Takeaway orders still come to
the board only. The rules are in `lib/whatsapp-order.ts`.

**Your usual.** A guest who comes back finds what they had last time at the top of the menu, with today's prices, and
orders it again. It shows at the table, on the menu link and on the pick-up page, from their second visit on.
- Where table orders go through WhatsApp, one tap opens WhatsApp with the order written out. That happens only when the
  card shows the whole order (up to 4 dishes), nothing on it changed, and there is no other order to join.
- Otherwise the tap fills the cart and opens it, so nothing reaches the kitchen before the guest has seen it.
- Sold-out and removed dishes, changed prices and choices, and dishes with an allergen the guest avoids are named on the card.
- Orders less than 3 hours apart are one visit. The × on the card forgets the order.

The order is kept on the guest's phone, not on the server: in the browser's storage, with a copy in a cookie because iPhones
clear that storage after 7 days without a visit. The rules are in `lib/usual.ts`.

**Insights** (`/dashboard/<slug>/insights`, every plan with ordering). The figures are in `lib/insights.ts`:
- Orders count when they are placed, at their menu value. Cancelled orders and WhatsApp orders nobody confirmed don't count.
- Days and hours are Beirut's, whatever the server's clock says (`lib/beirut.ts`). Averages per day leave out today.
- Arrows compare with the same length of time just before, up to the same time of day.
- *Slowest sellers* waits for 7 days and 20 orders, and leaves out dishes added during the period and those sold out now.
- *Opened but rarely ordered* lists dishes opened 5 times or more with at most 1 order in 5 opens. Opens are counted from
  the first guest after this feature went live: there is no earlier history.

Opened dishes (`lib/dish-views.ts`) are a number per dish and day, kept for 13 weeks. Each phone counts a dish once per
visit and sends only the dish; the list of what it opened stays on the phone. People signed in to a dashboard don't count.
Views wait in memory and are saved together at most every 5 minutes, so a restart or deploy can lose the last few minutes.

**Guest Wi-Fi** (every plan, off until the owner fills it in). On **Growth → Guest Wi-Fi** the owner enters the network's
name and password and turns it on. Guests then see a Wi-Fi button at the top of the table's home, menu and category
screens: they enter their number and get the network name, the password with a copy button, and the steps. Any router
works, because a web page can't join a network for them: they still do it in the phone's settings.

- The number is not checked with a code. It goes on the owner's list on the same card, apart from the rewards members.
  Offers are a separate, unticked box, and leaving a number sends no message.
- The password is kept outside the business's public data: only `POST .../wifi/join` hands it to a guest, with a valid
  number and table, up to 60 times in 10 minutes from one address. Anyone who has the table's link can do the same, so
  it should be the password of a guests' network.
- `lib/wifi.ts` says where a sign-in on the router itself (a captive portal) and a code would fit.

**Staff logins** (every plan with ordering). On the **Staff** page the owner adds someone as *waiter* or *kitchen* and taps
**Give a login**: a sign-in name and an 8-digit code, shown once, to copy or send on WhatsApp with the link
(`/login/<business>`). No email address is needed. They land on `/staff/<business>`:

| | Waiter | Kitchen |
| --- | --- | --- |
| Sees | Table calls, orders on their way, every table's bill (own tables first), cash to collect, their own tips today | Orders to cook with choices and notes; takeaway by its code and pick-up time. No prices, payments or customer details |
| Does | Marks calls handled and orders served; clears a table once its bill is paid | Starts an order and marks it ready |

Everything else stays with the owner: cancelling an order, confirming Whish payments and WhatsApp orders, handing over takeaway
(it records the cash), sales, other people's tips, customers, the menu and all settings.

- `lib/staff-board.ts` is all a staff login reaches, under `/api/restaurants/<business>/shift`. Every owner route refuses staff
  (`requireOwner`), so a new route is closed to them until someone opens it. A test walks through all of them, and fails on a
  route that checks nobody.
- Switching a login off, a new code, **Sign out everywhere**, a changed role or removing the person ends its sessions at the
  next request (the screens ask every 4 seconds).
- A waiter stays signed in for 16 hours. The kitchen's shared screen stays signed in for 30 days.
- 5 wrong codes lock that login for 5 minutes on that connection; 30 from anywhere lock it for 15. A new code unlocks it.
- *On shift* only decides who gets a table's tips and ratings; it doesn't affect signing in.

**Mini games.** Four original games to play while waiting, at `/r/<business>/play`:
- **Falafel Hop**: tap to hop between cedars and vines.
- **Olive Trail**: a snake-style olive line.
- **Souk Dash**: a maze chase, collecting pistachios away from the souk cats.
- **Kaak Stack**: stack kaak rings.

They're linked from the menu, the order tracker and the pick-up page, and switched on or off in **Growth →
Services**. If the owner sets a "score that wins a stamp", a guest with an order from the last 3 hours who reaches
it can claim one loyalty stamp per order.

## Tests

The API tests (`tests/api.test.mjs`, `tests/ideas.test.mjs` for the extras above and `tests/link.test.mjs` for the menu link, Whish and games, `tests/takeaway.test.mjs` for takeaway choices and rules, `tests/demo.test.mjs` for the full demo, `tests/whatsapp.test.mjs` for WhatsApp ordering, `tests/usual.test.mjs` for "Your usual", `tests/insights.test.mjs` for the insights page, `tests/staff.test.mjs` for staff logins and what they are refused, `tests/wifi.test.mjs` for the guest Wi-Fi) drive a running server through ordering, the kitchen, every way to pay,
reward codes, table service, uploads, the AI endpoints and every page. Without `DATABASE_URL` data is kept in memory, so test a fresh server:

```bash
npm run build && SUPER_ADMIN_PASSWORD=test npm start   # terminal 1
SUPER_ADMIN_PASSWORD=test npm test                     # terminal 2 (BASE_URL=http://localhost:3000 by default)
```

The same tests pass against a server that saves to Postgres (start it with `DATABASE_URL` set to an empty database).
`tests/persistence.mjs` checks the saving itself: it starts its own servers, crashes one, and checks that orders, menu
edits, uploads (through a stand-in for Supabase Storage) and sign-ups are still there. It **empties** the database it is
given, so use a throwaway one:

```bash
npm run build
TAWLA_TEST_DATABASE_URL=postgres://user:password@localhost:5432/tawla_test npm run test:persistence
```

The menu import has its own test, with a stand-in for the Claude API, so it needs no key (it starts its own server):

```bash
npm run build && npm run test:import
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

## Menu import

`lib/menu-import.ts` (server), `lib/menu-import-rules.ts` (shared price and name rules), `features/dashboard/menu-import.tsx`.

- Reading runs after the upload has answered, because a long menu takes minutes; the screen asks for the result every few
  seconds, and the owner can leave and come back. The files go to Claude and are not saved.
- The import waits apart from the menu (`Store.menuImport`): guests see nothing until the owner publishes. Edits are saved
  as they are made. A restart while reading marks it as interrupted.
- Publishing only adds dishes, all or none. A category with the same name is reused, and a dish whose name is already on the
  menu starts unticked.
- A price is filled in only when the AI read it clearly and it matches the digits printed. Otherwise it is empty, the owner
  sees what is printed, and publishing waits for it. Pounds are converted with the business's rate; if the menu shows no
  currency, the owner is asked once.
- Allergens and diet tags are never filled in by the AI. When a guest uses the allergy filter, the menu says how many of the
  dishes shown have no allergy information and to ask the staff.
- It is on every plan while the trial or subscription runs, with at most 10 imports a day per business. Without
  `ANTHROPIC_API_KEY` the page says it is not switched on, before the owner uploads anything.

## Dish photos, 3D and AR

- Every dish shows a **real photo**. Upload the restaurant's own photos per dish in **Dashboard → Menu** (JPG/PNG/WebP).
  The sample photos come from Wikimedia Commons and are credited under each photo (`lib/dish-media.ts`).
- The **3D menu** only lists dishes with a real 3D model. For the most realistic result, scan the actual dish with a
  3D scanning app (Polycam, KIRI Engine, Luma, or Reality Composer / Object Capture on iPhone), export **GLB**
  (and **USDZ** for iPhone, optional) at real size, and upload it in **Dashboard → Menu**.
- For flat, round dishes a quick option is to build a 3D plate from a top-down photo:
  `python3 scripts/photo-dish-model.py photo.jpg public/models/<id>.glb --center 0.5,0.5 --radius 0.45 --diameter 0.27`.
- For burgers and sandwiches, build a real-size model from one side photo of the dish (studio background):
  `python3 scripts/photo-food-model.py photo.png public/models/<id>.glb --shape round --width 0.12`
  (`--shape long` for subs and toasted sandwiches). Needs `pip install pillow numpy opencv-python-headless scipy`.
  These photo-made models look smooth up close; a real scan looks far better.
- Soubra's demo uses real photogrammetry scans of similar dishes (burgers, chicken sandwiches, a shawarma wrap)
  shared under CC BY 4.0. The 3D view shows each scan's credit; sources are in `public/models/soubras/CREDITS.md`.
- **AR** ("See it on your table") opens on phones (Android Scene Viewer / WebXR, iPhone Quick Look) once the site is
  served over HTTPS, and places the dish at its real size.
- Uploads go to a private Supabase Storage bucket when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, and to
  the server's disk (`.data/media`) otherwise; the app serves both through `/api/media/<name>` (see `lib/media.ts`).

## Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS. The API routes live in `app/api/restaurants/...`.

## v1 limitations

- The app works on its data **in memory** (`lib/store.ts`). With `DATABASE_URL` set, `lib/persistence.ts` loads it
  from Postgres (Supabase) on start and saves each business as one JSON document after every change, so it survives
  restarts and deploys; without it, data resets on restart. This is step 1 of the database move: only **one server**
  may run at a time, a change made in the few seconds while a deploy swaps servers can be lost, and saving slows down
  as a business builds up months of orders. Step 2 moves orders, bills, payments, customers and menus into tables of
  their own.
- Payments are **simulated**: no card, Whish or OMT payment is charged, and gift cards are "paid" the same way.
  A payment provider still has to be connected. Cash is recorded as the guest declares it.
- WhatsApp messages are **wa.me links** that open WhatsApp with the text ready: the owner (or guest) still taps
  send. Nothing is sent automatically; that needs the WhatsApp Business API.
- The Google review invite opens the review link the owner pasted; Tawla cannot see whether a review was posted.
- Whish payments are **confirmed by hand** by the owner; Tawla does not see the Whish account.
- Game scores are reported by the guest's browser, so a stamp from a game is limited to one per recent order.
- A wrong menu link shows a "could not be found" page marked noindex, but answers HTTP 200 (a limit of
  streamed pages in Next.js).
- One owner sign-in per business. Waiters and the kitchen have their own (see "Staff logins"); there is no manager or cashier
  role yet. An owner's session can't be ended early, and only the super admin can set a new owner password.
- Subscription payments are recorded by the super admin; online billing is not connected.
