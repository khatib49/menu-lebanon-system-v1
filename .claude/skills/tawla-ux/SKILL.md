---
name: tawla-ux
description: Tawla's UI/UX rules for guest and owner screens. Use before designing, building, restyling or reviewing any screen in this repo (features/**, components/**, app/**), and when asked to rate or improve the app's design or ease of use.
---

# Tawla UX rules

Tawla is used one-handed on a phone, in a noisy restaurant, often on slow Lebanese mobile data, by guests who
never installed anything and owners who are busy. Every screen must pass the **3-second test**: a first-time
guest knows what to tap next within 3 seconds.

## 1. One job per screen, one primary button
- Each screen has a single primary action (filled `Button`), placed in the bottom thumb zone (sticky bar on phones).
- Never show two buttons that do the same thing on one screen (e.g. "Pay" and "Pay the bill").
- Secondary actions are `variant="secondary"` or text links; destructive ones ask for confirmation or offer undo.

## 2. Content before features (guest side)
- The menu items must start within the first screen height. Search, allergy filters, "Surprise me" and offers
  must not push the first dish below the fold: collapse them into one row (search + filter icon) and a
  horizontal offers strip.
- Floating buttons (assistant, waiter) must never cover prices or `+` buttons. One floating button at most.
- Hide anything the venue has switched off; never show a disabled feature to a guest.

## 3. Forms that finish themselves
- Ask only what's needed: name + phone for takeaway, nothing for dine-in.
- A disabled submit button always says why under it ("Add your phone number").
- Use `inputMode="tel"`, `autoComplete="name"`/`"tel"`, and remember the guest's name/phone in the wallet.
- Validate on blur, not on every keystroke; error text sits right under the field.

## 4. Same item, same choices, everywhere
- Item options (sizes, spice, extras) and the kitchen note must be available in every ordering flow:
  table menu, menu link and pick-up. One shared item sheet component, never a parallel copy.
- Quick-add `+` adds the default; items with required choices open the sheet instead.

## 5. Visual system
- Colors from theme tokens only (`cedar`, `--color-*` from `brandStyle`); no hex in components.
- Spacing scale 4/8/12/16/24/32; cards `rounded-3xl`, controls `rounded-2xl`, chips `rounded-full`.
- Type: one bold title per screen, 15–16px body, prices bold, LBP always secondary under USD.
- Touch targets ≥ 44×44px; nothing clipped or overflowing its card at 360px wide (check Arabic too).
- Images: fixed aspect ratio + skeleton while loading, so the layout never jumps.

## 6. Feedback and state
- Every tap gets feedback within 100ms (pressed state, spinner on the button itself, or optimistic update).
- Every list has an empty state that says what to do next, with a button.
- Use toasts for success, inline text for errors; never a blank screen on failure.
- Live things (order status, Whish confirmation) update by themselves and say when they last updated.

## 7. Owner dashboard
- Overview answers "what needs me right now?" first: orders waiting, Whish to confirm, calls, bookings, in
  that order, before stats.
- Settings are grouped into short sections with one save each; long pages get a sticky section nav.
- On phones, the dashboard navigation is a bottom bar with 4 items + "More", not a scrolling row of 12.
- Hide advanced tools (3D upload, A/B photo tests) behind "Advanced" until used.

## 8. Arabic and RTL first
- Arabic is the default. Logical classes only (`ms-`, `pe-`, `start-`, `end-`), icons that point a direction flip.
- Numbers use Latin digits; phone numbers and codes sit in `dir="ltr"` `<bdi>`.
- Check every new screen in Arabic at 360px before calling it done.

## 9. Speed
- Guest pages: first content under 1.5s on 4G; no blocking client fetch before the menu shows.
- Lazy-load images below the fold; keep the guest bundle free of dashboard code.

## Review checklist (use when rating a screen)
Score each 1–5: clarity of next step, thumb reach, visual hierarchy, consistency with other screens, feedback,
RTL, speed. Anything scoring ≤ 2 is a fix before new features. Take screenshots at 390×844 (en + ar) and
1280×860 for the dashboard, and look at them before and after the change.
