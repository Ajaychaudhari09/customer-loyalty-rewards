# Factory Box Loyalty Rewards System

A secure, anti-fraud **Customer Loyalty Rewards System** for a factory selling physical products in boxes—built with **FastAPI**, **SQLite (WAL)**, **HMAC-SHA256**, and **Vanilla HTML/CSS/JS**.

---

## Features
- **Proof of Purchase:** Single-use inside-the-box codes (`BOX-XXXX-XXXX`, 40-bit unambiguous Base32) stored only as `HMAC-SHA256` hashes.
- **Anti-Fraud & Concurrency Protection:**
  - Atomic `BEGIN IMMEDIATE` single-use code redemption (`409 Conflict` on duplicate/concurrent claims).
  - Atomic balance deduction (`points_balance >= cost`) preventing negative-balance race conditions.
  - Sliding-window rate limiting (`429`) + automatic `fraud_alerts` logging on repeated invalid attempts.
  - Immutable append-only `point_ledger` audit trail.
- **Factory Owner Console (`/admin`):**
  - Protected by constant-time `X-Admin-Token` authentication.
  - Generate box-code batches & download printable CSVs for the packaging line.
  - Monitor redemption rates, fulfill/reject customer reward redemptions (with automatic point refunds on rejection), manage rewards, and revoke compromised batches.

---

## Setup & Run Locally

```bash
# 1. Create virtual environment & install dependencies
python3 -m venv .venv
source .venv/bin/activate   # On Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 2. Configure environment variables
cp .env.example .env
# Edit CODE_HMAC_PEPPER and ADMIN_ACCESS_TOKEN in .env

# 3. Run the server
uvicorn app.main:app --host 0.0.0.0 --port 8001
```

Open:
- **Customer Claim & Rewards Portal:** `http://localhost:8001/`
- **Factory Owner Console:** `http://localhost:8001/admin`
- **API Docs:** `http://localhost:8001/docs`

---

## Running Automated Tests

```bash
python -m pytest -v
```

Tests verify:
1. Admin token authentication (`401` vs `200`)
2. HMAC-SHA256 code storage (no plaintext codes in DB)
3. Single-use claim & duplicate rejection (`409`)
4. Concurrent double-claim race prevention (`ThreadPoolExecutor`)
5. Concurrent double-redeem race prevention (no negative balance)
6. Rate limiting (`429`) & `fraud_alerts` logging
7. Batch revocation & rejected-redemption point refunds
