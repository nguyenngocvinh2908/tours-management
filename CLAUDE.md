# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Node.js/TypeScript tour management application built with Express, Sequelize (MySQL), and Pug templates. The app handles tours, categories, user authentication, cart/checkout, vouchers, Cloudinary image uploads, and an **AI Travel Assistant chatbot** powered by Google Gemini. Includes a full admin panel for managing tours, categories, orders, users, roles, and vouchers.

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

### Routes (`routes/`)
**Client** (`routes/client/`):
- `index.ts` - Mounts all client routers with global middlewares:
  - `cartId` - Creates/validates cart cookie, exposes `miniCartQuantity` to locals
  - `auth.infoUser` - Loads user from cookie token to `res.locals.user`
- Routers: `UserRouter`, `TourRouter`, `CategoryRouter`, `SearchRouter`, `CartRouter`, `CheckoutRouter`, `chatbotRoutes`
- Auth-protected: `/checkout` requires `auth.requireAuth`
- **Chatbot API**: `/api/chatbot/ask` (POST) - AI Travel Assistant endpoint

**Admin** (`routes/admin/`):
- `index.ts` - Mounts admin routers with `auth.requireAdminAuth` middleware
- Routers: `AdminAuthRouter`, `AdminDashboardRouter`, `AdminTourRouter`, `AdminCategoryRouter`, `AdminOrderRouter`, `AdminUserRouter`, `AdminRoleRouter`, `AdminVoucherRouter`
- All admin routes protected by `requireAdminAuth` and `requirePermission` (role-based access control)

### Controllers (`controllers/`)
**Client** (`controllers/client/`):
- `user.ts` - Register, login, logout, profile, change password, order history
- `cart.ts` - Cart CRUD, voucher apply/remove, quantity updates
- `tour.ts` - Tour listing, detail, category filter
- `category.ts` - Category listing
- `search.ts` - Search functionality
- `checkout.ts` - Order placement, success page, order status check
- `chatbot.ts` - AI Travel Assistant (Google Gemini): fetches active tours/vouchers, injects as context, streams responses

**Admin** (`controllers/admin/`):
- `auth.ts` - Admin login/logout
- `dashboard.ts` - Dashboard stats
- `tour.ts` - Full CRUD + import/export/duplicate/change-multi
- `category.ts` - Full CRUD + import/export/duplicate/change-multi
- `order.ts` - Order management, status changes, stock sync
- `user.ts` - User management
- `role.ts` - Role/permission management, permissions page
- `voucher.ts` - Voucher CRUD + import/export/duplicate/change-multi

### Middlewares
**Client** (`middlewares/client/`):
- `auth.ts` - `requireAuth` (protect routes), `checkGuest` (redirect logged-in users from login), `infoUser` (populate `res.locals.user`)
- `cart.ts` - `cartId` (cookie-based cart persistence, creates cart record if missing)
- `uploadCloud.ts` - `uploadSingle` (Multer + Cloudinary stream upload)

**Admin** (`middlewares/admin/`):
- `auth.ts` - `requireAdminAuth` (protect admin routes), `checkAdminGuest` (redirect logged-in admins), `requirePermission` (role-based access control)
- `uploadCloud.ts` - `uploadSingle`, `uploadMultiple` (Multer + Cloudinary for admin)

### Models (`models/`)
Sequelize models with soft-delete pattern (`deleted` boolean, `deletedAt` timestamp):
- `User` - Auth, profile, tokenUser for cookie auth
- `Tour` - Tours with images (TEXT), price, discount, stock, slug
- `Category` - Tour categories
- `TourCategory` - Many-to-many link between Tour and Category
- `Cart` / `CartItem` - Session-based cart (cookie `cart_id`)
- `Order` / `OrderItem` - Placed orders
- `Voucher` - Discount codes (percent/fixed, min order, stock, date range)
- `Role` - Admin roles with permissions (JSON array of permission keys)

