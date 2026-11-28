# BoxMint — Factory Box Loyalty Rewards System (Assignment 2)

A secure, anti-fraud **Customer Loyalty Rewards System** built with **HTML5 / CSS3 / ES6 JavaScript + Three.js** on the frontend and **Core PHP 8+ (zero frameworks) + MySQL 8+ (InnoDB)** on the backend, with a standalone **GitHub Pages (`/docs`)** public demo mode.

- **GitHub Repository:** `https://github.com/Ajaychaudhari09/customer-loyalty-rewards` (Public, accessible without login)
- **Live GitHub Pages Demo:** `https://ajaychaudhari09.github.io/customer-loyalty-rewards/`

---

## Key Features & Assignment 2 Requirements

1. **First-Time Sign Up & Revisiting Name + Password Login (`index.html`, `auth.html`, `api/auth.php`):**
   - Customers visiting the portal are prompted to either **Sign In (Name or Email/Phone + Password)** if revisiting or **Sign Up (Name, Optional Contact & Password)** on their first visit.
   - All claim, redeem, balance, and product-rating endpoints (`api/claim.php`, `api/redeem.php`, `api/customer.php`, `api/rate.php`) are strictly bound to the authenticated PHP session (`HttpOnly`, `SameSite=Lax`).
2. **Proof of Purchase (`BOX-XXXX-XXXX`):**
   - Factory owner mints batches of 40-bit unambiguous Base32 inside-box codes; plaintext codes are shown once for printing/CSV export and stored in MySQL only as `HMAC-SHA256` digests.
3. **Anti-Fraud & Concurrency Protection:**
   - MySQL `InnoDB` `SELECT ... FOR UPDATE` + atomic conditional `UPDATE` (`status = 'unused'` and `points_balance >= cost`), append-only `point_ledger`, and `fraud_alerts` logging with HMAC-hashed IPs.
4. **Factory Owner Console (`admin.html`, `api/admin.php`):**
   - Protected by constant-time `hash_equals()` `X-Admin-Token` authentication, supporting batch minting, CSV export, batch revocation, fraud alert monitoring, and redemption fulfillment/refunds.
5. **3D Factory Box + Home Delivery Stage & Scroll Choreography (`assets/js/loyalty3d.js`, `assets/js/scroll-motion.js`):**
   - Interactive Three.js Factory Box & House Delivery pedestal with spherical orbit drag and smooth camera transitions.

---

## Setup & Run (Core PHP + MySQL)

```bash
# 1. Import MySQL 8+ schema
mysql -u root -p < sql/schema.sql

# 2. Configure environment variables (never commit .env)
cp .env.example .env
# Edit DB_PASS, CODE_HMAC_PEPPER, and ADMIN_ACCESS_TOKEN in .env

# 3. Start Core PHP built-in server
php -S 0.0.0.0:8001
```

Open in your browser:
- **Customer Portal & Auth Gate:** `http://localhost:8001/index.html`
- **Sign In / Sign Up:** `http://localhost:8001/auth.html`
- **Factory Owner Console:** `http://localhost:8001/admin.html`

---

## Public GitHub Pages Deployment (No Login Required)

1. Set the GitHub repository visibility to **Public** (**Settings &rarr; General &rarr; Danger Zone &rarr; Change visibility**).
2. Go to **Settings &rarr; Pages**, select **Deploy from a branch**, choose **`main`** and folder **`/docs`**, and click **Save**.
3. Anyone can open `https://<your-username>.github.io/customer-loyalty-rewards/` without logging into GitHub and test with demo codes `BOX-DEMO-2026`, `BOX-MINT-7788`, or `BOX-GOLD-9900`.

---

## Tests

See [`TESTS.md`](TESTS.md) for the complete Core PHP + MySQL verification and concurrency test plan.

## Conversation History & Setup Log

See [`CONVERSATION_AND_SETUP_LOG.md`](CONVERSATION_AND_SETUP_LOG.md) for the full 4-iteration engineering log, bug fixes, and step-by-step PC setup guide.
