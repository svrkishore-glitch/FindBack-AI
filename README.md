# FindBack AI

**Lost something? Let AI find it.**

FindBack AI is a campus and event Lost & Found operations platform built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase. It separates public lost-and-found listings from private ownership verification details, supports private photo uploads, computes deterministic match suggestions, and requires human review before releasing finder contact information.

---

## Implemented Features

- **Light & Dark Theme System:** Centralized CSS design tokens (`#F7F8FA` / `#101318`) with `localStorage` persistence and zero-flash initialization.
- **Email Authentication (`Supabase Auth`):** Sign up (`/signup`), sign in (`/login`), password recovery (`/forgot-password`), profile management (`/profile`), sign out, session persistence via Next.js 16 `src/proxy.ts`, and `/auth/callback` code exchange.
- **Lost & Found Reporting:** Validated Lost and Found submission forms with duplicate-submission prevention and optional photo upload (JPEG, PNG, WebP, max 5 MB) to a private `item-photos` Supabase Storage bucket.
- **Database-Backed Listings & Detail Pages:** `/lost-items`, `/found-items`, and `/items/[id]` with search, category filtering, sorting, owner status management (`resolved`, `withdrawn`, `open`), and owner-only deletion.
- **Gemini 3-Agent AI Pipeline (`@google/genai`, `gemini-4-hydrogen`):**
  - **Agent 1 (Item Analysis):** `/api/ai/analyze-item` extracts structured category, object type, dominant colors, brand/model, and distinctive features into `item_ai_analyses`.
  - **Agent 2 (Matching Agent):** Combines category (`20%`), description (`35%`/`30%`), location (`20%`/`15%`), time proximity (`20%`/`15%`), and AI-extracted visual attributes (`20%` when available), with clearly labeled deterministic fallback when Gemini is unavailable.
  - **Agent 3 (Verification Support):** `/api/ai/verification-questions` generates 2–3 non-leaking ownership verification questions from private finder notes into `item_verification_questions` without ever exposing answers.
- **Ownership Verification Workflow (`/verification`):** Claimants submit distinguishing proof on found items; found-item owners compare proof side-by-side against their private details and approve or reject claims via `review_claim()`. Contact details are disclosed only after approval via `get_approved_claim_contact()`.
- **Dashboard & Activity (`/`, `/activity`):** Live aggregate counts via `get_campus_stats()`, top match preview, recent reports, and user-scoped activity timeline.

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, Turbopack, `src/proxy.ts`)
- **Language:** TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4 + CSS custom properties
- **Icons:** `lucide-react`
- **Backend / Database / Auth / Storage:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Testing:** Node.js built-in test runner (`node --experimental-strip-types --test`)

---

## Application Architecture

```text
src/
├── app/
│   ├── activity/page.tsx        # Authenticated user activity timeline
│   ├── auth/callback/route.ts   # Supabase email/auth callback handler
│   ├── found-items/page.tsx     # Found items directory & report form
│   ├── items/[id]/page.tsx      # Item detail, owner controls & claim submission
│   ├── login/page.tsx           # Email Sign In / Sign Up
│   ├── lost-items/page.tsx      # Lost items directory & report form
│   ├── matches/page.tsx         # Deterministic lost-vs-found match suggestions
│   ├── verification/page.tsx    # Owner claim review & approved contact reveal
│   ├── globals.css              # Centralized light/dark CSS variables
│   ├── layout.tsx               # Root layout (ThemeProvider, AuthProvider, AppShell)
│   └── page.tsx                 # Operations dashboard
├── components/                  # Reusable UI components
├── lib/
│   ├── matching/engine.ts       # Deterministic matching algorithm
│   ├── supabase/                # Browser, server, env, and storage helpers
│   └── validation/reports.ts    # Form validation rules
├── proxy.ts                     # Next.js 16 session refresh proxy
└── types/findback.ts            # Shared TypeScript interfaces
supabase/
└── migrations/
    ├── 202612090001_initial_schema.sql
    └── 202612090002_storage_item_photos.sql
```

---

## Database Schema & Security Design

### Core Tables
1. **`public.profiles`:** Linked to `auth.users(id)` via `on_auth_user_created` trigger.
2. **`public.items`:** Public listing metadata (`report_type`, `title`, `category`, `description`, `location`, `incident_at`, `image_path`, `status`).
3. **`public.item_private_details`:** Sensitive `distinguishing_features`, `contact_method`, and `contact_value` — strictly readable/writable only by the item `owner_id`.
4. **`public.claims`:** Ownership verification requests (`found_item_id`, `lost_item_id`, `claimant_id`, `proof_description`, `additional_message`, `status`).

### Row Level Security (RLS) & RPCs
- **Anonymous browsing:** `anon` has zero access to base tables (`profiles`, `items`, `item_private_details`, `claims`) and reads only `public.public_items` (a view projecting open/matched listings **without** `owner_id` or private fields).
- **Private contact release:** `public.get_approved_claim_contact(p_claim_id)` (`SECURITY DEFINER SET search_path = public`) verifies `auth.uid() = claimant_id` and `claims.status = 'approved'` before returning `contact_method` and `contact_value`.
- **Claim review:** `public.review_claim(p_claim_id, p_decision)` (`SECURITY DEFINER SET search_path = public`) verifies the caller owns `found_item_id`, updates claim status, and marks matched items `resolved` when approved.
- **Private storage (`item-photos`):** Non-public bucket (`5 MB` limit; JPEG, PNG, WebP only) accessed via time-limited signed URLs for authenticated users.

---

## Environment Variables

Configure `.env.local` (ignored by Git via `.gitignore`):

- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Your Supabase publishable/anon key
- `GEMINI_API_KEY` — *(Optional, server-side only)* Google Gemini API key for `@google/genai` (`gemini-4-hydrogen`). Never prefix with `NEXT_PUBLIC_`.

Never place a service-role or secret key in `.env.local` under `NEXT_PUBLIC_` or in client-side code.

---

## Local Setup & Supabase Configuration

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Apply database & storage migrations in Supabase:**
   - Open your Supabase Dashboard → **SQL Editor**.
   - Run [setup_all.sql](supabase/setup_all.sql) (which applies `202612090001_initial_schema.sql` and `202612090002_storage_item_photos.sql`).
   - Run [202612090003_ai_analysis.sql](supabase/migrations/202612090003_ai_analysis.sql) for the AI analysis and verification-question tables.
3. **Configure Supabase Authentication:**
   - In Supabase Dashboard → **Authentication → URL Configuration**:
     - Set **Site URL** to your production Vercel URL (e.g. `https://<your-app>.vercel.app`).
     - Add `http://localhost:3000/auth/callback` and `https://<your-app>.vercel.app/auth/callback` to **Redirect URLs**.
4. **Deploy to Vercel (Production):**
   - Import `svrkishore-glitch/FindBack-AI` (branch `main`) in Vercel.
   - Configure environment variables in Vercel Project Settings:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
     - `GEMINI_API_KEY` (server-side only)
   - Trigger production deployment.
5. **Run locally:**
   ```bash
   npm run dev
   ```

---

## Testing & Verification

```bash
npm test            # Unit tests for matching engine, report validation, and image validation
npm run lint        # ESLint
npx tsc --noEmit    # TypeScript type checking
npm run build       # Production build
```

---

## Known Limitations

- **Supabase SQL migrations:** Created in `supabase/migrations/` and ready to run, but not yet executed remotely because no Supabase CLI session or administrative key is present in this environment.
- **Visual image matching:** Photographs are stored privately and displayed to authenticated users, but automated visual similarity scoring requires a future Gemini vision integration.
