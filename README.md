# SVAR

SVAR is a Hindi-first, mobile-friendly family construction ledger for recording
house expenses, payments, daily labour, materials, progress updates, photos and
places.

> **Repository description:** Hindi-first family construction management for
> expenses, payments, materials, progress, photos and secure manual backups.

## Full-stack architecture

```mermaid
flowchart TD
    Family[Family members] --> Web[SVAR web app]
    Hosting[Vercel] --> Web
    Web --> UI[Next.js App Router<br/>React, TypeScript, Tailwind CSS, DaisyUI]
    UI <--> Local[(Browser storage<br/>local records and documents)]
    UI --> Auth[Supabase Auth]
    UI --> Backup[Explicit manual backup and restore]
    Backup --> DB[(Supabase PostgreSQL<br/>RLS-protected project data)]
    Backup --> Storage[(Private Supabase Storage)]
    UI --> Route[Next.js server route<br/>construction guide]
    Route -->|User-scoped, RLS-protected reads| DB
    Route -->|Server-side API request| Groq[Groq LLM API]
    UI --> Maps[OpenStreetMap / Nominatim<br/>place search]
```

SVAR is local-first: ordinary records stay in the browser unless a family
member explicitly backs them up. The construction guide is a separate,
server-side feature; its Groq key is never sent to the browser.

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
- Expenses, payments, labour count, materials, progress notes, photos and named
  places are stored in this browser on this device.
- After signing in, use **बाकी → सेटिंग्स → क्लाउड में बैकअप** to manually
  create a private Supabase project backup or restore one on another device.
  The app never syncs or overwrites cloud data automatically; revision checks
  prevent a stale local copy from replacing a newer backup.
- **जरूरी नंबर** supports tap-to-call and WhatsApp links. **जगह** can search
  OpenStreetMap or save an address and map pin.
- **कागजात** stores PDFs, images and Office files in this browser's private
  IndexedDB storage (up to 20 MB per file). Files are included only when a
  family member starts a manual cloud backup.
- **पूरा हिसाब** filters expenses and payments by date and exports CSV or a
  printable report. It shows each total separately; it does not calculate an
  amount due from the difference.
- **काम → हमारा घर** contains a 12-stage construction journey. Progress is left
  blank until stage/activity weights and meaningful work records are entered;
  reported and verified progress are distinguished.
- A weekly report is generated from the records entered in the last seven days
  and can be printed or saved as PDF. Expense/payment differences are not shown
  as a verified amount due.
- The app has an installable PWA manifest and a small offline shell cache.

## Current scope

This remains a local-first frontend MVP, not a production ledger. Supabase
email/password authentication, a project-scoped PostgreSQL schema with RLS,
session refresh, and a server-only Groq construction guide are scaffolded.
Configure the services below before using them. Financial records, photos and
the construction journey are **not automatically synchronized** to Supabase;
manual backups include the local project snapshot and attachments. The guide
reads only normalized construction records stored in the signed-in Supabase
project. Do not use the device-local prototype as the only copy of financial
records.

Local contacts, map search, document storage and financial reports are
implemented. Their records remain on this device unless a family member
explicitly backs them up. The map uses OpenStreetMap/Nominatim search only
after a person submits a search; place queries are sent to that provider.
Payment-to-expense allocations and payment reversals are not implemented yet.

## Supabase and Groq setup

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   from the Supabase project. The legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` name is
   also accepted. These client keys are safe to expose when RLS is enabled.
3. Apply all four migrations in `supabase/migrations/` to the Supabase project.
   They add the project-scoped construction schema, secondary-module tables,
   audit triggers, private media buckets with project-role storage policies,
   and revision-checked cloud backups with RLS. Configure Supabase Auth
   email/password and allowed application URLs in the Supabase dashboard.
4. Set `GROQ_KEY` on the server only. Never prefix it with `NEXT_PUBLIC_`.
   `GROQ_MODEL` is optional and defaults to `openai/gpt-oss-20b`.
5. Restart the Next.js development server. Login and account creation are under
   **बाकी → सेटिंग्स → Shared login and cloud**. The construction guide requires
   a signed-in account and a project containing Supabase stage/activity rows.

The Supabase project URL and publishable key are the only Supabase values
needed in `.env.local`; do not use or expose a service-role key. For Groq,
provide a server-only `GROQ_KEY`; `GROQ_MODEL` is optional. No map provider key
is required. `GEOCODER_CONTACT` is optional.

The Groq route checks the signed-in user's claims and reads project,
stage, and activity data through the user's RLS-protected Supabase client. It
does not accept progress snapshots from the browser and does not read financial
records. The question and construction progress context are sent to Groq for
the requested response. The guide is advisory only and cannot edit records.
Manual backups store a private, version-checked project snapshot with site
photos in `site-media`, material photos in `material-media`, receipts in
`receipts`, and other documents in `house-documents`. Backups are explicit,
not continuous or real-time multi-device sync. The guide reads normalized
journey tables, not the backup snapshot.

The interface uses the central Hindi/English dictionary in
[`src/lib/translations.ts`](./src/lib/translations.ts).
