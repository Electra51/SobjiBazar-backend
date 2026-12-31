# Pachmisheli — Multi-Vendor Grocery Marketplace (Backend)

Production-style REST API for **Sobji Bazar**, a multi-vendor grocery marketplace where customers shop fresh groceries from local sellers, and sellers manage stores, products, orders, and weekly offers from their own dashboard.

- **Backend (this repo):** https://sobji-bazar-backend.vercel.app
- **Frontend:** https://sobji-bazar-chi.vercel.app
- **Full project documentation (APIs, workflows, ER diagram):** [`docs/PROJECT_DOCUMENTATION.md`](docs/PROJECT_DOCUMENTATION.md)

---

## Features

### Customer
- Browse products, categories, banners and weekly discounts (public APIs)
- Register with email + password and verify email with a 6-digit OTP
- Sign in with email/password or Google OAuth
- **Guest cart** (localStorage) with server-side price preview — add items without login
- **Guest wishlist** (localStorage) with `/wishlist` page
- Only **CUSTOMER** accounts can purchase (cart/address/checkout/order APIs restricted to customers; seller/admin accounts cannot buy)
- Customer accounts cannot apply to become sellers — new sellers must register through the seller onboarding flow with a new seller account
- Addresses, delivery slots, order placement, order history, cancellation
- Verified-purchase product reviews (only for delivered order items)

### Seller
- Public benefits + FAQ landing page and 6-step seller onboarding wizard:
  account → email OTP → store info (logo) → contact & business details (trade license, NID) → review & submit → admin verification
- Seller dashboard: products, orders, reviews, weekly offers, store settings, profile
- Product upload with Cloudinary images, rich product information, grocery attributes, single default variant, low-stock threshold
- Products go live immediately after upload; admin can hide/show faulty products
- Read-only seller order view: sold products (image/name/quantity/price), live delivery status and earnings; delivery steps are fully managed by the admin team
- Automatic stock restore when a seller package is cancelled
- **Earnings & payouts dashboard (weekly cycle)**: delivered units sold, gross sales, commission deducted, net earnings, pending/paid payouts and top-selling products
- Weekly discount requests (admin approval required)

### Admin
- Dashboard overview with users/sellers/products/categories/hidden-product stats
- Seller application approve/reject (creates store, upgrades user role, sends notification/email)
- Seller management
- Category management (image upload, hide/show, delete with Cloudinary cleanup, top categories by product count)
- Product oversight — hide/show, feature on homepage
- **Order & delivery management**: update each seller package status (`CONFIRMED → PACKING → READY → OUT_FOR_DELIVERY → DELIVERED` or cancel) or use order-level bulk actions (`Confirm order`, `Out for delivery`, `Delivered`), see per-package payment/settlement state
- **Seller payouts**: eligible delivered earnings (net of commission), record payouts with method/reference/note, payout history, edit seller commission rate
- Delivery slot management, review moderation
- Weekly discount management (direct create, approve/reject seller requests, pause/resume, delete)
- Homepage banner management — hero slides, promo cards, multi-image gallery for wide promo card
- User management (activate/suspend)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 24, TypeScript (ESM, NodeNext), Express 5 |
| Database | PostgreSQL (Prisma Postgres), Prisma 7 with `@prisma/adapter-pg` |
| Auth | Better Auth 1.7 (email/password + Google OAuth, Email OTP) + custom JWT access/refresh cookies |
| Validation | Zod 4 |
| File uploads | Multer + Cloudinary |
| Email | Nodemailer + EJS templates |
| Deployment | Vercel Serverless Functions |
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn-style UI |

---

## Project Structure

