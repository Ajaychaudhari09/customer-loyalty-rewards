# System Architecture

## 1. Tech Stack & Rationale

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Backend API** | **Python + FastAPI** | High-clarity typed routes, automatic OpenAPI docs, async support, minimal boilerplate. |
| **Database** | **SQLite (WAL mode)** | Zero-config ACID persistence; `BEGIN IMMEDIATE` + conditional `UPDATE` guarantees atomic single-use code redemption and non-negative balances. |
| **Cryptography** | **HMAC-SHA256 + `secrets`** | Cryptographically random Base32 box codes (`secrets.choice`) stored only as keyed HMAC hashes; constant-time admin token verification. |
| **Frontend UI** | **Vanilla HTML5 / CSS3 / ES6 JS** | Fast, zero-build, mobile-first customer claim portal (`/`) and factory owner console (`/admin`). |
| **GitHub Pages** | **Static `/docs` Showcase** | Allows graders to preview the customer claim flow and owner dashboard in-browser without running a server. |

---

## 2. System & Anti-Fraud Flow

```mermaid
flowchart LR
    subgraph Factory["Factory Packaging Line"]
        Owner["Factory Owner (/admin)"] -->|Generate Batch + CSV| AdminAPI["POST /api/admin/batches"]
        AdminAPI -->|Store HMAC-SHA256 Hashes| DB[("SQLite WAL")]
    end

    subgraph Customer["Customer (Mobile / Web)"]
        Buyer["Buyer Opens Box"] -->|Enter Email + Code| ClaimAPI["POST /api/claim"]
        ClaimAPI --> RL["Sliding-Window Rate Limiter"]
        RL -->|BEGIN IMMEDIATE| Atomic["UPDATE claim_codes SET status='redeemed'\nWHERE code_hash=? AND status='unused'"]
        Atomic -->|1 row updated| Ledger["Append point_ledger + Credit Balance"]
        Atomic -->|0 rows / Invalid| Fraud["Log fraud_alerts if >= threshold"]
    end
```

---

## 3. Data Model (SQLite)

```mermaid
erDiagram
    CODE_BATCHES ||--o{ CLAIM_CODES : contains
    CUSTOMERS ||--o{ CLAIM_CODES : redeems
    CUSTOMERS ||--o{ POINT_LEDGER : records
    CUSTOMERS ||--o{ REDEMPTIONS : requests
    REWARDS ||--o{ REDEMPTIONS : fulfills

    CODE_BATCHES {
        string id PK
        string product_sku
        string product_name
        int points_value
        int quantity
        string expires_at
        datetime created_at
    }

    CLAIM_CODES {
        string id PK
        string batch_id FK
        string code_hash UK "HMAC-SHA256"
        string code_hint "Last 4 chars for support"
        string status "unused | redeemed | revoked"
        string redeemed_by FK
        datetime redeemed_at
    }

    CUSTOMERS {
        string id PK
        string contact_key UK "Normalized email/phone"
        string display_name
        int points_balance
        int lifetime_points
        datetime created_at
    }

    POINT_LEDGER {
        string id PK
        string customer_id FK
        int delta
        string reason "claim | redeem | admin_adjust"
        string reference_id
        datetime created_at
    }

    REWARDS {
        string id PK
        string title
        string description
        int points_cost
        boolean is_active
    }

    REDEMPTIONS {
        string id PK
        string customer_id FK
        string reward_id FK
        int points_spent
        string status "pending | fulfilled | rejected"
        datetime created_at
    }

    FRAUD_ALERTS {
        string id PK
        string ip_hash
        string contact_key
        string reason
        int attempt_count
        datetime created_at
    }
```