### Helpers (`helpers/`)
- `formatCartData.ts` - Transforms cart items with tour data for views
- `formatVoucherData.ts` - Validates/applies voucher logic
- `handleImageTour.ts` - `getFirstImage()`, `getAllImages()` extracts images from JSON string
- `uploadToCloudinary.ts` - Stream upload to Cloudinary
- `slugToTitle.ts` - Converts slug to title case
- `generate.ts` - `generateRandomString()` for unique IDs/slugs
- `multer.ts` - Multer configuration (memory storage)
- `createSlug.ts` - `createSlug()` generates URL-friendly slugs from strings
- `importExport.ts` - Excel/CSV import/export utilities (parseImportFile, sendExportResponse, escapeXml)
- `permissions.ts` - Role-based permissions system (ALL_PERMISSION_KEYS, PERMISSION_MODULES, getFirstAccessibleAdminRoute)

### Views
Pug templates organized by area:
- **Client** (`views/client/`) - carts, tours, user, checkout, home, search, layout, partials (chatbot)
- **Admin** (`views/admin/`) - layouts, partials (sider), mixins (data-grid), pages for each resource (tours, categories, orders, users, roles, vouchers, dashboard, auth)

### Client-side JS
Static assets organized by area:
- **Client** (`public/client/js/`) - cart, auth, checkout, profile, search, tours, theme, user-orders, alert/toast helpers, **chatbot**
- **Admin** (`public/admin/js/`) - tours, categories, orders, users, roles, vouchers, data-grid, auth, alert
- **Admin CSS** (`public/admin/css/`) - per-resource stylesheets + admin.css
- **Client CSS** (`public/client/css/`) - per-page stylesheets + **chatbot.css**

## Key Patterns

1. **Cookie-based sessions**: `cart_id` (cart), `tokenUser` (auth), `voucher_code` (discounts)
2. **Soft deletes**: All models use `deleted: boolean` + `deletedAt` instead of hard deletes
3. **Middleware locals**: `res.locals.user`, `res.locals.miniCartQuantity` available in all Pug views
4. **Sequelize associations**: Used in queries via `include` (e.g., CartItem → Tour)
5. **Error handling**: Try/catch in controllers, redirect on failure, JSON responses for AJAX endpoints
6. **Admin RBAC**: Roles with permission keys (e.g., `tours_view`, `orders_edit`); `requirePermission` middleware checks access; `getFirstAccessibleAdminRoute` redirects admins to first allowed page
7. **Import/Export**: Excel (xlsx) import/export for admin resources with validation
8. **Image handling**: Images stored as JSON string in DB; `getFirstImage()`/`getAllImages()` helpers extract for views
9. **AI Chatbot**: Google Gemini integration — fetches live tours/vouchers on each request, injects as system instruction, maintains chat history in `sessionStorage`, widget included in default layout

## Environment Variables

Required in `.env` (not committed):
```
DATABASE_NAME, USER_NAME, DATABASE_PASSWORD, DATABASE_HOST
CLOUD_NAME, API_KEY, API_SECRET (Cloudinary)
GEMINI_API_KEY (Google Generative AI for chatbot)
PORT (optional, default 3000)
```

## Database

MySQL on port 3307. Sequelize auto-creates tables on sync (not explicitly called in code shown).

## Adding New Features

**Client feature:**
1. Add model in `models/`
2. Add controller in `controllers/client/`
3. Add router in `routes/client/`
4. Register router in `routes/client/index.ts`
5. Add Pug views in `views/client/`
6. Add client JS in `public/client/js/` if needed

**Admin feature:**
1. Add model in `models/` (if new entity)
2. Add controller in `controllers/admin/`
3. Add router in `routes/admin/`
4. Register router in `routes/admin/index.ts`
5. Add permission keys to `helpers/permissions.ts` (ALL_PERMISSION_KEYS, PERMISSION_MODULES)
6. Add Pug views in `views/admin/pages/<resource>/`
7. Add client JS in `public/admin/js/<resource>.js` if needed
8. Add CSS in `public/admin/css/<resource>.css` if needed