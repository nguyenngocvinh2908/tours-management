# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Node.js/TypeScript tour management application built with Express, Sequelize (MySQL), and Pug templates. The app handles tours, categories, user authentication, cart/checkout, vouchers, and Cloudinary image uploads.

## Commands

```bash
# Development - runs with hot reload via tsx
npm run dev

# No test suite configured (package.json shows "echo \"Error: no test specified\" && exit 1")
```

## Architecture

### Entry Point
- `index.ts` - Express app setup, middleware registration, route mounting, server start on port 3000 (or `process.env.PORT`)

### Configuration (`config/`)
- `database.ts` - Sequelize MySQL connection (port 3307), auto-authenticates on import
- `cloudinary.ts` - Cloudinary v2 config from env vars
- `bank.ts` - Static bank QR config (VietinBank/MB)

### Routes (`routes/client/`)
- `index.ts` - Mounts all client routers with global middlewares:
  - `cartId` - Creates/validates cart cookie, exposes `miniCartQuantity` to locals
  - `auth.infoUser` - Loads user from cookie token to `res.locals.user`
- Routers: `UserRouter`, `TourRouter`, `CategoryRouter`, `SearchRouter`, `CartRouter`, `CheckoutRouter`
- Auth-protected: `/checkout` requires `auth.requireAuth`

### Controllers (`controllers/client/`)
Each controller handles a domain:
- `user.ts` - Register, login, logout, profile, change password
- `cart.ts` - Cart CRUD, voucher apply/remove, quantity updates
- `tour.ts` - Tour listing, detail, category filter
- `category.ts` - Category listing
- `search.ts` - Search functionality
- `checkout.ts` - Order placement, success page

### Middlewares (`middlewares/client/`)
- `auth.ts` - `requireAuth` (protect routes), `checkGuest` (redirect logged-in users from login), `infoUser` (populate `res.locals.user`)
- `cart.ts` - `cartId` (cookie-based cart persistence, creates cart record if missing)
- `uploadCloud.ts` - `uploadSingle` (Multer + Cloudinary stream upload)

### Models (`models/`)
Sequelize models with soft-delete pattern (`deleted` boolean, `deletedAt` timestamp):
- `User` - Auth, profile, tokenUser for cookie auth
- `Tour` - Tours with images (TEXT), price, discount, stock, slug
- `Category` - Tour categories
- `Cart` / `CartItem` - Session-based cart (cookie `cart_id`)
- `Order` / `OrderItem` - Placed orders
- `Voucher` - Discount codes (percent/fixed, min order, stock, date range)

### Helpers (`helpers/`)
- `formatCartData.ts` - Transforms cart items with tour data for views
- `formatVoucherData.ts` - Validates/applies voucher logic
- `handleImageTour.ts` - `getFirstImage()` extracts first image from JSON string
- `uploadToCloudinary.ts` - Stream upload to Cloudinary
- `slugToTitle.ts`, `generate.ts` (random strings), `multer.ts` (Multer config)

### Views
Pug templates in `views/client/` organized by feature (carts, tours, user, checkout, etc.)

### Client-side JS
Static assets in `public/client/js/` - modules for cart, auth, checkout, profile, search, alert/toast helpers

## Key Patterns

1. **Cookie-based sessions**: `cart_id` (cart), `tokenUser` (auth), `voucher_code` (discounts)
2. **Soft deletes**: All models use `deleted: boolean` + `deletedAt` instead of hard deletes
3. **Middleware locals**: `res.locals.user`, `res.locals.miniCartQuantity` available in all Pug views
4. **Sequelize associations**: Used in queries via `include` (e.g., CartItem → Tour)
5. **Error handling**: Try/catch in controllers, redirect on failure, JSON responses for AJAX endpoints

## Environment Variables

Required in `.env` (not committed):
```
DATABASE_NAME, USER_NAME, DATABASE_PASSWORD, DATABASE_HOST
CLOUD_NAME, API_KEY, API_SECRET (Cloudinary)
PORT (optional, default 3000)
```

## Database

MySQL on port 3307. Sequelize auto-creates tables on sync (not explicitly called in code shown).

## Adding New Features

1. Add model in `models/`
2. Add controller in `controllers/client/`
3. Add router in `routes/client/`
4. Register router in `routes/client/index.ts`
5. Add Pug views in `views/client/`
6. Add client JS in `public/client/js/` if needed