# SVAR

SVAR is a Hindi-first, mobile-friendly family construction ledger for recording
house costs, payments, daily labour, materials, progress updates, photos and
places.

> **Repository description:** Hindi-first construction management with a shared
> password for costs, payments, materials, progress and photos.

## Full-stack architecture

```mermaid
flowchart TD
    Family[Family members] --> Web[SVAR web app]
    Hosting[Vercel] --> Web
    Web --> UI[Next.js App Router<br/>React, TypeScript, Tailwind CSS, DaisyUI]
    UI <--> Local[(Browser cache<br/>and local documents)]
    UI <--> API[Password-protected Next.js API]
    API --> DB[(Private Supabase PostgreSQL)]
    API --> Storage[(Private Supabase Storage)]
    UI --> GuideRoute[Legacy server route<br/>construction guide]
    GuideRoute -->|User-scoped, RLS-protected reads| DB
    GuideRoute -->|Server-side API request| Groq[Groq LLM API]
    UI --> AssistantRoute[Protected project assistant<br/>summary and chat]
    AssistantRoute -->|On-demand requests| Groq[Groq API]
    UI --> Maps[OpenStreetMap / Nominatim<br/>place search]
```

SVAR keeps a local working copy and automatically syncs changes to one shared
Supabase project. There are no individual accounts: everyone uses one shared
password. A signed, HTTP-only session cookie protects app pages and server APIs;
the Supabase service-role key stays on the server. People who know the password
can all view and edit the shared project.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint`,
`npx tsc --noEmit` and `npm run build` to validate a change.

## Current first-run setup

- The first project is **SVAR House**, Bettiah, Bihar: 60 × 34 ft, north-facing,
  G+1.
- No construction budget is prefilled. Add or revise one in **बाकी → सेटिंग्स**;
  each change requires a reason and is kept in the budget history.
- The home screen shows the manually entered money with each contractor, but no
  budget, spending, or payment totals.
- The wordmark and its accessible text fallback read **SVAR**.
- The home screen uses a warm family-home illustration with softly animated
  windows, door, clouds and bubbles; reduced-motion preferences are respected.
- Costs, payments, labour count, materials, progress notes, photos, contacts,
  places and project settings sync across devices through authenticated server
  routes using the same Supabase project. A sync indicator appears in the top bar.
- The home screen does not show a personal family roster or family photo.
- **जरूरी नंबर** supports tap-to-call and WhatsApp links. **जगह** can search
  OpenStreetMap or save an address and map pin.
- **कागजात** keeps a local IndexedDB copy of PDFs, images and Office files
  (up to 20 MB per file) and syncs those files to private shared storage.
- **पूरा हिसाब** filters costs and payments by date and exports CSV or a
  printable report. It shows each total separately; it does not calculate an
  amount due from the difference.
- **काम → हमारा घर** contains a 12-stage construction journey. Progress is left
  blank until stage/activity weights and meaningful work records are entered;
  reported and verified progress are distinguished.
- A weekly report is generated from the records entered in the last seven days
  and can be printed or saved as PDF. Cost/payment differences are not shown
  as a verified amount due.
- The home screen has an on-demand Groq project summary and text chat. Hindi
  speech playback uses an installed Hindi voice on the device. Daily WhatsApp
  delivery is not implemented.
- The app has an installable PWA manifest and caches static assets and a generic
  offline screen. Protected pages and project data are not cached for offline use.
- On the first visit, tap to enter; the choice is stored on the device.
- Settings can turn the animated background off. It also becomes static for
  reduced motion, supported data-saving signals and low-end devices, and pauses
  while the app is hidden. Low battery is checked where the browser exposes it;
  browsers do not universally expose the operating system's battery-saver mode.
- Settings also switches between light and dark themes; the choice is stored
  locally on each device.
- Scroll reveals use native scroll timelines where available and an
  IntersectionObserver fallback elsewhere. Reduced-motion settings disable them.
- Construction journey, reports, contacts, places and documents load when opened
  rather than adding all of their code to the initial Home screen.
- Sheets and photo previews keep keyboard focus inside until closed, support
  Escape and return focus to the control that opened them. Existing money and
  progress figures animate on change, with their final values available to
  assistive technology and reduced-motion preferences respected.

## Current scope

This is a shared-PIN app, not individual account management. Everyone with the
six-digit PIN has equal access. Five incorrect attempts from one source are
blocked for 15 minutes using a server-side database rate limit. Keep the PIN out
of source control and configure hosting-level rate limiting for
`/api/access/login` before public deployment as additional protection. Rotating
both `SVAR_APP_PASSWORD` and `SVAR_SESSION_SECRET` invalidates existing sessions.
Supabase's older account-scoped schema remains for the construction guide,
which still requires a Supabase-authenticated project; its UI is not shown in
the shared-password ledger. Keep independent backups of important records.

Contacts, map search, document storage and financial reports are implemented.
The map uses OpenStreetMap/Nominatim search only after a person submits a
search; place queries are sent to that provider.
Payment-to-cost allocations and payment reversals are not implemented yet.
Payments can be edited or deleted from **Costs → Payment history**. Deleting a
payment also deletes any contractor update linked to it after confirmation.
Editing a linked payment leaves the contractor update unchanged; other
manually entered contractor balances are not recalculated in either case.
Review the balance and enter a corrected update when needed.

### Contractor money and labour

A cost records the price of work or materials; a payment records money given to
someone. Their overall totals do not establish an amount due. In payment
forms, choose Ak, Varun, Shivam or another person under **Paid by**.
Use **ArunJi payment / update** to enter the total money currently with ArunJi.
Optionally enter money given now, the number of
labourers, the amount to pay for work and a work note. Money given is recorded
as a payment; the amount for work is a note, not an automatic cost.
The payer is optional and applies only when money is given.

The home screen shows the most recently dated contractor update for ArunJi,
including updates previously saved under another name. Those names remain
visible in the history. Calculate and enter the total money left with ArunJi
after paying labour; the app does not calculate it. Updates can be recorded
without a new payment.
Earlier payments and labour records remain available but are not used to
guess the current amount. A regular payment does not update ArunJi's amount;
use **ArunJi payment / update** instead. Labour days are not calculated or
recorded.

## Supabase and Groq setup

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the
   Supabase project. The service-role key is server-only and must never use a
   `NEXT_PUBLIC_` prefix.
3. Set `SVAR_APP_PASSWORD` to exactly six numeric digits and
   `SVAR_SESSION_SECRET` to a random secret of at least 32 characters.
   Generate one with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Apply all seven migrations in `supabase/migrations/` in order. If the first
   five are already applied, apply both
   `20261209020000_secure_shared_access.sql` and
   `20261209030000_shared_password_login_limits.sql`, in that order. If the
   first six are applied, apply only the final login-limits migration.
   The security migration revokes anonymous access to shared state and files;
   the app accesses them through protected server routes.
5. Set `GROQ_KEY` on the server only. Never prefix it with `NEXT_PUBLIC_`.
   `GROQ_MODEL` is optional and defaults to `openai/gpt-oss-20b`.
6. Restart the Next.js development server. Each device must re-enter the shared
   PIN every 24 hours. Use the lock button to end the session sooner. Existing
   sessions from before this change require the PIN again.

The publishable key may remain configured for legacy Supabase components, but
shared-state and file sync use server routes. For Groq, provide server-only
`GROQ_KEY`; `GROQ_MODEL` is optional. No map provider key is required.
`GEOCODER_CONTACT` is optional.

The Groq route checks the signed-in user's claims and reads project,
stage, and activity data through the user's RLS-protected Supabase client. It
does not read financial records. The question and construction progress context
are sent to Groq for the requested response. The guide is advisory only and
cannot edit records. The shared ledger stores a versioned snapshot in
`shared_project_state`; attachments are stored in the private
`svar-shared-files` bucket. The sync client polls the protected API for updates.

## Groq project assistant

The home assistant uses the server-only `GROQ_KEY` and optional `GROQ_MODEL`
described above. It sends the current app snapshot to Groq only when a family
member asks for an update or submits a chat question. This includes project,
work, finance, materials, people/roles/notes, and photo or document metadata.
Direct phone and WhatsApp fields, addresses, photo bytes, family-photo bytes,
and document file contents are excluded. SVAR does not persist assistant
responses or chat history. Hindi speech playback uses the device's installed
Hindi voice through the browser; Groq's TTS does not support Hindi, so speech
is not generated by Groq and no audio is sent to Groq. Check Groq's current data
terms before sending personal project information. The assistant is advisory
and does not change project records.
For Hindi speech, standalone “SVAR” is spoken as “स्वर”; displayed text is
unchanged.

The interface uses the central Hindi/English dictionary in
[`src/lib/translations.ts`](./src/lib/translations.ts).
