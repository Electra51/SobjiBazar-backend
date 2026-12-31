# Sobji Bazar — Project Documentation

This document explains **how the entire Sobji Bazar system works**: architecture, database/ER diagram, authentication, every REST API, business logic, order and payment flow, seller onboarding, weekly discounts, homepage banner system, frontend architecture, and deployment.

- **Backend API:** https://sobji-bazar-backend.vercel.app
- **Frontend:** https://sobji-bazar-chi.vercel.app
- **Backend repository:** `sobjibazar-backend` (Express 5 + TypeScript ESM + Prisma 7 + PostgreSQL)
- **Frontend repository:** `sobuj-bazar` (Next.js 16 App Router + React 19 + Tailwind CSS v4)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture](#2-architecture)
3. [Roles & Permission Matrix](#3-roles--permission-matrix)
4. [Database & ER Diagram](#4-database--er-diagram)
5. [Authentication & Session Flow](#5-authentication--session-flow)
6. [Seller Onboarding Workflow](#6-seller-onboarding-workflow)
7. [Product Management Workflow](#7-product-management-workflow)
8. [Categories & Banners](#8-categories--banners)
9. [Cart & Wishlist (Guest + Logged-in)](#9-cart--wishlist-guest--logged-in)
10. [Checkout & Order Lifecycle](#10-checkout--order-lifecycle)
11. [Weekly Discount Engine](#11-weekly-discount-engine)
12. [Reviews, Notifications, Delivery Slots & Addresses](#12-reviews-notifications-delivery-slots--addresses)
13. [Admin Dashboard](#13-admin-dashboard)
14. [API Reference](#14-api-reference)
15. [Frontend Architecture](#15-frontend-architecture)
16. [Business Rules & Formulas](#16-business-rules--formulas)
17. [Environment Variables](#17-environment-variables)
18. [Deployment (Vercel)](#18-deployment-vercel)
19. [Troubleshooting](#19-troubleshooting)
20. [Future Improvements](#20-future-improvements)

---

## 1. System Overview

Sobji Bazar is a **multi-vendor grocery marketplace**:

- Customers browse products from many local sellers, add to a guest cart/wishlist, and sign in only when they want to checkout.
- Sellers apply to open a store, get verified by admin, upload products (one default variant per product, grocery-specific attributes), manage stock/orders, and request weekly discounts.
- Admin verifies sellers, manages categories/banners/users/delivery slots, hides faulty products, features products on the homepage, moderates reviews, and manages weekly offers.

**Core domain concepts**

| Concept | Meaning |
|---|---|
| User | Better Auth account (`CUSTOMER`/`SELLER`/`ADMIN`) |
| Customer | Buyer profile linked 1:1 to User (`Customer.id`) |
| Seller | Store profile linked 1:1 to User; created only after admin approves a `SellerApplication` |
| Product | Seller's item (single default variant, images, rich attributes, visibility & featured flags) |
| WeeklyDiscount | Time-bound percentage/fixed discount on a product (approved by admin) |
| Banner | Homepage hero slides & promo cards (admin-managed, multi-image gallery for wide promo card) |
| Cart | Persistent customer cart; guests use localStorage + stateless preview |
| Order → SellerOrder → OrderItem | One customer order split per seller for commission/status tracking |
| DeliverySlot | Time window with per-date booking capacity |

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph Client["Browser"]
    UI[Next.js 16 App Router<br/>Storefront • Auth • Seller/Admin Dashboard]
    LS[(localStorage<br/>guest cart + wishlist)]
  end

  subgraph FE["Vercel — Frontend"]
    NEXT[Next.js Server<br/>SSR/RSC fetches + /api/* rewrite proxy]
  end

  subgraph BE["Vercel — Backend"]
    EX[Express 5 API<br/>/api/v1 + Better Auth /api/auth]
    MW[Middleware<br/>CORS • cookies • checkAuth RBAC • error handler]
    MOD[Modules<br/>auth/seller/category/product/cart/order/review/<br/>delivery/banner/weekly-discount/notification/admin]
  end

  subgraph Infra["External Services"]
    DB[(PostgreSQL<br/>Prisma Postgres)]
    CL[Cloudinary<br/>images/logos/banners]
    SMTP[SMTP Email<br/>OTP + notifications]
    GOOGLE[Google OAuth]
  end

  UI -->|same-origin /api/*| NEXT
  UI --> LS
  NEXT -->|rewrite proxy| EX
  NEXT -->|SSR direct fetch| EX
  EX --> MW --> MOD
  MOD --> DB
  MOD --> CL
  MOD --> SMTP
  EX --> GOOGLE
```

**Request flow (client):**

1. Browser calls same-origin `/api/v1/...` (e.g. `https://sobji-bazar-chi.vercel.app/api/v1/product`).
2. Next.js `rewrites()` in `next.config.ts` proxies to `${NEXT_PUBLIC_API_URL}/api/:path*` (backend).
3. Because cookies are first-party on the frontend domain, auth works in every browser without CORS or third-party cookie issues.
4. Server Components (SSR/RSC) use the absolute `NEXT_PUBLIC_API_URL` directly.
5. Backend sets `Set-Cookie` through the proxy → browser stores cookies on frontend host.

**Backend layering** (per module under `src/app/module/<name>/`):

- `*.route.ts` — Express routes + `checkAuth(Role...)` guards
- `*.controller.ts` — Parse request (`zod`), call service, `sendResponse`
- `*.service.ts` — Business logic + Prisma queries
- `*.interface.ts` — Zod schemas & TS types

Shared middleware in `src/app/middleware/`:

- `checkAuth(...roles)` — validates Better Auth session cookie (`better-auth.session_token`) or JWT cookie / `Authorization: Bearer`; rejects suspended/deleted/unverified users; attaches `req.user`
- `globalErrorHandler` — maps Zod errors, `AppError`, HTTP errors, Prisma errors (`P2002`, `P2025`, `P2003`, etc.)
- `notFound` — 404 JSON

---

## 3. Roles & Permission Matrix

| Capability | Public | CUSTOMER | SELLER | ADMIN |
|---|---|---|---|---|
| Browse products/categories/banners/weekly discounts | ✅ | ✅ | ✅ | ✅ |
| Cart preview / guest cart merge | preview | ✅ merge + cart | ✅ merge + cart | ❌ |
| Place order / own orders / cancel | ❌ | ✅ | ✅ | ❌ |
| Addresses | ❌ | ✅ | ✅ | ❌ |
| Wishlist (localStorage) | ✅ | ✅ | ✅ | ✅ |
| Apply to become seller | `/seller/apply-guest` (legacy) | ✅ `/seller/apply` | — | ❌ |
| Seller dashboard / products / orders / offers | ❌ | ❌ | ✅ | ❌ |
| Admin panel (users, sellers, categories, products, orders, slots, reviews, discounts, banners) | ❌ | ❌ | ❌ | ✅ |

> Roles live on `User.role` (`CUSTOMER`/`SELLER`/`ADMIN`). Seller application approval upgrades CUSTOMER → SELLER and creates a `Seller` row.

---

## 4. Database & ER Diagram

Prisma schema lives in `prisma/schema/*.prisma` (multi-file schema). PostgreSQL via `@prisma/adapter-pg`.

### 4.1 ER Diagram

```mermaid
erDiagram
    USER ||--o| CUSTOMER : "has buyer profile"
    USER ||--o| SELLER : "has store profile"
    USER ||--o{ SELLER_APPLICATION : "submits"
    USER ||--o{ SELLER_APPLICATION : "reviews (admin)"
    USER ||--o{ PRODUCT : "reviews (admin)"
    USER ||--o{ WEEKLY_DISCOUNT : "requests/reviews"
    USER ||--o{ NOTIFICATION : "receives"

    USER {
      string id PK
      string name
      string email UK
      boolean emailVerified
      string role "CUSTOMER|SELLER|ADMIN"
      string status "ACTIVE|SUSPENDED"
      boolean isDeleted
    }
    CUSTOMER {
      string id PK
      string userId FK
      string name
      string email UK
    }
    SELLER {
      string id PK
      string userId FK
      string name
      string email UK
      float commissionRate
      float minOrderAmount
      boolean isActive
      boolean vacationMode
      boolean isDeleted
    }
    SELLER_APPLICATION {
      string id PK
      string userId FK
      string storeName
      string description
      string logo
      string contactNumber
      string address
      string registrationNumber "trade license"
      string nidNumber
      string status "PENDING|APPROVED|REJECTED"
      string adminNote
      string storeCategoryId FK
    }
    CATEGORY {
      string id PK
      string name UK
      string slug UK
      string image
      boolean isActive
      boolean isDeleted
      string parentId FK
    }
    PRODUCT {
      string id PK
      string name
      string slug UK
      string categoryId FK
      string sellerId FK
      string status "APPROVED"
      boolean isFeatured
      boolean isHiddenByAdmin
      boolean isActive
      boolean isDeleted
      string brand
      int lowStockThreshold
      string storageType "AMBIENT|CHILLED|FROZEN"
      string dietaryType "VEG|NON_VEG|EGG"
      boolean isHalal
    }
    PRODUCT_VARIANT {
      string id PK
      string productId FK
      string label
      string unit "KG|GRAM|PIECE|PACK|LITRE|ML"
      float price
      float mrp
      int stock
      boolean isDefault
      boolean isActive
    }
    PRODUCT_IMAGE {
      string id PK
      string productId FK
      string url
      boolean isPrimary
      int sortOrder
    }
    WEEKLY_DISCOUNT {
      string id PK
      string productId FK
      string sellerId FK
      string discountType "PERCENTAGE|FIXED"
      float discountValue
      datetime startAt
      datetime endAt
      string status "PENDING|APPROVED|REJECTED"
      boolean isActive
    }
    BANNER {
      string id PK
      string type "HERO_SLIDE|PROMO_CARD"
      string theme "dark|light|blue|pink|green"
      string title
      string subtitle
      string image
      string images "gallery array"
      string href
      json meta "badge description price discount"
      int sortOrder
      boolean isActive
    }
    CART ||--o{ CART_ITEM : "contains"
    CUSTOMER ||--o| CART : "owns"
    PRODUCT_VARIANT ||--o{ CART_ITEM : "ordered as"
    CUSTOMER ||--o{ ADDRESS : "has"
    CUSTOMER ||--o{ ORDER : "places"
    ORDER ||--o{ SELLER_ORDER : "split by seller"
    SELLER ||--o{ SELLER_ORDER : "fulfils"
    DELIVERY_SLOT ||--o{ ORDER : "scheduled in"
    SELLER_ORDER ||--o{ ORDER_ITEM : "contains"
    PRODUCT_VARIANT ||--o{ ORDER_ITEM : "snapshot of"
    PRODUCT ||--o{ REVIEW : "reviewed in"
    CUSTOMER ||--o{ REVIEW : "writes"
    ORDER_ITEM ||--o| REVIEW : "reviewed by"
    CATEGORY ||--o{ PRODUCT : "classifies"
    SELLER ||--o{ PRODUCT : "sells"
    CATEGORY ||--o{ SELLER_APPLICATION : "store category"
    PRODUCT ||--o{ PRODUCT_VARIANT : "has"
    PRODUCT ||--o{ PRODUCT_IMAGE : "has"
    PRODUCT ||--o{ WEEKLY_DISCOUNT : "discounted by"
```

### 4.2 Models Summary

| Model | Key fields / notes |
|---|---|
| `User` | Better Auth user; role, status, emailVerified, `isSellerApplicant` (seller-onboarding signup marker), soft delete; relations to customer/seller/applications/notifications/weekly discounts |
| `Session`, `Account`, `Verification` | Better Auth managed tables (email/password credential + Google provider) |
| `Customer` | Buyer profile; unique userId/email; owns addresses, cart, orders, reviews |
| `Seller` | Store; `commissionRate` default 10, `minOrderAmount`, `vacationMode`, `isActive`, `isDeleted` |
| `SellerApplication` | Store name, description, logo, contact, address, trade license (`registrationNumber`), NID (`nidNumber`), status, adminNote, `storeCategoryId` (legacy optional) |
| `Category` | Name, `nameBn`, slug, description, `descriptionBn`, image, icon, sortOrder, isActive, soft delete, parent/children tree, products, applications |
| `Product` | Name/slug, description + specs + benefits + instructions + details + brand + grocery attributes (storageType/temperature, expiry, cutType, sourceFarm, packingDate, shelfLife, dietaryType, isHalal, ingredients, allergenInfo, nutritionInfo, volume, sugarContent, fragrance, safetyWarning, returnPolicy), `lowStockThreshold` (default 5), status, `isFeatured`, `isHiddenByAdmin`, `isActive`, soft delete, bilingual `nameBn`/`descriptionBn` |
| `ProductVariant` | Single default variant: label, unit, price, mrp, stock, sku, isDefault always true, isActive |
| `ProductImage` | Cloudinary URL, isPrimary, sortOrder |
| `ProductEvent` | Trending signal event: type `VIEW`/`CART_ADD`/`WISHLIST_ADD`; optional productId/userId; createdAt |
| `Cart` / `CartItem` | One cart per customer; items unique by (cartId, variantId) |
| `Address` | Full shipping fields, isDefault, soft delete |
| `Order` | Order number, customer, shipping snapshot, subtotal/deliveryFee/discount/total, paymentMethod (COD), paymentStatus, status, delivery slot/date, timestamps |
| `SellerOrder` | Per-seller split: status, subtotal, commissionRate, commissionAmount, sellerEarning, paymentStatus, paymentCollectedAt, settlementStatus, payoutId |
| `SellerPayout` | Manual/bKash/Nagad/bank payout record to a seller: amount, method, reference, note, paidByUserId, paidAt; linked to settled seller orders |
| `OrderItem` | Product/variant snapshot: productName, variantLabel, unit, unitPrice (effective), originalPrice, discountAmount, quantity, totalPrice; optional review |
| `DeliverySlot` | Label, startTime/endTime (HH:mm), capacity, isActive, sortOrder |
| `Review` | customer, product, orderItem (unique — one review per item), rating 1–5, comment, isVisible, sellerReply |
| `Notification` | User notifications with type, title, message, JSON data, isRead |
| `WeeklyDiscount` | Product offer: discountType (PERCENTAGE/FIXED), discountValue, startAt/endAt, status, isActive, rejectionReason, audit fields |
| `Banner` | Homepage hero slides & promo cards: type, theme, badge/badgeBn, title/titleBn, subtitle/subtitleBn, description/descriptionBn, image, images[], href, ctaLabel/ctaLabelBn, priceLabel/price, discountText/discountTextBn, sortOrder, isActive |

### 4.3 Enums

- `Role`: `CUSTOMER`, `SELLER`, `ADMIN`
- `UserStatus`: `ACTIVE`, `SUSPENDED`
- `ApplicationStatus`: `PENDING`, `APPROVED`, `REJECTED`
- `ProductStatus`: `PENDING`, `APPROVED`, `REJECTED` (new products are auto-`APPROVED`; legacy status retained)
- `OfferStatus`: `PENDING`, `APPROVED`, `REJECTED`
- `DiscountType`: `PERCENTAGE`, `FIXED`
- `StorageType`: `AMBIENT`, `CHILLED`, `FROZEN`
- `DietaryType`: `VEG`, `NON_VEG`, `EGG`
- `Gender`: `MALE`, `FEMALE`, `OTHER`
- `ProductUnit`: `KG`, `GRAM`, `PIECE`, `PACK`, `LITRE`, `ML`
- `OrderStatus`: `PLACED`, `CONFIRMED`, `PACKING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COMPLETED`, `CANCELLED`
- `SellerOrderStatus`: `PLACED`, `CONFIRMED`, `PACKING`, `READY`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`
- `SettlementStatus`: `PENDING`, `ELIGIBLE`, `PAID`
- `ProductEventType`: `VIEW`, `CART_ADD`, `WISHLIST_ADD`
- `PaymentMethod`: `COD`, `ONLINE` (only COD accepted in `placeOrderSchema` currently)
- `PaymentStatus`: `PENDING`, `PAID`, `FAILED`, `REFUNDED`
- `NotificationType`: `ORDER_PLACED`, `ORDER_STATUS`, `SELLER_APPLICATION`, `PRODUCT_STATUS`, `PRODUCT_REVIEW`, `REVIEW_REPLY`, `WEEKLY_DISCOUNT`, `SYSTEM`

### 4.4 Migrations

Applied migrations (under `prisma/migrations/`):

- Initial schema (phase0) → seller applications (phase1) → category/product (phase2) → cart/order (phase3) → reviews/notifications/delivery slots (phase4) → product information fields (phase5) → weekly discounts (phase6) → seller onboarding logo/store category (phase7) → banners (phase8) → banner gallery `images[]` (phase9) → product `isFeatured` (phase10) → product grocery attributes (phase11) → packingDate/shelfLife (phase11b) → product `isHiddenByAdmin` (phase12) → product tracking events `product_event` (phase13) → managed delivery + seller payouts `seller_payout` / settlement fields (phase14) → remove partial order statuses (phase15) → `user.isSellerApplicant` flag (phase16) → bilingual content fields on Category/Product/Banner/OrderItem (phase17).

Commands: `pnpm exec prisma migrate deploy` then `pnpm exec prisma generate`.

---

## 5. Authentication & Session Flow

Backend uses **Better Auth 1.7** with Prisma adapter + `bearer` + `emailOTP` plugins (`src/app/lib/auth.ts`).

### 5.1 Cookies

After login, backend sets three HttpOnly cookies (`src/app/utils/token.ts`):

| Cookie | Content |
|---|---|
| `accessToken` | JWT (user id, role, name, email, status, emailVerified) |
| `refreshToken` | JWT (refresh secret) |
| `better-auth.session_token` | Better Auth session token |

Cookie attributes: `HttpOnly; Path=/; SameSite=None; Secure` when `NODE_ENV=production`, otherwise `SameSite=Lax` without Secure. In production the frontend proxies `/api/*` same-origin, so cookies are first-party on the frontend domain.

### 5.2 Email/password flow

```mermaid
sequenceDiagram
  participant U as User (Frontend)
  participant A as Auth API
  participant DB as PostgreSQL / SMTP

  U->>A: POST /auth/register {name,email,password}
  A->>DB: Create Better Auth user + Customer
  A->>DB: Send 6-digit OTP email (valid 2 min)
  A-->>U: user + customer (no tokens/cookies)

  U->>A: POST /auth/verify-email {email,otp}
  A->>DB: Verify OTP, set emailVerified=true
  A-->>U: success (cookies cleared — no auto sign-in)

  U->>A: POST /auth/login {email,password}
  A->>DB: Better Auth signInEmail (requires emailVerified)
  A-->>U: Set-Cookie accessToken/refreshToken/session + user

  U->>A: GET /auth/me (with cookies)
  A-->>U: user + customer/seller + latest sellerApplications
```

- `POST /auth/resend-otp {email}` re-sends verification OTP (409 if already verified).
- `POST /auth/forget-password {email}` sends reset OTP (requires verified active account).
- `POST /auth/reset-password {email,otp,newPassword}` resets password and deletes all sessions.
- `POST /auth/change-password {currentPassword,newPassword}` (authenticated) revokes other sessions and re-issues cookies.
- `GET /auth/refresh-token` rotates access/refresh/session cookies using existing refresh + Better Auth session cookies.
- `GET /auth/login/google?redirect=/path` renders an HTML redirect helper for Google OAuth; callback is `GET /auth/google/success?redirect=...` which creates a Customer if missing, sets cookies, and redirects to `FRONTEND_URL + redirect`.
- `POST /auth/logout` signs out Better Auth session and clears auth cookies.

### 5.3 `checkAuth` middleware

- Reads Better Auth session token cookie (or `Authorization: Bearer` / JWT fallback)
- Verifies session exists and not expired, or JWT valid
- Loads user from DB, rejects if deleted/suspended
- Rejects if `emailVerified === false` (unverified users cannot access protected routes)
- Checks user role is in allowed roles (`checkAuth(Role.ADMIN, ...)`), attaches `req.user`

### 5.4 Frontend auth state

- `AuthProvider` (`src/lib/auth.tsx`) calls `GET /auth/me` on mount → `user`, `loading`
- `login()` posts credentials then re-fetches `/auth/me` so `sellerApplications` (pending status) is available in header
- Role-based redirect after login: ADMIN → `/admin`, SELLER → `/seller`, CUSTOMER → `/account` (or `/become-seller` when a seller application is PENDING; explicit `?redirect=` preserved)
- Navbar `Hi, {name}` opens a dropdown (Dashboard / Profile / Log out) instead of navigating to `/account`
- Register page → `/verify-email?email=...` → login; `?redirect=` is preserved through register → verify → login.

---

## 6. Seller Onboarding Workflow

Frontend route: `/become-seller` (under `(auth)` layout, no navbar/footer).

### 6.1 Landing page (before registration)

- Hero image + CTA
- Benefits cards ("Why sell with us?" — 6 cards)
- 6-step registration roadmap
- FAQ accordion (7 questions)
- CTA opens the wizard

### 6.2 Wizard steps

```mermaid
flowchart TD
  L[Benefits + FAQ landing] -->|Start registration| S1
  S1[1. Account Information<br/>name, email, password] -->|POST /auth/register| S2
  S2[2. Email Verification<br/>6-digit OTP + resend] -->|POST /auth/verify-email<br/>then auto login| S3
  S3[3. Store Information<br/>store name, description, logo upload] --> S4
  S4[4. Contact & Business Details<br/>phone, address, trade license, NID] --> S5
  S5[5. Review & Submit<br/>summary + terms checkbox] -->|POST /seller/apply| S6
  S6[6. Admin Verification<br/>Pending → Approved / Rejected]
  S6 -->|Approved| SD[Seller Dashboard /seller]
  S6 -->|Rejected| R[Reason shown → Update & re-apply<br/>wizard pre-filled]
```

- **Logged-in verified CUSTOMER** skips steps 1–2 and starts at step 3.
- Step 1 uses `/auth/register` (no session/tokens); step 2 verifies OTP then auto-signs in via `/auth/login` so subsequent logo upload and apply are authenticated.
- Store info: store name, description, logo (`POST /seller/application/upload-logo`, Cloudinary → URL posted as `logo`). Store category field was removed from the UI; backend schema only accepts store fields.
- Contact & business: `contactNumber`, `address`, `registrationNumber` (trade license), `nidNumber` — frontend validates all required.
- Step 5 sends `POST /seller/apply` with `{storeName, description?, logo?, contactNumber, address, registrationNumber, nidNumber}`.
- Backend checks: authenticated user is not ADMIN/SELLER, email verified, account was created through seller onboarding (`isSellerApplicant=true`; existing customer accounts are rejected), no existing PENDING application, validates fields (Zod) → creates `SellerApplication` with `status: PENDING`, `userId`, notifies all admins (`SELLER_APPLICATION`). Customer accounts cannot become sellers; new sellers register with a new email through the Become a Seller wizard.
- Pending view: shows store info, progress timeline (Account ✓ → Email ✓ → Store ✓ → Business ✓ → Submitted ✓ → Admin review → Decision), Refresh status.
- Admin reviews in **Admin → Seller Applications** (`GET /seller/applications`, `PATCH /seller/applications/:id/approve|reject`):
  - **Approve**: transaction creates `Seller` row from application (name, email, description, logo, contact, address, trade license), sets `User.role = SELLER`, marks application APPROVED with reviewer/timestamp; sends in-app notification + email. If applicant email was unverified (legacy guest flow), sends verification OTP now.
  - **Reject**: sets status REJECTED + adminNote; notification + email.
- Rejected user sees the reason and can re-apply (wizard opens pre-filled with previous data).
- Legacy `POST /seller/apply-guest` still exists for API compatibility (creates account + application without verification) but is not used by the current UI.

---

## 7. Product Management Workflow

### 7.1 Seller product upload/edit

Route: **Seller → Products → Add product** (`ProductForm.tsx`).

- **Basic details**: name, category, Brand (optional; placeholder e.g. Fresh Bazar/Kazi Farms/SeaGold), active toggle (edit)
- **Images**: up to 10 uploaded via `POST /product/upload-image` (Cloudinary); first image is primary
- **Product information**: Specifications, Benefits, Instructions, Details (free text; multi-line)
- **Category details** (dynamic fields shown based on selected category):
  - Food categories: storage/delivery type (Ambient/Chilled/Frozen), storage temperature, expiry date
  - Meat & Fish: cut type, source/farm, slaughter/packing date, shelf life, food type (Veg/Non-Veg/Egg), Halal checkbox
  - Beverages: volume, sugar content
  - Cleaning/Personal Care: volume, fragrance, safety warning
  - All categories: Ingredients, Return policy; food: Allergen info + Nutrition information (`Label: Value` per line → table on frontend)
- **Pricing & stock** (single variant only):
  - Variant label/size (required), Unit, Price (required > 0), MRP (optional, must be ≥ price), Stock (integer ≥ 0), Low-stock alert threshold (default 5)
  - Backend enforces `variants` array length exactly 1 and forces `isDefault: true`
  - If editing a legacy multi-variant product, form uses the default variant and warns that saving removes extra variants

**Auto-publish policy**

- `POST /product` creates product with `status: APPROVED` immediately (no admin approval)
- `PATCH /product/my/:id` keeps product `APPROVED` so edits are live immediately
- Backend validates: category active, MRP ≥ price, expiry date not in past, variant belongs to product, stock ≥ 0, max 10 images
- `PATCH /product/my/:id/stock` updates stock for variants in a transaction
- `DELETE /product/my/:id` soft-deletes (`isDeleted`, `isActive=false`, `isFeatured=false`), cleans up old Cloudinary images
- Replacing/removing images on update cleans up removed Cloudinary URLs

### 7.2 Public product presentation

`GET /product` and `GET /product/:slug` only expose products that are:

- not deleted, `isActive`, `status=APPROVED`, `!isHiddenByAdmin`
- category and seller not deleted/active

Response sanitization (`withPriceRange`):

- strips internal fields (`isDeleted`, `deletedAt`, `isHiddenByAdmin`, `isFeatured`, `rejectionReason`, `reviewedBy*`)
- strips variant `sku`, `productId`, timestamps
- adds per-variant `originalPrice`, `effectivePrice`, `discountAmount`, `discountPercent`
- adds product `minPrice`/`maxPrice` (effective), `originalMinPrice`/`originalMaxPrice`, `primaryImage`, `weeklyDiscount`, `averageRating`, `reviewCount`

**Public list query parameters:** `page`, `limit` (≤100), `categoryId`, `categoryIds` (comma-separated), `sellerId`, `search`, `minPrice`, `maxPrice`, `inStock=true`, `onSale=true`, `featured=true`, `sort=newest|name|price_asc|price_desc`.

- Standard queries paginate in SQL.
- Effective-price/onSale/price-sort queries load up to 500 candidates, apply active weekly discount pricing, filter in JS, sort and paginate.

### 7.3 Admin product management

- **Products page** filters: All products / Visible / Hidden (`GET /product/admin?hidden=true|false`)
- **Hide product** (`PATCH /product/admin/:id/visibility {hidden:true}`): sets `isHiddenByAdmin=true`, clears `isFeatured`; hidden products disappear from product lists/detail, categories count, weekly discounts, cart preview/merge, checkout/order placement
- **Show on storefront** (`{hidden:false}`) restores visibility
- **Feature on Homepage** (`PATCH /product/admin/:id/featured {isFeatured}`): only allowed for approved, active, not hidden products; homepage Featured Products shows up to 5 featured (1 big + 4 grid); fallback = top-rated latest products
- Admin product card shows Brand or falls back to seller name.
- Legacy approve/reject product endpoints were removed.

### 7.4 Frontend product details page (`FoodDetails.tsx`)

- Gallery, category, badges: Brand, Keep Frozen/Chilled (storageType), Veg/Non-Veg/Egg, Halal
- Price + strikethrough + weekly discount badge/countdown
- Variant selector (only if >1 active variant; normally single variant hidden)
- Stock status: `Out of stock` / `Only X left in stock` (when ≤ lowStockThreshold) / `X in stock`
- Quantity stepper + Add to Cart (guest adds to local cart)
- **Tabs**: Description (description + details), Specifications (key-value table: brand, net weight/size, storage, expiry, cut type, source/farm, packing date, shelf life, volume, sugar, fragrance, safety warning + parsed specification lines), Benefits (bullets), Instructions / Storage, Ingredients & Nutrition (ingredients, allergen alert, sugar, nutrition table from `Label: Value`), Delivery & Return (delivery time, COD, handling type, return policy)

---

## 8. Categories & Banners

### 8.1 Categories

- Admin CRUD (`/category`): name, description?, image URL or Cloudinary upload (`POST /category/upload-image`), icon, parentId (tree support), sortOrder, isActive
- Unique name + auto-generated unique slug; renaming does not change slug
- Public query `GET /category?tree=true|false` returns active categories with `quantity` = count of visible approved products (excludes hidden)
- `GET /category/top?limit=6` sorts active categories by product quantity desc, then sortOrder/name
- `GET /category/:slug` returns category with active children and product quantity
- `PATCH /category/:id`: partial update; accepts `image: null` to clear; old Cloudinary image cleanup on replace/clear; category cannot be own parent
- `DELETE /category/:id`: blocked (409) if non-deleted products still in category; otherwise soft-deletes, detaches children (`parentId=null`), deletes Cloudinary image
- Seed script adds default categories? Categories are created via admin UI/API (seed only admin + banners).

### 8.2 Homepage banners (dynamic hero system)

`Banner` model drives the homepage hero ([Hero.tsx] frontend):

- **`HERO_SLIDE`**: main carousel slides (badge ribbon, script title, subtitle, "Starting from" price, CTA). Fields: badge, title, subtitle, image, href, ctaLabel, priceLabel, price (if price null and priceLabel set → uses dynamic lowest effective product price), theme `dark|light`, sortOrder.
- **`PROMO_CARD`**: right-side promo cards (first card wide layout; rest compact). Themes: `light`, `blue`, `pink`, `green`, `dark`. Fields: description (eyebrow), title, subtitle, priceLabel/price, discountText, image, images[] gallery.
  - Wide card supports **multi-image crossfade carousel** (`images` + main `image`, 4-second fade, no dots/arrows), writing text stays fixed.
  - Green theme uses light-green gradient, badge pill, dark green CTA arrow, yellow "Up to X% OFF" badge, full-bleed image.
  - Pink theme uses soft pink background and blend-multiply image; blue card uses blue gradient; image aspect handled via `object-contain`/`object-cover`.
- Admin management: **Admin → Banners** (`/admin/banners`)
  - Create/edit/delete, activate/deactivate, sort order, theme, image upload (Cloudinary) or sample images
  - Gallery images multi-upload (max 10) + remove/clear
  - Public API `GET /banner` returns active banners grouped `{ heroSlides, promoCards }` sorted by sortOrder
  - Public frontend fetch: `Hero.tsx` server component uses `/banner` + `/product/lowest-price`; if API fails uses local fallback banners; if admin deactivates all, hero section hides.
  - Seed creates 3 hero slides + 3 promo cards (idempotent — only if banner table empty).

---

## 9. Cart & Wishlist (Guest + Logged-in)

### 9.1 Wishlist

- Fully client-side: localStorage key `sobjibazar.wishlist` (array of product IDs)
- `WishlistButton` toggles heart on product cards/details; dispatches `sobjibazar-wishlist-updated` event
- `/wishlist` page reads IDs, fetches `/api/v1/product?limit=100&sort=newest`, filters matching products, renders product cards, Clear wishlist
- Works for guests and logged-in users; not synced to backend

### 9.2 Guest cart

Frontend `CartProvider` (`src/lib/cart.tsx`):

- Guest cart stored in localStorage key `sobjibazar.guestCart`: `[{ variantId, quantity }]` (max 99 per item)
- Adding/updating/removing for guests updates localStorage then calls **`POST /cart/preview`** (public, stateless) to get server-calculated cart shape (prices, weekly discounts, availability, stock, seller groups, min order, delivery fee)
- Guest can view `/cart` without login; "Sign in to checkout" button → `/login?redirect=/checkout`
- Visiting `/checkout` as guest auto-redirects to login; after login/register/verify email redirect param is preserved
- Cross-tab sync via `storage` event

### 9.3 Merge on login

```mermaid
sequenceDiagram
  participant B as Browser (CartProvider)
  participant A as Backend API
  participant DB as DB

  B->>A: POST /auth/login
  A-->>B: Set-Cookie + user
  B->>A: GET /auth/me
  A-->>B: user
  B->>B: read sobjibazar.guestCart
  B->>A: POST /cart/merge {items}
  A->>DB: validate variant/product/seller/category, stock clamp (existing+guest ≤ min(99,stock))
  A->>DB: upsert CartItem
  A-->>B: merged server cart
  B->>B: clear guest localStorage
  B->>A: GET /cart (refresh)
  B->>B: navigate /checkout
```

- `POST /cart/merge` requires CUSTOMER/SELLER auth; unavailable/out-of-stock variants are skipped; quantity clamped to stock and 99.
- While merge/initial sync is pending, `CartProvider` exposes `merging` and checkout page shows loading state.

### 9.4 Server cart rules

- One `Cart` per customer (`getOrCreateCustomer` creates Customer profile if missing)
- `POST /cart/items {variantId, quantity}` validates variant active, product approved/active/not hidden/not deleted, seller active, category active, stock; upserts item
- `PATCH /cart/items/:itemId {quantity}` validates ownership/stock
- `DELETE /cart/items/:itemId` removes item; `DELETE /cart` clears all
- Cart response groups items by seller with group subtotal, seller `minOrderAmount`, item pricing (unitPrice effective, originalUnitPrice, discountAmount, lineTotal, weeklyDiscount), summary `{itemCount, lineCount, subtotal, discountTotal, deliveryFee, total}`
- Delivery fee: ৳50; free if subtotal ≥ ৳1000 or cart empty

---

## 10. Checkout & Order Lifecycle

### 10.1 Place order (`POST /order`)

Body (`placeOrderSchema`): `{ addressId, note?, paymentMethod: "COD" (default), deliverySlotId?, deliveryDate? "YYYY-MM-DD" }`; `deliverySlotId` and `deliveryDate` must be supplied together.

Steps:

1. Resolve customer (`getOrCreateCustomer`) and address (must belong to customer, not deleted).
2. Load cart (items with variant/product/seller/category/weeklyDiscounts). Reject if empty.
3. For each item verify: variant active, product not deleted/active/approved/not hidden, seller active, category active, `quantity ≤ stock`.
4. Group items by seller. Group subtotal uses **effective price** (weekly discount applied).
5. Check each seller `minOrderAmount` against group subtotal.
6. Compute order subtotal, delivery fee (free ≥ ৳1000 else ৳50), total, order number `SB-YYYYMMDD-XXXXXX`, total weekly discount savings (`Order.discount`).
7. Validate delivery slot (active, date not in past, capacity check: existing non-cancelled orders for slot+date < capacity).
8. Transaction:
   - Decrement each variant stock conditionally (`updateMany where stock >= qty, isActive=true`) — fails with 409 if insufficient stock
   - Create `Order` + shipping snapshot fields from address
   - Create per-seller `SellerOrder`: `subtotal`, `commissionRate` (seller), `commissionAmount = round2(subtotal × rate/100)`, `sellerEarning = subtotal - commissionAmount`
   - Create `OrderItem` snapshots: productName, variantLabel, unit, `unitPrice = effectivePrice`, `originalPrice = variant.price`, `discountAmount = round2((original - effective) × qty)`, `quantity`, `totalPrice = round2(effective × qty)`
   - Clear customer's cart
9. After commit: create notifications for customer + each seller (`ORDER_PLACED`), send order placed email to customer.

### 10.2 Order statuses (managed delivery)

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> CONFIRMED
  PLACED --> CANCELLED
  CONFIRMED --> PACKING
  CONFIRMED --> CANCELLED
  PACKING --> READY
  PACKING --> CANCELLED
  READY --> OUT_FOR_DELIVERY
  READY --> CANCELLED
  OUT_FOR_DELIVERY --> DELIVERED
  DELIVERED --> [*]
  CANCELLED --> [*]
```

- **Buyer/purchaser role:** only `CUSTOMER` accounts can add to cart, place orders, manage addresses or view customer orders. Seller/admin roles are blocked at route + service level (`Only customer accounts can purchase products`); seller/admin cannot buy products anywhere.
- **Seller view:** seller order list/detail is **read-only** — seller sees which products customers bought (image, name, quantity, price), the current delivery status and their commission/earning. There is no seller status update endpoint; delivery is handled entirely by admin.
- **Admin delivery control:** admin updates any seller package through `PATCH /order/admin/seller-orders/:id/status`: full path `PLACED → CONFIRMED → PACKING → READY → OUT_FOR_DELIVERY → DELIVERED`, and can cancel at `PLACED/CONFIRMED/PACKING/READY`. Only `OUT_FOR_DELIVERY → DELIVERED` is allowed after dispatch.
- **Order-level admin bulk actions:** `PATCH /order/admin/:id/bulk-status {action: CONFIRM|OUT_FOR_DELIVERY|DELIVERED}` updates all active seller packages of the order together. `CONFIRM` moves `PLACED` packages to `CONFIRMED`; `OUT_FOR_DELIVERY` moves all active non-dispatched packages to `OUT_FOR_DELIVERY`; `DELIVERED` marks every active package delivered (payment `PAID`, settlement `ELIGIBLE`) and sets parent `DELIVERED`. Admin does not need to wait for sellers to mark READY — per-store actions remain for exceptions.
- Cancelling a seller package restores stock for its items and notifies the customer (and seller when admin cancels).
- **Delivered package:** `SellerOrder.status = DELIVERED` sets `paymentStatus = PAID`, `paymentCollectedAt = now`, `settlementStatus = ELIGIBLE` (COD collected on delivery; earnings become payable after commission).
- **Parent `Order.status`** is recalculated by `syncOrderStatus`:
  - all packages CANCELLED → `CANCELLED` (`cancelledAt`)
  - all packages DELIVERED or CANCELLED → `DELIVERED` (`deliveredAt`, order `paymentStatus = PAID`)
  - otherwise least-advanced active package maps to `PLACED / CONFIRMED / PACKING / OUT_FOR_DELIVERY`
- Customer can cancel whole own order (`PATCH /order/:id/cancel`) only when order is `PLACED` or `CONFIRMED` and no package has been delivered; restores stock, marks packages + order `CANCELLED`.
- Status updates notify customer in-app + email; admin delivery updates also notify the seller.

### 10.3 Frontend checkout

- Guest → `/login?redirect=/checkout`; after login merge completes then checkout loads
- Address list + create address (`AddressForm` → `POST /address`)
- Delivery date + slots (`GET /delivery-slot?date=YYYY-MM-DD`) showing remaining capacity; slots fully booked disabled; "No preference" allowed
- Order note; order summary with weekly savings; Place order → success redirect `/account/orders/:id?placed=1`
- Customer orders list/detail (item images/names/prices, status, reviews) & cancel; seller orders list/detail read-only (product images/names/prices, delivery status, earning, payment/payout badges); admin orders list/detail with order-level bulk delivery actions, per-package exception buttons, payment/settlement badges and payout reference

### 10.4 Commission, earnings & seller payouts

1. At checkout each `SellerOrder` stores `commissionRate`, `commissionAmount = round2(subtotal × rate/100)` and `sellerEarning = round2(subtotal - commissionAmount)`.
2. Seller earnings dashboard (`GET /payout/seller/summary`) aggregates **DELIVERED** packages:
   - `deliveredOrders`, `unitsSold`, `grossSales`, `commissionTotal`, `netEarnings`
   - `pendingPayout` / `pendingPackages` (delivered but not paid out)
   - `paidOut` / `paidPackages`
   - `inProgressOrders`, `cancelledOrders`, `topProducts` (units sold + gross sales per product), `payouts` history
3. Admin payout console (`GET /payout/admin/overview`) lists sellers with eligible amount, eligible orders, commission retained, and paid-out totals.
4. Admin records payout (`POST /payout/admin/pay {sellerId, method, reference?, note?}`):
   - Transaction selects seller's `DELIVERED` orders with `settlementStatus = ELIGIBLE` and `payoutId = null`
   - Creates `SellerPayout` for the total `sellerEarning`
   - Marks those seller orders `settlementStatus = PAID`, `payoutId = payout.id`
   - Seller sees the payout entry and paid-out amount; double payout prevented by `payoutId = null` + `ELIGIBLE` filter
5. Payout methods: `BKASH`, `NAGAD`, `BANK`, `CASH`, `MANUAL` (manual recording; no automated money transfer gateway yet). Payout cycle is **weekly** — admin processes eligible balances each week.
6. Commission rate is per-seller (`Seller.commissionRate`, default 10%) editable by admin (`PATCH /seller/:id {seller:{commissionRate}}`, 0–100); only delivered sales are settled.

---

## 11. Weekly Discount Engine

### 11.1 Model & rules

- `WeeklyDiscount`: `productId`, optional `sellerId`, `discountType` (`PERCENTAGE` | `FIXED`), `discountValue`, `startAt`, `endAt`, `status` (`PENDING/APPROVED/REJECTED`), `isActive`, rejectionReason, audit fields.
- Active offer: `status=APPROVED && isActive && startAt <= now <= endAt`, product must be public (approved/active/not hidden, active category/seller).
- Validations:
  - Percentage: > 0 and ≤ 90%
  - Fixed: > 0 and must be less than product's lowest active variant raw price
  - `endAt > startAt`, `endAt > now`
  - No overlapping `PENDING`/`APPROVED` (active) offer for same product
- Pricing (`weekly-discount.utils.ts` — single source of truth reused by product list/detail, cart preview/merge, order placement):
  - PERCENTAGE: `effectivePrice = round2(price × (1 - value/100))`
  - FIXED: `effectivePrice = max(0, round2(price - value))`
  - `discountAmount = round2(price - effectivePrice)`
  - `discountPercent = round(Math.round? -> round((discountAmount / price) × 100))`
- Product response includes `weeklyDiscount: { id, discountType, discountValue, startAt, endAt, discountPercent }` and variant effective pricing; `GET /product/lowest-price` also uses effective price.

### 11.2 Workflow

```mermaid
flowchart LR
  S[Seller requests discount<br/>own approved product] -->|POST /weekly-discount/seller| P[PENDING]
  A[Admin direct create<br/>POST /weekly-discount/admin] --> AP[APPROVED + active]
  P -->|Admin approve| AP
  P -->|Admin reject + reason| R[REJECTED]
  P -->|Seller cancel pending| X[Deleted]
  AP -->|Pause / Resume| AP
  AP -->|endAt passed| E[Expired - ignored by queries]
  AP -->|Delete| X
```

- Seller request: `POST /weekly-discount/seller {productId, discountType, discountValue, startAt, endAt}`; product must belong to seller, be approved/active/not hidden; creates PENDING; notifies admins.
- Admin create: `POST /weekly-discount/admin` same fields → APPROVED, isActive, reviewedBy admin; notifies? (admin direct create no seller email trigger in createAdminOffer currently; seller sees it in dashboard).
- Admin update: `PATCH /weekly-discount/admin/:id` supports changing dates/type/value, `status` (approve/reject; rejection requires `rejectionReason`), `isActive` (pause/resume). Approved/rejected transitions notify seller in-app + email. Editing expired offers allowed for pause/delete; date edit requires future end.
- Public listing: `GET /weekly-discount?page&limit&categoryId&search&sort=discount|ending|price|newest` returns active offers with product data and computed discountPercent; sorting discount desc/ending soon/price/newest.
- `GET /weekly-discount/current` returns `{activeCount, maxDiscountPercent, endsAt}` (earliest end date).
- Frontend:
  - `/weekly-discount` page: banner + live countdown, active offer chips, category filter chips, sort, product cards showing original price strikethrough + discounted price + `-X%`, badge, variant select (if legacy multiple), Add to Cart, empty state
  - Navbar "Weekly Discount!" link (desktop & mobile menu) → `/weekly-discount`
  - Product page & cart/checkout show weekly discount badge/savings
  - Seller dashboard **Weekly offers** (`/seller/offers`): request form, status list, cancel pending
  - Admin dashboard **Weekly discounts** (`/admin/weekly-discounts`): create form, status tabs (All/Pending/Approved/Rejected), approve, reject with reason, pause/resume, delete

---

## 12. Reviews, Notifications, Delivery Slots & Addresses

### 12.1 Reviews

- Customer can review an `OrderItem` only if: item belongs to their order, sellerOrder status is `DELIVERED`, product still linked, no existing review for that order item (unique `orderItemId`). Rating 1–5, optional comment.
- On create/update/delete, seller's `averageRating` is recomputed; review creation notifies seller (`PRODUCT_REVIEW`).
- Public product reviews: `GET /review/product/:productId` returns visible reviews with rating aggregate/breakdown (pagination).
- Customer `GET /review/my`, `PATCH /review/:id`, `DELETE /review/:id` own review.
- Seller `GET /review/seller`, `PATCH /review/seller/:id/reply {reply}` sets sellerReply/repliedAt; ownership check; notifies customer (`REVIEW_REPLY`).
- Admin `GET /review/admin?isVisible&productId&page&limit`, `PATCH /review/admin/:id/visibility {isVisible}` hide/publish.

### 12.2 Notifications

- Created for order events, seller application decisions, product status legacy, new reviews/replies, weekly discount decisions.
- In-app list `GET /notification?unreadOnly=true&page&limit`, unread count, mark one/all read.
- Email notifications sent via Nodemailer + EJS templates (`notification.ejs`, `otp.ejs`, `googleRedirect.ejs`).

### 12.3 Delivery slots

- Admin CRUD: label, startTime/endTime (`HH:mm`, start < end), capacity (1–10000, default 50), isActive, sortOrder.
- Public `GET /delivery-slot?date=YYYY-MM-DD` lists active slots sorted; returns booked count and remaining for that date (bookings = non-cancelled orders for slot+date).
- `DELETE /delivery-slot/:id` deactivates slot (`isActive=false`).
- Checkout blocks full slots; order placement re-checks capacity inside transaction.

### 12.4 Addresses

- Customer/seller own addresses: list, create (default handling: if first/default, clears previous defaults), set default, get, update, delete (soft delete).
- Fields: label?, fullName, phone, addressLine1, addressLine2?, city, state?, postalCode?, country (default Bangladesh), isDefault?.

---

## 13. Admin Dashboard

Admin routes `/admin` (DashboardShell with sidebar) and API `/api/v1/admin`:

- **Overview**: counts users, customers, sellers, pendingSellerApplications, pendingProducts (legacy), hiddenProducts, approvedProducts, rejectedProducts, categories; recent pending seller applications; recent hidden products
- **Seller applications**: filters by status; approve/reject with reason; details include logo, store info, category, trade license, NID, email verification
- **Sellers**: list, view, update seller fields (including inline commission rate editing), soft delete seller (also deactivates/suspends linked user and deletes sessions)
- **Categories**: add/edit/delete, upload image, active/inactive, sort order, parent category, product count; delete blocked if products exist
- **Products**: visibility tabs All/Visible/Hidden; hide/show; feature/unfeature; brand fallback seller name
- **Orders & delivery**: list/detail; admin delivery team updates each seller package (`CONFIRMED → PACKING → READY → OUT_FOR_DELIVERY → DELIVERED` or cancel) or uses order-level bulk actions (`Confirm order`, `Out for delivery`, `Delivered`), sees per-package payment + payout status
- **Seller payouts**: overview of payable/paid amounts, record payouts (method/reference/note), payout history
- **Delivery slots**: create/edit/deactivate
- **Reviews**: filter/publish/hide
- **Weekly discounts**: create/approve/reject/pause/resume/delete
- **Banners**: create/edit/delete/activate; hero/promo tabs; multi-image gallery upload for wide promo card
- **Users**: list with role/status/search, activate/suspend (suspending deletes sessions; admin cannot change own status)
- **Profile**: shared profile component with logout/continue shopping

---

## 14. API Reference

**Base URL:** `https://sobji-bazar-backend.vercel.app/api/v1` (or `http://localhost:5000/api/v1` locally)  
**Better Auth handler:** `/api/auth/*` (mounted via `toNodeHandler(auth)`)  
**Auth:** All protected routes use cookies (`credentials: include`); frontend proxies `/api/*` same-origin.

Response envelope:
```json
{ "success": true, "message": "Human readable message", "data": {} }
```
Error envelope:
```json
{ "success": false, "message": "Reason", "error": { "statusCode": 400, "name": "AppError" }, "errorSource": [] }
```

### 14.1 Auth (`/auth`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/auth/register` | Public | `{name, email, password}` → creates user + Customer, sends OTP, no session/cookies |
| POST | `/auth/login` | Public | `{email, password}` → requires verified email; sets cookies; returns user + tokens |
| GET | `/auth/me` | Any auth | Returns user with `customer`, `seller`, latest `sellerApplications: [{id,status}]` |
| GET | `/auth/refresh-token` | Refresh cookie | Uses `refreshToken` + Better Auth session cookie → rotates cookies |
| POST | `/auth/change-password` | Any auth | `{currentPassword, newPassword}` → changes password, revokes other sessions, new cookies |
| POST | `/auth/logout` | Any auth | Signs out Better Auth session, clears cookies |
| POST | `/auth/verify-email` | Public | `{email, otp}` → verifies email OTP; clears cookies; no auto sign-in |
| POST | `/auth/resend-otp` | Public | `{email}` → resends verification OTP (409 if verified) |
| POST | `/auth/forget-password` | Public | `{email}` → sends password reset OTP (verified active users only) |
| POST | `/auth/reset-password` | Public | `{email, otp, newPassword}` → resets password, deletes sessions |
| GET | `/auth/login/google?redirect=/path` | Public | HTML helper that starts Google OAuth |
| GET | `/auth/google/success?redirect=/path` | OAuth callback | Creates Customer if missing, sets cookies, redirects to `FRONTEND_URL + redirect` |
| GET | `/auth/oauth/error` | Public | OAuth error redirect |

### 14.2 Seller (`/seller`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/seller/apply-guest` | Public (legacy) | `{name,email,password,storeName,description?,logo?,contactNumber,address,registrationNumber?,nidNumber?}` — creates user + customer + application transactionally, no session |
| POST | `/seller/apply` | CUSTOMER | `{storeName, description?, logo?, contactNumber, address, registrationNumber?, nidNumber?}` — requires verified email, no pending app; creates PENDING application; notifies admins |
| GET | `/seller/application` | CUSTOMER/SELLER | Latest own application (with `storeCategory` relation) |
| POST | `/seller/application/upload-logo` | CUSTOMER | `multipart/form-data` field `image` → Cloudinary `{url, publicId}` |
| GET | `/seller/me` | SELLER | Own seller profile with user |
| PATCH | `/seller/me` | SELLER | `{name?, description?, contactNumber?, address?, logo?, banner?, gender?, vacationMode?, minOrderAmount?}` |
| GET | `/seller/applications?status=PENDING&page&limit` | ADMIN | Paginated applications with user + storeCategory |
| PATCH | `/seller/applications/:id/approve` | ADMIN | Approves; creates Seller from app; sets role SELLER; sends OTP if unverified; notification + email |
| PATCH | `/seller/applications/:id/reject` | ADMIN | `{adminNote?}` → REJECTED; notification + email |
| GET | `/seller` | ADMIN | List non-deleted sellers with user |
| GET | `/seller/:id` | ADMIN | Seller by id |
| PATCH | `/seller/:id` | ADMIN | `{seller?: {name?, profilePhoto?, contactNumber?, address?, gender?}}` |
| DELETE | `/seller/:id` | ADMIN | Soft delete seller + suspend/delete linked user + delete sessions |

### 14.3 Category (`/category`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/category` | ADMIN | `{name, description?, image? url, icon?, parentId?, sortOrder?, isActive?}` → unique slug |
| POST | `/category/upload-image` | ADMIN | multipart `image` → Cloudinary `{url, publicId}` |
| GET | `/category/admin/all` | ADMIN | All non-deleted categories with admin product counts |
| GET | `/category/top?limit=6` | Public | Active categories sorted by visible product quantity desc |
| GET | `/category?tree=true&includeInactive=true` | Public | Active categories (admin option for includeInactive) with `quantity` of public products |
| GET | `/category/:slug` | Public | Category detail + active children + quantity |
| PATCH | `/category/:id` | ADMIN | Partial update; `image: null` clears; Cloudinary cleanup on replace/clear; validate parent |
| DELETE | `/category/:id` | ADMIN | 409 if products exist; else soft delete, detach children, cleanup Cloudinary image |

### 14.4 Product (`/product`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/product/upload-image` | SELLER | multipart `image` → Cloudinary |
| POST | `/product` | SELLER | Create product (auto `APPROVED`); body includes name, description, specs/benefits/instructions/details, brand, lowStockThreshold, grocery attributes, categoryId, images[], `variants` (exactly 1: label?, unit, price, mrp?≥price, stock, sku?, isDefault forced true) |
| GET | `/product/my?page&limit&status&search` | SELLER | Own products (summary shape) |
| GET | `/product/my/:id` | SELLER | Own product detail |
| PATCH | `/product/my/:id/stock` | SELLER | `{variants:[{id,stock}]}` stock update in transaction |
| PATCH | `/product/my/:id` | SELLER | Partial update; stays APPROVED; single variant replaces/removes extras; validates MRP/expiry; cleans old images |
| DELETE | `/product/my/:id` | SELLER | Soft delete; clears featured; cleans Cloudinary images |
| GET | `/product/admin?page&limit&status&search&sellerId&categoryId&hidden=true|false` | ADMIN | All non-deleted products with summaries |
| PATCH | `/product/admin/:id/featured` | ADMIN | `{isFeatured: boolean}` — requires approved/active/visible |
| PATCH | `/product/admin/:id/visibility` | ADMIN | `{hidden: boolean}` — hide/show; hiding clears featured |
| GET | `/product/lowest-price` | Public | Minimum effective variant price (includes active weekly discounts; active variants with stock > 0) |
| GET | `/product?page&limit&categoryId&categoryIds&sellerId&search&minPrice&maxPrice&inStock&onSale&featured&sort` | Public | Active public products; sanitized + effective pricing; sort newest/name/price_asc/price_desc |
| GET | `/product/:slug` | Public | Public product detail by slug (sanitized, effective pricing) |

### 14.5 Cart (`/cart`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/cart/preview` | Public | `{items:[{variantId, quantity 1..99}]}` max 50 — stateless cart-shaped pricing/availability preview |
| POST | `/cart/merge` | CUSTOMER/SELLER | Same body — merge guest items into customer cart (stock clamp, skips unavailable) |
| GET | `/cart` | CUSTOMER/SELLER | Get/create own cart with groups + summary |
| POST | `/cart/items` | CUSTOMER/SELLER | `{variantId, quantity? default 1}` — validates availability/stock; upsert item |
| PATCH | `/cart/items/:itemId` | CUSTOMER/SELLER | `{quantity}` — validates ownership/stock |
| DELETE | `/cart/items/:itemId` | CUSTOMER/SELLER | Remove item |
| DELETE | `/cart` | CUSTOMER/SELLER | Clear cart |

### 14.6 Order (`/order`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/order` | CUSTOMER/SELLER | `{addressId, note?, paymentMethod:'COD', deliverySlotId?, deliveryDate?}` — place split order |
| GET | `/order?page&limit&status` | CUSTOMER/SELLER | Own orders paginated |
| PATCH | `/order/:id/cancel` | CUSTOMER/SELLER | Cancel own PLACED/CONFIRMED order; restore stock; notify sellers |
| GET | `/order/seller?page&limit&status` | SELLER | Own seller orders paginated (read-only; optional status filter for API use) |
| GET | `/order/seller/:id` | SELLER | Own seller order detail (read-only products, delivery status, earning) |
| GET | `/order/admin?page&limit&status&search` | ADMIN | All orders paginated |
| PATCH | `/order/admin/seller-orders/:id/status` | ADMIN | `{status: CONFIRMED|PACKING|READY|OUT_FOR_DELIVERY|DELIVERED|CANCELLED}` — delivery team updates a seller package; delivering marks payment PAID + settlement ELIGIBLE; cancel restores stock; notifies customer + seller |
| PATCH | `/order/admin/:id/bulk-status` | ADMIN | `{action: CONFIRM|OUT_FOR_DELIVERY|DELIVERED}` — order-level bulk update for all active seller packages; no need to wait for seller READY; notifies customer + sellers |
| GET | `/order/admin/:id` | ADMIN | Any order detail |
| GET | `/order/:id` | CUSTOMER/SELLER | Own order detail by id |

### 14.7 Address (`/address`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/address` | CUSTOMER/SELLER | Own non-deleted addresses |
| POST | `/address` | CUSTOMER/SELLER | `{label?, fullName, phone, addressLine1, addressLine2?, city, state?, postalCode?, country?, isDefault?}` |
| PATCH | `/address/:id/default` | CUSTOMER/SELLER | Set default (clears other defaults) |
| GET | `/address/:id` | CUSTOMER/SELLER | Own address |
| PATCH | `/address/:id` | CUSTOMER/SELLER | Partial update |
| DELETE | `/address/:id` | CUSTOMER/SELLER | Soft delete own address |

### 14.8 Review (`/review`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| POST | `/review` | CUSTOMER/SELLER | `{orderItemId, rating 1..5, comment?}` — only own delivered item, one per item; recomputes seller rating; notifies seller |
| GET | `/review/my?page&limit` | CUSTOMER/SELLER | Own reviews |
| PATCH | `/review/:id` | CUSTOMER/SELLER | `{rating?, comment?}` own review |
| DELETE | `/review/:id` | CUSTOMER/SELLER | Delete own review |
| GET | `/review/product/:productId?page&limit` | Public | Visible reviews for product + rating summary |
| GET | `/review/seller?page&limit` | SELLER | Reviews on own products |
| PATCH | `/review/seller/:id/reply` | SELLER | `{reply}` — seller reply; notifies customer |
| GET | `/review/admin?page&limit&isVisible&productId` | ADMIN | All reviews |
| PATCH | `/review/admin/:id/visibility` | ADMIN | `{isVisible: boolean}` hide/publish |

### 14.9 Notification (`/notification`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/notification?page&limit&unreadOnly=true|false` | Any auth | Own notifications paginated + unreadCount |
| GET | `/notification/unread-count` | Any auth | `{unreadCount}` |
| PATCH | `/notification/read-all` | Any auth | Mark all own as read |
| PATCH | `/notification/:id/read` | Any auth | Mark one own notification read |

### 14.10 Delivery Slot (`/delivery-slot`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/delivery-slot/admin` | ADMIN | All slots (including inactive) |
| GET | `/delivery-slot?date=YYYY-MM-DD&includeInactive=true|false` | Public | Active slots with `booked`/`remaining` for date |
| POST | `/delivery-slot` | ADMIN | `{label, startTime "HH:mm", endTime, capacity?, isActive?, sortOrder?}` start < end |
| PATCH | `/delivery-slot/:id` | ADMIN | Partial update |
| DELETE | `/delivery-slot/:id` | ADMIN | Deactivate slot (`isActive=false`) |

### 14.11 Weekly Discount (`/weekly-discount`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/weekly-discount?page&limit&categoryId&search&sort=discount|ending|price|newest` | Public | Active approved offers + enriched product data |
| GET | `/weekly-discount/current` | Public | `{activeCount, maxDiscountPercent, endsAt}` |
| GET | `/weekly-discount/seller?page&limit&status` | SELLER | Own requests/offers |
| POST | `/weekly-discount/seller` | SELLER | `{productId, discountType, discountValue, startAt, endAt}` — own approved visible product; creates PENDING; notifies admins |
| DELETE | `/weekly-discount/seller/:id` | SELLER | Cancel own PENDING request |
| GET | `/weekly-discount/admin?page&limit&status&search` | ADMIN | All offers |
| POST | `/weekly-discount/admin` | ADMIN | Same fields; creates APPROVED active directly |
| PATCH | `/weekly-discount/admin/:id` | ADMIN | Partial: discount fields, `status`, `isActive`, `rejectionReason`; notifications on approve/reject |
| DELETE | `/weekly-discount/admin/:id` | ADMIN | Delete offer |

### 14.12 Banner (`/banner`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/banner` | Public | `{heroSlides: Banner[], promoCards: Banner[]}` active, sorted by sortOrder |
| GET | `/banner/admin?type=HERO_SLIDE|PROMO_CARD&isActive=true|false` | ADMIN | `{items: Banner[]}` all matching |
| POST | `/banner/upload-image` | ADMIN | multipart `image` → Cloudinary |
| POST | `/banner` | ADMIN | `{type, theme?, badge?, title, subtitle?, description?, image, images?, href?, ctaLabel?, priceLabel?, price?, discountText?, sortOrder?, isActive?}` |
| PATCH | `/banner/:id` | ADMIN | Partial update (nullable optional fields to clear); cleanup replaced Cloudinary image |
| DELETE | `/banner/:id` | ADMIN | Delete + cleanup Cloudinary image(s) |

Banner validation: `type` HERO_SLIDE/PROMO_CARD; `theme` dark/light/blue/pink/green; image/href must be `/path` or `http(s)://URL`; `images` max 10; price positive or null.

### 14.13 Admin (`/admin`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/admin/dashboard` | ADMIN | Counts (users, customers, sellers, pendingSellerApplications, pendingProducts, hiddenProducts, approvedProducts, rejectedProducts, categories), recentPendingProducts, recentHiddenProducts, recentSellerApplications |
| GET | `/admin/users?page&limit&role&status&search` | ADMIN | Paginated users (no deleted), search name/email |
| PATCH | `/admin/users/:id/status` | ADMIN | `{status: ACTIVE|SUSPENDED}`; suspending deletes sessions; cannot change own status |

### 14.14 Payout (`/payout`)

| Method | Endpoint | Access | Body / Notes |
|---|---|---|---|
| GET | `/payout/seller/summary` | SELLER | Delivered sales/earnings summary (`unitsSold`, `grossSales`, `commissionTotal`, `netEarnings`, `pendingPayout`, `paidOut`), top products, payout history |
| GET | `/payout/admin/overview` | ADMIN | Sellers with eligible/paid amounts + recent payouts + totals |
| POST | `/payout/admin/pay` | ADMIN | `{sellerId, method: BKASH|NAGAD|BANK|CASH|MANUAL, reference?, note?}` — create payout for all eligible delivered packages |

---

## 15. Frontend Architecture

Next.js 16 App Router (`src/app/`), React 19, TypeScript, Tailwind CSS v4, shadcn-style primitives (`src/components/ui`).

### 15.1 Route groups

- **`(storefront)`** — layout: `TopLocationBar`, `Header`, `HeaderTwo`, `<main>`, `Footer`
  - `/` homepage, `/shop`, `/category/[slug]`, `/product/[slug]`, `/food-details/[id]` (legacy alias), `/allFoods/[category]`
  - `/cart`, `/checkout`, `/wishlist`, `/weekly-discount`
  - `/about`, `/contact`
- **`(auth)`** — centered layout without navbar/footer: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/become-seller`
- **`(dashboard)`** — `DashboardShell` (sidebar + topbar, `h-screen` with scrollable main, RBAC guard):
  - Customer: `/account` overview (earnings-style stats, recent orders, delivery address, account details), `/account/orders`, `/account/orders/[id]` (item review slot for delivered items), `/account/reviews`, `/account/addresses`
  - Seller: `/seller` overview (sales/earnings cards + products/orders/reviews/commission), `/seller/products`, `/seller/products/new`, `/seller/products/[id]`, `/seller/orders`, `/seller/orders/[id]`, `/seller/payouts`, `/seller/reviews`, `/seller/offers`, `/seller/store`, `/seller/profile`
  - Admin: `/admin` overview, `/admin/seller-applications`, `/admin/sellers`, `/admin/categories`, `/admin/banners`, `/admin/products`, `/admin/orders`, `/admin/orders/[id]`, `/admin/payouts`, `/admin/delivery-slots`, `/admin/weekly-discounts`, `/admin/reviews`, `/admin/users`, `/admin/profile`

### 15.2 Core frontend infrastructure

| File | Purpose |
|---|---|
| `src/lib/api.ts` | `api.get/post/patch/put/delete`, `uploadFile`, `safeApi`, `formatPrice`, `priceRange`, `ApiError`; browser uses relative `/api/*` (same-origin), server uses absolute `NEXT_PUBLIC_API_URL` / `API_URL` |
| `src/lib/auth.tsx` | `AuthProvider`, `useAuth` (`login`, `register`, `logout`, `refresh`, `googleLogin`) |
| `src/lib/cart.tsx` | `CartProvider`, `useCart` (server cart + guest localStorage + preview + merge + cross-tab sync) |
| `src/app/providers.tsx` | Wraps AuthProvider, CartProvider, Toaster |
| `next.config.ts` | Rewrites `/api/:path*` → backend URL |
| `src/types/api.ts` | All shared TypeScript interfaces (Product, Category, Banner, Cart, Order, SellerApplication, Review, WeeklyDiscountRecord, etc.) |

### 15.3 Homepage sections and data sources (`src/app/(storefront)/page.tsx`)

Order and data source:

| # | Section | Component | Data source / logic |
|---|---|---|---|
| 1 | Hero + 3 promo cards | `Hero`, `HeroCarousel`, `PromoBannerCard` | `GET /banner` (heroSlides + promoCards) + `GET /product/lowest-price`; promo cards use `price` or dynamic lowest price; wide card supports gallery carousel |
| 2 | Top categories | `CategorySection` | `GET /category/top?limit=6` |
| 3 | Featured Products + Best Selling | `TopRatedSection` → `TopRatedProducts` | Featured: admin `isFeatured` (`GET /product?featured=true&limit=5`), fallback highest rated. Best Selling: `GET /product/best-selling?limit=5` — last 30 days non-cancelled order quantity, max 2 per category, `soldCount` badge, rating fallback |
| 4 | Trending Products | `ThirdSection` | `GET /product/trending?limit=8` — last 7-day sales vs previous week, views, wishlist adds, cart adds, recent reviews, new-arrival boost; fallback popular products |
| 5 | Fresh & Juicy Fruits | `RecommendedSection` → `RecommendedRail` | Fresh Fruits category newest 12 (fruit section replacing old Recommended for you) |
| 6 | Deal Of The Week | `DealOfWeekSection` | up to 3 products (highest discounts, excluding beverage deals), `deal.jpeg` banner + countdown; products beside banner |
| 7 | 100% Natural Product Here | `SecondSection` | Static promotional banner using `/meat-fish.png` |
| 8 | Spice Up Your Cooking Game | `SpiceSection` | `GET /product?categoryId=<spices-masala category>&limit=12`; hides when empty |
| 9 | Frozen Foods | `FrozenFoodsSection` | category `frozen-foods` latest 8; hides when empty; snowflake/Keep Frozen accent |
| 10 | Daily Necessities | `DailyNecessitiesSection` → `DailyNecessitiesTabs` | latest 50 grouped by category, top 4 categories as tabs + horizontal rail |
| 11 | Fresh Vegetables | `FreshVegetablesSection` → `VegetableRail` | category slug `vegetables` products (fallback latest 12 if empty), modern `vegetables-section.png` banner + rail |
| 12 | Everyday Cleaning Essentials | `CleaningEssentialsSection` | category `household-cleaning` latest 6; hides when empty |
| 13 | Trust features strip | `TrustFeaturesSection` | Static: Free Shipping ≥ ৳1000, Save Money, 100% Return Policy, Best Deal Offer, Support 24/7; sits above footer (`-mb-20` flush) |

### 15.4 Key storefront components

- **Header**: local logo, centered All button + search form (submits `/shop?search=...`), Wishlist link `/wishlist`, Cart button with live count, AuthButtons
  - **All drawer**: search categories, quick links (Weekly Discount, All Products), category list with images, product count, active state, footer Become a Seller
- **HeaderTwo**: sticky green bar with Home/Shop/About active states, Weekly Discount pill, clickable hotline `tel:+9888256666`
- **TopLocationBar**: delivery location dropdown (8 divisions, localStorage `sobjibazar.location`) + free delivery / support links
- **Footer**: dark theme, brand/contact/social, Quick Links, For Sellers, Customer Care, working newsletter subscribe (toast + confirmation), bottom bar
- **AuthButtons**: logged-out → Become a Seller + Sign In; logged-in → dropdown with name/email, Dashboard (role-based / pending seller → `/become-seller`), Profile, Log out
- **ShopBrowser** (`/shop`): server initial fetch + client filters: search, multiple categories (`categoryIds`), price range slider (FILTER apply), In Stock, On Sale, sort, pagination; URL `?search=` and `?category=<slug|id>` pre-select category checkbox and filter; empty/loading states
- **FoodCard**: homepage-style product card (discount ribbon, brand/category, wishlist heart, image, name, price/MRP, stars, variant select, Add to Cart, weekly discount badge)
- **FoodDetails**: full product detail with tabs, badges, low-stock status, variant selector, Add to Cart (guest supported)
- **Homepage rails**: `RecommendedRail`, `FeaturedCategoryRail`, `VegetableRail`, `DailyNecessitiesTabs` share card style (badges, ribbons, wishlist, variant select, Add to Cart)
- **Auth pages**: `PasswordInput` show/hide, Google icon, redirect preservation; verify-email redirect; seller onboarding wizard (steps, OTP, logo upload, review)
- **Dashboard shell**: role-based sidebar links, mobile sheet, topbar account link, logout; active route highlighting; guards redirect non-matching roles

---

## 16. Business Rules & Formulas

| Area | Rule |
|---|---|
| Currency | BDT (`formatPrice` renders `৳` rounded to integer; cart/order round to 2 decimals) |
| Delivery fee | `subtotal >= 1000` → 0, else 50; empty cart → 0 |
| Free delivery threshold | ৳1000 |
| Order number | `SB-YYYYMMDD-XXXXXX` random 6 chars |
| Commission | `commissionAmount = round2(groupSubtotal * seller.commissionRate / 100)`; `sellerEarning = round2(groupSubtotal - commissionAmount)`; commission on discounted subtotal |
| Seller settlement | Delivered package → `paymentStatus=PAID`, `settlementStatus=ELIGIBLE`; admin payout `POST /payout/admin/pay` creates `SellerPayout` and marks packages `PAID` (payoutId set); cancelled packages never payable |
| Delivery ownership | Seller: prepare up to `READY` (can cancel before READY); Admin delivery team: `READY → OUT_FOR_DELIVERY → DELIVERED` / cancel before dispatch |
| Weekly discount | percentage `price * (1 - value/100)` or fixed `price - value`; clamp min 0; round 2 |
| Weekly discount limits | percentage ≤ 90; fixed < lowest active variant raw price; end > start and > now; no overlapping PENDING/APPROVED active offer |
| Product variant | exactly one variant allowed through API; `isDefault` forced true; price > 0; MRP optional and ≥ price; stock integer ≥ 0 |
| Expiry | `expiryDate` cannot be in the past (server validation) |
| Low stock | variant stock ≤ product `lowStockThreshold` (default 5) and > 0 → product page shows "Only X left"; seller list shows low-stock badge |
| Product visibility | auto-published APPROVED; hidden if `isHiddenByAdmin` or `!isActive` or deleted/category/seller inactive; hidden product cannot be featured |
| Feature limit on homepage | up to 5 featured products (1 big + 4 small), fallback top-rated latest |
| Cart merge | quantities merge existing + guest; clamped to `min(99, variant.stock)`; unavailable items skipped |
| Order cancellation | customer: only PLACED/CONFIRMED and no delivered seller orders; seller: up to PACKING (admin can cancel READY); cancel restores stock |
| Delivery slot | capacity checked per date against non-cancelled orders; full slots disabled in checkout |
| Review | only delivered order items; one review per order item; recompute seller average rating |
| Auth cookies | HttpOnly; production `SameSite=None; Secure`; dev `SameSite=Lax`; cookie `maxAge` parsed from env into ms: access cookie 1d, refresh + Better Auth session cookies 7d (Better Auth session expires 7d, sliding update 1d) |
| OTP | 6 digits, 2 minutes expiry; resend endpoint available; OTP sent on normal registration and legacy guest-seller approval |

---

## 17. Environment Variables

### Backend (`.env` / Vercel backend project)

| Variable | Description |
|---|---|
| `NODE_ENV` | `development` / `production` |
| `PORT` | Server port (dev) |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_URL` | Backend base URL for Better Auth (local `http://localhost:5000`, prod backend URL) |
| `BETTER_AUTH_SECRET` | Better Auth secret |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` | JWT secrets |
| `ACCESS_TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN` | JWT expiry durations |
| `BETTER_AUTH_SESSION_TOKEN_EXPIRES_IN`, `BETTER_AUTH_SESSION_TOKEN_UPDATE_AGE` | Session cookie settings |
| `EMAIL_SENDER_SMTP_USER/PASS/HOST/PORT/FROM` | Nodemailer SMTP config |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Google OAuth |
| `FRONTEND_URL` | Frontend origin (CORS, verify links, OAuth redirects) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image uploads |
| `CORS_ORIGINS` (optional) | Extra comma-separated allowed origins |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (optional seed) | Seeded admin credentials (default `admin@sobjibazar.com` / `Admin@12345`) |

### Frontend (`.env.local` / Vercel frontend project)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend URL (`http://localhost:5000` local, `https://sobji-bazar-backend.vercel.app` prod). Used for SSR fetches and Next rewrite destination |
| `BACKEND_URL` (optional) | Override rewrite destination if needed |
| `API_URL` (optional server-side) | Optional server-only API URL override |
| `NEXT_PUBLIC_EMAILJS_*` (optional) | Contact form EmailJS keys (defaults exist in `ContactThird.tsx`) |

---

## 18. Deployment (Vercel)

### Backend

1. `pnpm build` = `prisma generate --config prisma7.config.ts && tsc && mkdir -p dist/src/app/templates && cp src/app/templates/*.ejs dist/src/app/templates/`
2. Output directory: `dist`; start entry `dist/src/server.js`
3. Vercel env vars: all required + `NODE_ENV=production`, `BETTER_AUTH_URL=https://sobji-bazar-backend.vercel.app`, `FRONTEND_URL=https://sobji-bazar-chi.vercel.app`
4. ESM requirements:
   - Prisma generator uses `moduleFormat = "esm"` and `importFileExtension = "js"`
   - All relative imports in `src/` use `.js` extension; `tsconfig.json` uses `module: NodeNext`, `moduleResolution: NodeNext`
   - `src/generated/` is gitignored; Prisma client is generated during Vercel build
5. Database pool: `src/app/lib/prisma.ts` uses explicit `pg.Pool` with `max: 1` on serverless (`VERCEL`/Lambda env) and `max: 3` locally, `idleTimeoutMillis: 5000`, `connectionTimeoutMillis: 10000`, `allowExitOnIdle: true` to avoid `P2037 TooManyConnections`
6. CORS & trusted origins: `src/app/config/origins.ts` allows `FRONTEND_URL`, `BETTER_AUTH_URL`, localhost, `CORS_ORIGINS`, and `https://sobji-bazar*.vercel.app`; used by both `cors()` in `app.ts` and Better Auth `trustedOrigins`
7. Google OAuth production: add redirect URI `https://sobji-bazar-backend.vercel.app/api/auth/callback/google`. If frontend proxies `/api/auth/*` and you want OAuth cookies first-party on the frontend domain, set `BETTER_AUTH_URL` to the frontend URL and register `https://<frontend>/api/auth/callback/google` instead.

### Frontend

1. Vercel env: `NEXT_PUBLIC_API_URL=https://sobji-bazar-backend.vercel.app`; redeploy after env changes (`NEXT_PUBLIC_*` is inlined at build time)
2. `next.config.ts` rewrites `/api/:path*` → backend; browser uses relative URLs; SSR uses absolute backend URL
3. Because browser requests go to same origin, auth cookies are first-party; no CORS or third-party-cookie blocking issues
4. Images: local public images via `next/image`; dynamic Cloudinary URLs rendered with plain `<img>` (no `remotePatterns` config needed)

---

## 19. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `ERR_MODULE_NOT_FOUND .../generated/prisma/enums` on Vercel | Node ESM requires `.js` extensions; source/generated imports lacked extension | All relative imports use `.js`; Prisma generator `importFileExtension = "js"`, `moduleFormat = "esm"`; tsconfig NodeNext |
| `PrismaClientKnownRequestError P2037 too many connections for role ...` | Too many DB connections from serverless/local Prisma pools | Explicit small `pg.Pool` (`max: 1` serverless), idle timeout, redeploy; avoid multiple dev processes; consider Prisma Accelerate/pooler at scale |
| CORS error `No Access-Control-Allow-Origin` | Frontend origin not in backend allowlist | Add frontend to `FRONTEND_URL` or `CORS_ORIGINS`; origins.ts also allows `sobji-bazar*.vercel.app`; redeploy backend |
| Login POST 200 but `/auth/me` and `/admin/dashboard` 401 | Cross-origin cookies blocked (third-party cookie) or `NODE_ENV` not production | Frontend `/api/*` same-origin rewrite proxy (implemented); ensure backend `NODE_ENV=production` for `SameSite=None; Secure` cookies; hard refresh |
| Google login redirect/cookie issues | OAuth callback goes to backend domain while frontend uses proxy | Set production `BETTER_AUTH_URL`/redirect URI as noted in Deployment section |
| `P2028` transaction timeout | Remote DB latency / transaction > timeout | Global transaction options `{ maxWait: 10000, timeout: 30000 }`; approve/update transactions use 20–30s timeouts |
| Product page shows old price after editing | Browser/Next cache or admin changes | Hard refresh; Next server fetches use `cache: 'no-store'` |
| Product not visible after seller upload | Product hidden by admin, inactive, category/seller inactive, or stock 0 only affects `inStock` filter | Check Product visibility in Admin → Products; toggle Show on storefront; product is auto-APPROVED on create |
| Stale `.next/types` after moving routes | Next.js generated types | Run `npm run build` before `npm run typecheck` |
| Email sending fails silently | SMTP/env invalid; templates path | Check SMTP env; templates copied to `dist/src/app/templates` during build; `process.cwd()` must be app root |

---

## 20. Future Improvements

- Dedicated **collections** model for homepage sections instead of category-slug mapping (curated product ordering)
- Product-level tags/keywords for richer search (currently name/description/brand)
- Real payment gateway (bKash/Nagad/SSLCOMMERZ) — `ONLINE` enum exists, COD only implemented
- Automated payment gateway for payouts (currently recorded manually) and online customer payments/refunds
- Partial cancellation flow for individual undelivered seller packages after one package is delivered
- Server-synced wishlist table and merge on login
- Prisma Accelerate / external connection pooler for high-traffic serverless
- Category-specific attribute templates validated at API level (currently UI-driven)
- Search-term analytics to add search velocity to Trending ranking (currently views, wishlist, cart adds, recent sales/reviews)
- Automated tests (Vitest/Jest + Supertest) and CI pipeline
- Rate limiting on public/auth endpoints
