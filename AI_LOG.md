# AI Interaction Log — BoxMint (Assignment 2: Customer Loyalty Rewards System)

This log documents key prompts, architectural decisions, and **concrete AI mistakes caught and fixed** across the full build of **BoxMint** (from initial planning through Three.js 3D Factory Box, Core PHP 8+ & MySQL 8+ migration, and GitHub Pages verification).

---

## Key Prompts & Interactions

1. **Prompt 1 — Plan Before Coding & Security First:** Instructed the AI not to code immediately—first plan the decoupled static frontend + secured backend architecture, proof-of-purchase (`BOX-XXXX-XXXX`), and 5-milestone commit strategy (`ASSUMPTIONS.md`, `ARCHITECTURE.md`, `.env.example`).
2. **Prompt 2 — UI/UX Overhaul & Three.js Loyalty Stage:** Directed the AI to unify the interface under Midnight Black & Electric Blue (`#07090E`, `#0F1420`, `#2563EB`, `#38BDF8`) with pill CTAs, tier progress bar (`Bronze -> Silver -> Gold`), and an interactive Three.js Factory Box + Home Delivery diorama (`assets/js/loyalty3d.js`).
3. **Prompt 3 — Core PHP 8+ & MySQL 8+ Migration + Public GitHub Pages:** Directed the AI to migrate the backend to zero-framework Core PHP 8+ + MySQL InnoDB (`sql/schema.sql`, `config/db.php`, `api/*.php`) and provide a standalone `/docs` static demo for public GitHub Pages without login.
4. **Prompt 4 — Unified Name+Password Login & First-Time Sign-Up Gate:** Required unauthenticated customers to be prompted to Sign In with Name & Password (revisiting) or Sign Up (first-time).
5. **Prompt 5 — Scroll Smoothness & Pure-JS `/docs` Verification:** Directed the AI to remove `about.html`, remove glitchy scroll-hijacking, and ensure `/docs` runs 100% in JavaScript with zero PHP calls.

---

## AI Mistakes Caught & Fixed

| # | AI Mistake | How We Noticed | How It Was Fixed |
|---|---|---|---|
| 1 | **Race Condition on Claim & Redeem** | Concurrency analysis showed separate `SELECT` then `UPDATE` allowed double-claiming a box code or negative `points_balance`. | Wrapped in MySQL InnoDB transactions with `SELECT ... FOR UPDATE` and atomic `UPDATE ... WHERE status = 'unused'` / `WHERE points_balance >= ?`. |
| 2 | **Unauthenticated Wallet Endpoints** | Code audit showed `claim.php`, `redeem.php`, `rate.php`, and `customer.php` trusted raw `contact` strings instead of `$_SESSION['boxmint_customer_id']`. | Added `currentCustomer($pdo)` in `api/bootstrap.php` and enforced `401` when no authenticated session exists. |
| 3 | **MySQL 8.0 Incompatible `ALTER TABLE` & Broken `/admin` Link** | `sql/schema.sql` used MariaDB-only `ADD COLUMN IF NOT EXISTS`, and `index.html` linked to `/admin` (404 on GitHub Pages). | Placed `password_hash` and `display_name UNIQUE` in `CREATE TABLE customers` and fixed links to `admin.html`. |
| 4 | **GitHub Pages `docs/js/admin.js` Calling `.php`** | Static audit of `/docs` revealed `docs/js/admin.js` still fetched `api/admin.php` and `docs/auth.html` used old `localStorage` keys. | Rewrote `docs/auth.html` and `docs/js/admin.js` in 100% pure JS using `bm_demo_store` in `localStorage`. |
| 5 | **Glitchy Scroll & Inline Script Syntax Error** | Lenis/ScrollTrigger + `window.scrollY` rotation caused scroll jitter, and regex cleanup left a stray comma in `index.html`. | Restored smooth native scrolling, removed `scrollY` jitter, and fixed the inline `<script>` in `index.html` and `docs/index.html`. |
