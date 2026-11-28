# BoxMint — Factory Box Loyalty Rewards System

A secure, anti-fraud **Customer Loyalty Rewards System** built with **HTML5 / CSS3 / ES6 JavaScript + Three.js** on the frontend and **Core PHP 8+ (zero frameworks) + MySQL (InnoDB)** on the backend, with a standalone **GitHub Pages (`/docs`)** demo mode.

- **GitHub Repository:** https://github.com/Ajaychaudhari09/customer-loyalty-rewards
- **Live GitHub Pages Demo (Pure HTML/CSS/JS):** `https://ajaychaudhari09.github.io/customer-loyalty-rewards/`

---

## Features
- **Proof of Purchase:** Single-use inside-the-box `BOX-XXXX-XXXX` codes (40-bit unambiguous Base32) stored only as `HMAC-SHA256` hashes in MySQL.
- **Anti-Fraud & Concurrency:** MySQL `InnoDB` `SELECT ... FOR UPDATE` + atomic conditional `UPDATE` (`status = 'unused'` and `points_balance >= cost`), append-only `point_ledger`, and `fraud_alerts` logging.
- **Owner Console (`admin.html`):** Protected by constant-time `hash_equals()` `X-Admin-Token` authentication, CSV batch export, batch revocation, and redemption fulfillment/refunds.

---

## Setup & Run (Core PHP + MySQL)

```bash
# 1. Import MySQL schema
mysql -u root -p < sql/schema.sql

# 2. Configure environment variables
cp .env.example .env
# Edit DB_PASS, CODE_HMAC_PEPPER, and ADMIN_ACCESS_TOKEN in .env

# 3. Start PHP built-in server
php -S 0.0.0.0:8001
```

Open:
- **Customer Portal:** `http://localhost:8001/index.html`
- **Owner Console:** `http://localhost:8001/admin.html`
