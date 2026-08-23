# Super App Parkir — Government Variant

Multi-site parking management for Dinas Perhubungan deployments (Kota Bogor, Kota Depok, etc.). Part of the Super App Parkir ecosystem built by PT Adikara Nusantara Teknologi; the private/valet variant lives in a separate repo.

This is Phase 0 + Phase 1 + Phase 2 of the build roadmap: the backend core and both frontend apps are working end to end against a real Postgres database. Payment gateway integration (QRIS via Midtrans/Xendit) and production deployment are the next phases.

## What's here

- **`backend/`** — Node.js/Express + Socket.io API, PostgreSQL via Drizzle ORM. Auth, multi-site management, plate/owner records with loyalty tracking, configurable tiered tariff engine, entry/exit transactions with real-time broadcast, monthly platform billing (Rp200/transaction).
- **`apps/superadmin/`** — React app for Dinas Perhubungan admins: manage sites, configure tariffs, watch live occupancy, generate/view platform invoices.
- **`apps/petugas/`** — React app for field staff: look up or register a plate, check vehicles in/out, print the struk (receipt).

## Why Drizzle instead of Prisma

The original design used Prisma. It was swapped for Drizzle ORM during Phase 0 because Prisma's native query-engine binaries could not be downloaded in the build sandbox. Drizzle is pure JS/SQL with no native binary dependency, and behaves identically on any real host — this is a strict improvement, not a compromise.

## Local setup

Requires Node 20+ and a PostgreSQL 14+ instance.

```bash
npm install                     # installs all workspaces (backend + both apps)

cp backend/.env.example backend/.env
# edit backend/.env with your real DATABASE_URL and a real JWT_SECRET

cp apps/superadmin/.env.example apps/superadmin/.env
cp apps/petugas/.env.example apps/petugas/.env

cd backend
npm run db:generate             # generates SQL migration from src/db/schema.js (already committed under drizzle/)
npm run db:migrate              # applies migrations to DATABASE_URL
node src/db/seed.js             # creates one sample site + a superadmin and petugas login + the example tariff scheme
```

Then, from the repo root, run each app in its own terminal:

```bash
npm run dev:backend             # http://localhost:4000
npm run dev:superadmin          # http://localhost:5173
npm run dev:petugas             # http://localhost:5174
```

Seeded logins (from `node src/db/seed.js`):
- Superadmin: `081200000001` / `admin123`
- Petugas: `081200000002` / `petugas123`

## Tariff scheme

Configurable per site as JSON, e.g. the example values requested for the parking business:

```json
{ "perHour": 3000, "upTo6h": 6000, "upTo12h": 9000, "upTo24h": 12000, "extraDay": 12000 }
```

Fare calculation logic lives in `backend/src/services/tariffEngine.js`, with unit tests in the same folder (`npm test` inside `backend/`).

## Roadmap

See the `super-app-parkir-build-roadmap.md` doc in the `parking-app` project on claude.ai for the full phased plan (backend core → private-variant frontend → billing/QRIS → gov frontend → deploy). This repo covers the government variant specifically.

## Next steps

1. Real QRIS payment integration (Midtrans or Xendit) behind `POST /api/billing/generate` and a "Bayar Tagihan" flow.
2. Deploy: Postgres + backend on Railway/Render, both frontends on Vercel — check whether the government contract requires Indonesian-soil hosting before picking a host.
3. Barcode rendering on the receipt (currently a placeholder) and printer integration.
4. Role/permission refinement (site-scoped superadmins, audit log).