```text
sobjibazar-backend/
├── docs/
│   └── PROJECT_DOCUMENTATION.md   # Full API reference, workflows, ER diagram
├── prisma/
│   ├── schema/                    # Multi-file Prisma schema
│   └── migrations/                # PostgreSQL migrations
├── src/
│   ├── app/
│   │   ├── config/                # env, cloudinary, multer, origins (CORS)
│   │   ├── interfaces/
│   │   ├── lib/                   # prisma client, Better Auth config
│   │   ├── middleware/            # checkAuth (RBAC), error handler, notFound
│   │   ├── module/                # Feature modules (controller/service/route/interface)
│   │   │   ├── address/  admin/     auth/      banner/
│   │   │   ├── cart/     category/  delivery-slot/
│   │   │   ├── notification/ order/ payout/  product/  review/
│   │   │   ├── seller/   user/      weekly-discount/
│   │   ├── routes/index.ts        # Mounts all modules under /api/v1
│   │   ├── shared/                # AppError, catchAsync, sendResponse, customer helper
│   │   ├── templates/             # EJS email/redirect templates
│   │   ├── utils/                 # seed, email, jwt, cookie, token, slug
│   │   └── app.ts                 # Express app (CORS, cookies, routes)
│   ├── generated/prisma/          # Prisma client (generated, gitignored)
│   └── server.ts                  # HTTP server entry
├── package.json
├── prisma7.config.ts
└── tsconfig.json
```

---

## Quick Start (Backend)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

Create `.env` in the project root. Required keys:

```env
NODE_ENV=development
PORT=5000

DATABASE_URL=postgresql://...
BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=...

ACCESS_TOKEN_SECRET=...
REFRESH_TOKEN_SECRET=...
ACCESS_TOKEN_EXPIRES_IN=1h
REFRESH_TOKEN_EXPIRES_IN=7d
BETTER_AUTH_SESSION_TOKEN_EXPIRES_IN=7d
BETTER_AUTH_SESSION_TOKEN_UPDATE_AGE=1d

# SMTP email (OTP + notifications)
EMAIL_SENDER_SMTP_USER=...
EMAIL_SENDER_SMTP_PASS=...
EMAIL_SENDER_SMTP_HOST=...
EMAIL_SENDER_SMTP_PORT=...
EMAIL_SENDER_SMTP_FROM=...

# Google OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_CALLBACK_URL=...
FRONTEND_URL=http://localhost:3000

# Cloudinary image uploads
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

# Optional: extra comma-separated CORS origins
# CORS_ORIGINS=https://your-preview.vercel.app
```

Optional admin seed overrides: `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

### 3. Generate Prisma client & apply migrations

```bash
pnpm exec prisma migrate deploy
pnpm exec prisma generate
```

### 4. Seed admin + default homepage banners

```bash
pnpm seed
```

Default admin (if env not overridden): `admin@sobjibazar.com` / `Admin@12345` — change after first login.

### 5. Run development server

```bash
pnpm dev
```

API base URL: `http://localhost:5000/api/v1`  
Health/root: `GET http://localhost:5000/`

### Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | `tsx watch src/server.ts` |
| `pnpm build` | `prisma generate` + `tsc` + copy EJS templates to `dist` |
| `pnpm start` | `node dist/src/server.js` |
| `pnpm seed` | Seed admin + default banners (idempotent) |
| `pnpm generate` | `prisma generate` |
| `pnpm migrate` | `prisma migrate dev` |
| `pnpm studio` | Prisma Studio |

---

## Frontend Connection

The frontend lives in a separate repository (`sobuj-bazar`, Next.js 16).

- Local frontend `.env.local`:
  ```env
  NEXT_PUBLIC_API_URL=http://localhost:5000
  ```
- Production frontend (Vercel): set `NEXT_PUBLIC_API_URL=https://sobji-bazar-backend.vercel.app`
- The frontend proxies `/api/*` through Next.js rewrites → backend, so browser requests are **same-origin** and auth cookies stay first-party (works even with third-party cookie blocking).

---

## Deployment (Vercel)

### Backend (Vercel)

1. **Build Command:** `pnpm build` (runs `prisma generate` + `tsc` + copies templates)
2. **Output Directory:** `dist` (entry `dist/src/server.js`)
3. **Environment variables:**
   - All variables from `.env` above
   - `NODE_ENV=production`
   - `BETTER_AUTH_URL=https://sobji-bazar-backend.vercel.app`
   - `FRONTEND_URL=https://sobji-bazar-chi.vercel.app`
4. CORS + Better Auth trusted origins are resolved from [src/app/config/origins.ts](src/app/config/origins.ts):
   - allowed origins include `FRONTEND_URL`, `BETTER_AUTH_URL`, localhost, `CORS_ORIGINS`, and `https://sobji-bazar*.vercel.app`
