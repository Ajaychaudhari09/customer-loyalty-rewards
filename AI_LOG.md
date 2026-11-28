# AI Interaction Log (`AI_LOG.md`)

This log records key prompts, architectural decisions, and concrete cases where AI-generated code had security or concurrency flaws, how they were caught, and how they were fixed.

---

## 1. Phase 1 — Requirement Gap Analysis (Proof of Purchase)
- **Prompt Summary:** *"Analyze how a factory selling physical products in boxes can prove purchase without retailer POS integration, and document all assumptions in ASSUMPTIONS.md."*
- **Decision:** Chose single-use inside-the-box `BOX-XXXX-XXXX` codes (40-bit unambiguous Base32) rather than external UPC/EAN barcodes, which can be scanned in stores without buying.

## 2. Phase 2 — Security Mistake #1: Plaintext Box Codes Stored in Database
- **What the AI Initially Suggested:** Storing generated box codes directly in a `code TEXT UNIQUE` column in SQLite.
- **How I Noticed It Was Wrong:** Anyone with read access to a database backup (or SQLite file) could harvest all unredeemed box codes and claim every reward.
- **How I Fixed It:** Stored only `HMAC-SHA256(canonical_code, CODE_HMAC_PEPPER)` in `claim_codes.code_hash`, keeping only the last 4 characters (`code_hint`) for support lookup. Verified in `test_02_batch_codes_stored_as_hmac_not_plaintext`.

## 3. Phase 2 — Concurrency Mistake #2: Read-Then-Write Race on Code Claim & Reward Redemption
- **What the AI Initially Suggested:** Running `SELECT status FROM claim_codes` followed by a separate `UPDATE claim_codes SET status='redeemed'` (and similarly checking `points_balance >= cost` in Python before deducting).
- **How I Noticed It Was Wrong:** Under concurrent requests (two tabs or scripts hitting `/api/claim` or `/api/redeem` simultaneously), both requests pass the `SELECT` check before either writes, allowing double-claiming a box code or driving a customer's `points_balance` negative.
- **How I Fixed It:** Wrapped claims and redemptions in `BEGIN IMMEDIATE` transactions using atomic conditional updates (`WHERE id = ? AND status = 'unused'` and `WHERE id = ? AND points_balance >= ?`) and checking `cursor.rowcount == 1`. Verified with `test_04_concurrent_double_claim_race_prevented` and `test_05_concurrent_double_redeem_never_negative`.

## 4. Phase 3 — Immutable Ledger & Anti-Fraud Monitoring
- **Prompt Summary:** *"Add an append-only point_ledger table and track repeated invalid/duplicate claim attempts in fraud_alerts for the factory owner."*
- **Outcome:** Every earn, redeem, and rejection-refund appends an immutable row in `point_ledger`, and `FailedAttemptTracker` logs `fraud_alerts` after 5 failed attempts.

## 5. Phase 4 — Customer & Factory Owner Portals + GitHub Pages Fallback
- **Prompt Summary:** *"Build a clean customer claim portal (`/`) and protected factory owner console (`/admin`) with CSV batch export and a static `/docs` GitHub Pages demo."*
- **Outcome:** Created `static/index.html`, `static/admin.html`, and `docs/` static preview.

## 6. Phase 5 — Automated Security & Concurrency Verification
- **Outcome:** Built `tests/test_app.py` (7/7 passing) covering admin auth, HMAC code hashing, concurrent claim/redeem race prevention, rate limiting, fraud alerts, batch revocation, and redemption refunds.
