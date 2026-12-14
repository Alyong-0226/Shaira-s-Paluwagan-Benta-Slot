# Shaira's Paluwagan and Benta Slot

Admin-only web app for running paluwagan (rotating savings) groups and Benta Slot (selling a member's future payout).
Only the Admin signs in. Members and buyers never log in; they send proof of payment through Messenger and the Admin records it.

- **User manual:** [`docs/USER-MANUAL.md`](docs/USER-MANUAL.md)
- **System memory / how it works:** [`docs/PROJECT-MEMORY.md`](docs/PROJECT-MEMORY.md)

## Tech

- Next.js 16 (App Router), React 19, Tailwind v4, TypeScript
- Supabase: Postgres database + Auth (the Admin login)
- Hosted on Vercel

## Run locally

```bash
npm ci
cp .env.example .env.local   # then fill in the two Supabase values
npm run dev
```

Open http://localhost:3000 and sign in with username `admin` and the Admin password.

## Environment variables

| Name | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API > Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API Keys > Publishable key |

Both are safe in the browser: the database only lets the signed-in Admin read or write (row level security + an `admins` table).
Set them in Vercel (Project > Settings > Environment Variables) for Production and Preview.

## Database setup (new Supabase project only)

1. Supabase > SQL Editor: run `supabase/migrations/0001_init.sql`, then `0002_hardening.sql`.
2. Run `supabase/create-admin.sql` after replacing `CHANGE-ME-123` with a strong password.
3. Sign in as `admin` and change the password in Settings.

## Checks

```bash
npx tsc --noEmit
npx eslint src
npm run build
```