5. Prisma generator is configured for ESM (`moduleFormat = "esm"`, `importFileExtension = "js"`) and all source imports use `.js` extensions — required for Node ESM on Vercel.
6. Database pooling: [src/app/lib/prisma.ts](src/app/lib/prisma.ts) uses a small `pg.Pool` (`max: 1` on serverless, `max: 3` locally) to respect remote Postgres connection limits.

### Frontend (Vercel)

- Set `NEXT_PUBLIC_API_URL=https://sobji-bazar-backend.vercel.app` in Project Settings → Environment Variables and redeploy (required for server-side rendering + Next rewrite proxy destination).
- `next.config.ts` rewrites `/api/:path*` → `${NEXT_PUBLIC_API_URL}/api/:path*`.

---

## API Overview

All application endpoints are prefixed with `/api/v1`. Every response follows:

```json
{ "success": true, "message": "...", "data": {} }
```

Authenticated routes accept HttpOnly cookies (`accessToken`, `refreshToken`, `better-auth.session_token`) set at login, and return:

```json
{ "success": false, "message": "...", "error": { "statusCode": 401 } }
```

Modules: `auth`, `seller`, `category`, `product`, `cart`, `order`, `payout`, `address`, `delivery-slot`, `review`, `notification`, `weekly-discount`, `banner`, `admin`.

👉 **Complete API reference, business logic, workflows, state machines and ER diagram:** [`docs/PROJECT_DOCUMENTATION.md`](docs/PROJECT_DOCUMENTATION.md)

---

## Business Rules (Quick Reference)

| Rule | Value |
|---|---|
| Delivery fee | ৳50; free when subtotal ≥ ৳1000 |
| Seller commission | Per-seller `commissionRate` (default 10%), computed on discounted subtotal |
| Delivery flow | Seller order view is read-only (no status update API). Admin delivery team controls the full path `PLACED → CONFIRMED → PACKING → READY → OUT_FOR_DELIVERY → DELIVERED` / cancel, plus order-level bulk actions (`CONFIRM`, `OUT_FOR_DELIVERY`, `DELIVERED`) that update all store packages together without waiting for seller READY |
| Parent order status | All packages delivered/cancelled → `DELIVERED`; all cancelled → `CANCELLED`; otherwise least-advanced active package status |
| Buyer role | Only `CUSTOMER` role can use cart, address, checkout and order APIs; seller/admin cannot purchase |
| Bilingual content | Bangla UI via `/bn` next-intl routes; DB content supports optional Bangla fields (`Category.nameBn`, `Product.nameBn/descriptionBn`, `Banner.*Bn`, `OrderItem.productNameBn`) with English fallback |
| Seller application role | Only accounts registered via seller onboarding (`isSellerApplicant=true`) can apply; existing customer accounts are blocked from becoming sellers |
| Seller payouts | Weekly admin settlement via `/payout/admin/pay` (bKash/Nagad/Bank/Cash/Manual); only delivered packages after commission are payable |
| Seller settlement | Delivered `SellerOrder` → payment marked `PAID` + settlement `ELIGIBLE`; admin payout marks it `PAID` with payout record |
| Payout formula | `commissionAmount = round2(subtotal × commissionRate/100)`; `sellerEarning = round2(subtotal − commissionAmount)`; only delivered packages are payable |
| Product listing | Auto-published (`APPROVED`) on seller create/update; admin can hide/show |
| Product variants | Single default variant enforced (label, unit, price, MRP ≥ price, stock) |
| Weekly discount | Percentage (≤ 90%) or fixed (< lowest variant price); no overlapping active/pending offer per product |
| Order cancellation | Customer: only `PLACED`/`CONFIRMED` whole orders before any delivery; Seller: up to `PACKING` (or `READY` via admin); restores stock |
| Delivery slot | Capacity check per date; slot optional |
| Review | Only delivered order items, one review per item \(order item\) |
| Auth cookies | `SameSite=None; Secure` in production, `Lax` in development; access cookie 1 day, refresh/session cookies 7 days |

---

## Related Documentation

- [`docs/PROJECT_DOCUMENTATION.md`](docs/PROJECT_DOCUMENTATION.md) — architecture, ER diagram, every API endpoint, workflows, frontend architecture, deployment and troubleshooting.
