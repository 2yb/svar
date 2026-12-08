# SVAR

SVAR is a Hindi-first, mobile-friendly family construction ledger for recording
house expenses, payments, daily labour, materials, progress updates, photos and
places.

> **Repository description:** Hindi-first construction management with a shared
> password for expenses, payments, materials, progress and photos.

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
    UI --> Route[Legacy server route<br/>construction guide]
    Route -->|User-scoped, RLS-protected reads| DB
    Route -->|Server-side API request| Groq[Groq LLM API]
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
- The home screen intentionally shows no budget, spending, or payment totals.
- The wordmark and its accessible text fallback read **SVAR**.
- The home screen uses a warm family-home illustration with softly animated
  windows, door, clouds and bubbles; reduced-motion preferences are respected.
- Expenses, payments, labour count, materials, progress notes, photos, contacts,
  places and project settings sync across devices through authenticated server
  routes using the same Supabase project. A sync indicator appears in the top bar.
- The home screen does not show a personal family roster or family photo.
- **जरूरी नंबर** supports tap-to-call and WhatsApp links. **जगह** can search
  OpenStreetMap or save an address and map pin.
- **कागजात** keeps a local IndexedDB copy of PDFs, images and Office files
  (up to 20 MB per file) and syncs those files to private shared storage.
- **पूरा हिसाब** filters expenses and payments by date and exports CSV or a
  printable report. It shows each total separately; it does not calculate an
  amount due from the difference.
- **काम → हमारा घर** contains a 12-stage construction journey. Progress is left
  blank until stage/activity weights and meaningful work records are entered;
  reported and verified progress are distinguished.
- A weekly report is generated from the records entered in the last seven days
  and can be printed or saved as PDF. Expense/payment differences are not shown
  as a verified amount due.
- The app has an installable PWA manifest and caches static assets only. Protected
  pages are not cached for offline use.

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
Payment-to-expense allocations and payment reversals are not implemented yet.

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
6. Restart the Next.js development server. Each device enters the shared PIN
   once; the session lasts 30 days. Use the lock button to end it.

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

The interface uses the central Hindi/English dictionary in
[`src/lib/translations.ts`](./src/lib/translations.ts).
