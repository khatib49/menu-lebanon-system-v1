# Deploy Tawla (Render + Supabase)

Tawla works on its data in memory, so it needs one long-running Node server, not serverless functions.
Render's free web service fits: no card needed, 512 MB RAM, 0.1 CPU. With Supabase connected (below), every change
is saved to Postgres and uploads go to Supabase Storage, so nothing is lost when the server sleeps or redeploys.

## What to expect on the free plan

- The site sleeps after 15 minutes with no visitors. The next visit waits about a minute while it wakes.
- Without Supabase, every sleep, restart or redeploy starts again from the demo data: orders, menu edits, new
  businesses and uploaded photos or 3D scans are lost. With Supabase, they are kept.
- 750 free instance hours a month per workspace, and a monthly bandwidth allowance.
- Render says free services are not meant for production.

## Steps

1. Merge the `qa/pre-deploy-fixes` branch into `main` (the Blueprint deploys `main`).
2. Sign in at render.com with GitHub and allow Render to read `khatib49/menu-lebanon-system-v1`.
3. New → Blueprint → pick the repository. Render reads `render.yaml`.
4. Fill in the two values it asks for:
   - `SUPER_ADMIN_PASSWORD`: a strong password for `/admin`.
   - `ANTHROPIC_API_KEY`: optional. Leave it empty and the AI waiter, owner assistant and design helper say
     "not configured" while everything else works. With a key, every AI answer is billed to that key.
5. Apply. The first build takes a few minutes. The address is `https://tawla-menu.onrender.com`
   (or with a suffix if that name is taken).

## Test it

- Menu link: `/beit-beirut`
- Guest at a table: `/r/beit-beirut/t/3` (3D/AR needs HTTPS, which Render gives you)
- Owner: `/login` → `owner@beitbeirut.demo` / `demo1234`
- Super admin: `/admin` with your `SUPER_ADMIN_PASSWORD`

The demo owner logins are shown on the sign-in page. Before real businesses use it, set
`NEXT_PUBLIC_SHOW_DEMO_LOGINS=false` and `DEMO_OWNER_PASSWORD`, and connect Supabase (above).

## Keep the data: connect Supabase

1. At supabase.com, create a project named `tawla`. Region: **Central EU (Frankfurt)**. Write down the database
   password it asks you to choose.
2. In the project, open **Connect** (top of the page) and copy the **Session pooler** connection string. Put your
   database password in place of `[YOUR-PASSWORD]`. If the password has symbols such as `@`, `#` or `/`, write them
   URL-encoded (`@` → `%40`, `#` → `%23`, `/` → `%2F`). Use the session pooler, not the direct connection: Render only
   connects over IPv4, which the direct connection does not offer.
3. Open **Project Settings → API Keys** (or **API**) and copy the **secret** key (`service_role` on older projects).
   Keep it private: it can read and change everything in the project.
4. Open **Project Settings → Data API** (or **API**) and copy the **Project URL** (`https://<project>.supabase.co`).
5. On Render, open the `tawla-menu` service → **Environment** → add:
   - `DATABASE_URL`: the connection string from step 2
   - `SUPABASE_URL`: the project URL from step 4
   - `SUPABASE_SERVICE_ROLE_KEY`: the secret key from step 3
6. Save and deploy. On its first start the app creates its tables and the private `tawla-media` storage bucket,
   then saves the demo businesses. The log shows `Empty database: saving the demo businesses`; later starts show
   `Loaded N businesses from the database`.

Optional: to also check the database server's certificate, download it from **Project Settings → Database → SSL
Configuration** and paste its text into a `DATABASE_CA_CERT` variable. Without it the connection is still encrypted.

Good to know:

- Run **one** instance only. The app keeps a working copy in memory, so two instances would each have their own.
- A change made in the few seconds while a deploy swaps the old server for the new one can be lost.
- The super admin can put the demo businesses (Beit Beirut, Soubra's, the samples) back to their starting data with
  `POST /api/admin/reset-demo`. Businesses that signed up themselves are not touched. To start completely fresh,
  empty the `tawla_venues` and `tawla_platform` tables in Supabase and restart.
- Supabase's free plan pauses a project after a week without activity; the paid Pro plan ($25 a month) does not.
- The paid Render plan never sleeps. Render cannot move an existing service to another region: to run in Frankfurt
  next to the database, create a new service with region Frankfurt (it gets a new address).

## Own domain later

Set `NEXT_PUBLIC_SITE_URL` to it (for example `https://tawla.app`) so WhatsApp and Instagram previews use it.
