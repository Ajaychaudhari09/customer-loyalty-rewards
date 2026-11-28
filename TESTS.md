# Test Plan & Verification Results — BoxMint (Assignment 2)

## Core PHP + MySQL Verification Matrix

| Test Case | Steps | Expected Result |
|---|---|---|
| **T1 · First-Time Customer Sign Up** | Visit `index.html` unauthenticated, choose **First Time · Sign Up**, enter Name, optional Email/Phone, Password (&ge;6 chars), submit. | `POST api/auth.php` returns `201`, inserts into MySQL `customers`, starts `HttpOnly` PHP session, unlocks wallet & claim form. |
| **T2 · Revisiting Name + Password Login** | Sign out, choose **Revisiting · Sign In**, enter same Name + Password, submit. | `POST api/auth.php` verifies `password_verify()`, restores session, balance, tier, and ledger. |
| **T3 · Session Protection on Endpoints** | Call `POST api/claim.php` or `POST api/redeem.php` without session cookie. | Returns `401` (`Please sign in or sign up before claiming a box code.`). |
| **T4 · Owner Batch Mint & Single-Use Claim** | In `admin.html`, authenticate with `ADMIN_ACCESS_TOKEN`, mint 5 codes, claim 1 code in `index.html`. | Balance increases by `points_value`, `point_ledger` records `claim`, `claim_codes.status` becomes `redeemed`. |
| **T5 · Duplicate Code Reuse & Fraud Alert** | Attempt to claim the same `BOX-XXXX-XXXX` code a second time. | Returns `409` (`This box code has already been redeemed.`) and logs an entry in `fraud_alerts`. |
| **T6 · Atomic Redemption & Refund** | Redeem a reward, then reject it in `admin.html`. | Points deducted atomically (`points_balance >= cost`); rejection refunds points and logs `admin_adjust` in `point_ledger`. |
| **T7 · Public GitHub Pages (`/docs`)** | Open `/docs/index.html` in incognito (no GitHub login, no PHP). | Auth Gate, demo codes (`BOX-DEMO-2026`), tier progress bar, rewards work client-side. |
