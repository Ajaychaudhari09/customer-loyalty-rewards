# Assumptions & Requirement Gap Decisions

Every ambiguity in the Assignment 2 brief was resolved explicitly below before writing application code.

---

## 1. How a Customer Proves They Bought a Product
- **Gap:** The brief states *"a factory that produces physical products sold in boxes"* without specifying how proof of purchase works.
- **Assumption:** Each physical product box contains a **unique, single-use printed/QR claim code** inside the sealed box (format: `BOX-XXXX-XXXX`, 8 Base32 characters = 40 bits of entropy, excluding ambiguous `0/O/1/I/L`).
- **Why this option:** External retail barcodes (UPC/EAN) are identical across every box and can be photographed in a store without purchasing. Receipt OCR is error-prone across different retailers. An inside-the-box single-use code proves the box was opened by the buyer and requires zero retailer integration.

## 2. Customer Identification & Returning Loyalty Balance
- **Gap:** No login/registration flow is specified for retail buyers.
- **Assumption:** Customers identify with their **Email or Phone** (normalized) + **Display Name** when claiming a code or redeeming rewards. No heavy password onboarding is required to claim points, reducing friction at the unboxing moment.
- **Why this option:** Frictionless onboarding maximizes scan-and-claim conversion while keeping a persistent `customers` record and `points_balance`.

## 3. Fraud & Code Reuse Prevention
- **Gap:** No specific anti-fraud thresholds or concurrency rules are defined.
- **Assumption:**
  1. **Hashed Code Storage:** Raw codes are never stored in plaintext in the database; only `HMAC-SHA256(normalized_code, CODE_HMAC_PEPPER)` is stored. Even a database leak does not expose unredeemed box codes.
  2. **Atomic Single-Use Redemption:** `claim_codes` uses an atomic conditional `UPDATE ... WHERE id = ? AND status = 'unused'` inside a `BEGIN IMMEDIATE` SQLite transaction so concurrent requests claiming the same code result in exactly 1 success (`200`) and all others failing (`409 Conflict`).
  3. **Atomic Balance Deduction:** Reward redemptions use `UPDATE customers SET points_balance = points_balance - ? WHERE id = ? AND points_balance >= ?` so concurrent redemptions cannot produce a negative balance.
  4. **Rate Limiting & Fraud Alerts:** Claim attempts are rate-limited (`10/min` per IP), and repeated invalid/duplicate attempts (`>= 5`) log an entry in `fraud_alerts` for the factory owner.

## 4. Factory Owner Management & Access Control
- **Gap:** No authentication mechanism is specified for the factory owner dashboard.
- **Assumption:** The `/admin` portal and `/api/admin/*` endpoints are protected by a configurable `ADMIN_ACCESS_TOKEN` verified via constant-time `hmac.compare_digest()`.
- **Capabilities:** Generate & export printable CSV box-code batches, monitor redemption rates & fraud alerts, manage the reward catalog, fulfill/reject reward redemptions, and revoke compromised batches.

## 5. Loyalty Tiers & Expiration
- **Assumption:** Customers earn points per box (configured per batch, default `100 pts`), progress through **Bronze (0+)**, **Silver (500+)**, and **Gold (1,500+)** tiers, and batches support optional expiration dates.
