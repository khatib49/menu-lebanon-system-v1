# Deploy Tawla for free (Render)

Tawla keeps its data in memory, so it needs one long-running Node server, not serverless functions.
Render's free web service fits: no card needed, 512 MB RAM, 0.1 CPU.

## What to expect on the free plan

- The site sleeps after 15 minutes with no visitors. The next visit waits about a minute while it wakes.
- Every sleep, restart or redeploy starts again from the demo data: orders, menu edits, new businesses and
  uploaded photos or 3D scans are lost. That is fine for testing, not for real customers.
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
`NEXT_PUBLIC_SHOW_DEMO_LOGINS=false` and `DEMO_OWNER_PASSWORD`, and move the data to a real database.

## Own domain later

Set `NEXT_PUBLIC_SITE_URL` to it (for example `https://tawla.app`) so WhatsApp and Instagram previews use it.
