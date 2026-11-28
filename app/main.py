import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.config import BASE_DIR, settings
from app.database import get_connection, init_db
from app.security import (
    FailedAttemptTracker,
    SlidingWindowRateLimiter,
    ValidationError,
    compute_tier,
    generate_box_code,
    hash_code,
    hash_ip,
    normalize_claim_code,
    normalize_contact,
    sanitize_name,
    verify_admin_token,
)

STATIC_DIR = BASE_DIR / "static"
claim_limiter = SlidingWindowRateLimiter(max_requests=settings.claim_rate_limit_per_minute, window_seconds=60)
admin_limiter = SlidingWindowRateLimiter(max_requests=settings.admin_rate_limit_per_minute, window_seconds=60)
fraud_tracker = FailedAttemptTracker(threshold=settings.fraud_alert_threshold, window_seconds=300)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(settings.database_path)
    yield


app = FastAPI(
    title="Factory Box Loyalty Rewards System",
    description="Single-use inside-box code verification, immutable point ledger, anti-fraud monitoring, and factory owner console.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def require_admin(request: Request, x_admin_token: Optional[str] = Header(None, alias="X-Admin-Token")) -> None:
    ip = request.client.host if request.client else "unknown"
    if not admin_limiter.allow(ip):
        raise HTTPException(status_code=429, detail="Too many admin requests.")
    if not verify_admin_token(x_admin_token, settings.admin_access_token):
        raise HTTPException(status_code=401, detail="Invalid or missing factory owner admin token.")


class ClaimRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    contact: str = Field(..., min_length=4, max_length=120)
    code: str = Field(..., min_length=8, max_length=32)


class RedeemRequest(BaseModel):
    contact: str = Field(..., min_length=4, max_length=120)
    reward_id: str


class CreateBatchRequest(BaseModel):
    product_sku: str = Field(..., min_length=2, max_length=40)
    product_name: str = Field(..., min_length=2, max_length=80)
    points_value: int = Field(..., ge=10, le=5000)
    quantity: int = Field(..., ge=1, le=500)
    expires_at: Optional[str] = None


class CreateRewardRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=4, max_length=240)
    points_cost: int = Field(..., ge=10, le=100000)


class UpdateRewardRequest(BaseModel):
    is_active: Optional[bool] = None
    points_cost: Optional[int] = Field(None, ge=10, le=100000)


class UpdateRedemptionRequest(BaseModel):
    status: str = Field(..., pattern="^(fulfilled|rejected)$")


def _record_fraud_if_needed(ip_hash: str, contact_key: Optional[str], reason: str) -> None:
    attempts = fraud_tracker.record_failure(ip_hash)
    if attempts >= settings.fraud_alert_threshold:
        now = datetime.now(timezone.utc).isoformat()
        with get_connection(settings.database_path, immediate=True) as conn:
            conn.execute(
                "INSERT INTO fraud_alerts (id, ip_hash, contact_key, reason, attempt_count, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), ip_hash, contact_key, reason, attempts, now),
            )


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def customer_portal() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/admin", response_class=HTMLResponse, include_in_schema=False)
async def admin_portal() -> FileResponse:
    return FileResponse(STATIC_DIR / "admin.html")


@app.get("/api/health")
async def health() -> JSONResponse:
    return JSONResponse({"status": "ok"})


@app.get("/api/rewards")
async def list_rewards() -> JSONResponse:
    with get_connection(settings.database_path) as conn:
        rows = conn.execute(
            "SELECT id, title, description, points_cost FROM rewards WHERE is_active = 1 ORDER BY points_cost ASC"
        ).fetchall()
    return JSONResponse({"rewards": [dict(r) for r in rows]})


@app.post("/api/claim")
async def claim_box_code(request: Request, payload: ClaimRequest) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    ip_digest = hash_ip(client_ip, settings.code_hmac_pepper)
    if not claim_limiter.allow(client_ip):
        raise HTTPException(status_code=429, detail="Too many claim attempts. Please wait a minute.")

    try:
        display_name = sanitize_name(payload.name)
        contact_key = normalize_contact(payload.contact)
        canonical_code, _ = normalize_claim_code(payload.code)
    except ValidationError as exc:
        _record_fraud_if_needed(ip_digest, None, f"Malformed claim input: {exc}")
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    code_digest = hash_code(canonical_code, settings.code_hmac_pepper)
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    fraud_reason: Optional[str] = None
    error_status: Optional[int] = None
    error_detail: Optional[str] = None

    with get_connection(settings.database_path, immediate=True) as conn:
        code_row = conn.execute(
            """
            SELECT c.id, c.batch_id, c.status, b.product_name, b.points_value, b.expires_at
            FROM claim_codes c
            JOIN code_batches b ON b.id = c.batch_id
            WHERE c.code_hash = ?
            """,
            (code_digest,),
        ).fetchone()

        if not code_row:
            fraud_reason = "Unknown box code attempt"
            error_status = 404
            error_detail = "Invalid box claim code."
        elif code_row["status"] == "revoked":
            fraud_reason = "Revoked box code attempt"
            error_status = 409
            error_detail = "This box code has been revoked by the factory."
        elif code_row["status"] != "unused":
            fraud_reason = "Duplicate box code reuse attempt"
            error_status = 409
            error_detail = "This box code has already been redeemed."
        elif code_row["expires_at"]:
            exp_dt = datetime.fromisoformat(code_row["expires_at"].replace("Z", "+00:00"))
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if now > exp_dt:
                error_status = 410
                error_detail = "This box code batch has expired."

        if error_status is None:
            customer = conn.execute(
                "SELECT id, points_balance, lifetime_points FROM customers WHERE contact_key = ?",
                (contact_key,),
            ).fetchone()
            if customer:
                customer_id = customer["id"]
            else:
                customer_id = str(uuid.uuid4())
                conn.execute(
                    """
                    INSERT INTO customers (id, contact_key, display_name, points_balance, lifetime_points, created_at, last_seen_at)
                    VALUES (?, ?, ?, 0, 0, ?, ?)
                    """,
                    (customer_id, contact_key, display_name, now_iso, now_iso),
                )

            # Atomic conditional update guarantees single-use even under concurrent requests
            cur = conn.execute(
                """
                UPDATE claim_codes
                SET status = 'redeemed', redeemed_by = ?, redeemed_at = ?
                WHERE id = ? AND status = 'unused'
                """,
                (customer_id, now_iso, code_row["id"]),
            )
            if cur.rowcount != 1:
                fraud_reason = "Duplicate box code reuse attempt"
                error_status = 409
                error_detail = "This box code has already been redeemed."
            else:
                pts = int(code_row["points_value"])
                conn.execute(
                    """
                    UPDATE customers
                    SET display_name = ?,
                        points_balance = points_balance + ?,
                        lifetime_points = lifetime_points + ?,
                        last_seen_at = ?
                    WHERE id = ?
                    """,
                    (display_name, pts, pts, now_iso, customer_id),
                )
                conn.execute(
                    """
                    INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at)
                    VALUES (?, ?, ?, 'claim', ?, ?, ?)
                    """,
                    (str(uuid.uuid4()), customer_id, pts, code_row["id"], f"Box claim: {code_row['product_name']}", now_iso),
                )

                updated = conn.execute(
                    "SELECT points_balance, lifetime_points FROM customers WHERE id = ?", (customer_id,)
                ).fetchone()

    if error_status is not None:
        if fraud_reason:
            _record_fraud_if_needed(ip_digest, contact_key, fraud_reason)
        raise HTTPException(status_code=error_status, detail=error_detail)

    return JSONResponse(
        {
            "status": "claimed",
            "product_name": code_row["product_name"],
            "points_earned": pts,
            "points_balance": updated["points_balance"],
            "lifetime_points": updated["lifetime_points"],
            "tier": compute_tier(updated["lifetime_points"]),
        }
    )


@app.get("/api/customer/summary")
async def customer_summary(contact: str = Query(...)) -> JSONResponse:
    try:
        contact_key = normalize_contact(contact)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    with get_connection(settings.database_path) as conn:
        cust = conn.execute(
            "SELECT id, display_name, points_balance, lifetime_points, last_seen_at FROM customers WHERE contact_key = ?",
            (contact_key,),
        ).fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="No loyalty account found for that contact.")

        ledger = conn.execute(
            "SELECT delta, reason, note, created_at FROM point_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20",
            (cust["id"],),
        ).fetchall()
        redemptions = conn.execute(
            """
            SELECT r.id, rw.title, r.points_spent, r.status, r.created_at
            FROM redemptions r
            JOIN rewards rw ON rw.id = r.reward_id
            WHERE r.customer_id = ?
            ORDER BY r.created_at DESC
            LIMIT 20
            """,
            (cust["id"],),
        ).fetchall()

    return JSONResponse(
        {
            "display_name": cust["display_name"],
            "points_balance": cust["points_balance"],
            "lifetime_points": cust["lifetime_points"],
            "tier": compute_tier(cust["lifetime_points"]),
            "ledger": [dict(r) for r in ledger],
            "redemptions": [dict(r) for r in redemptions],
        }
    )


@app.post("/api/redeem")
async def redeem_reward(request: Request, payload: RedeemRequest) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not claim_limiter.allow(f"redeem:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")

    try:
        contact_key = normalize_contact(payload.contact)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection(settings.database_path, immediate=True) as conn:
        cust = conn.execute("SELECT id, points_balance FROM customers WHERE contact_key = ?", (contact_key,)).fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer account not found. Claim a box code first.")

        reward = conn.execute(
            "SELECT id, title, points_cost, is_active FROM rewards WHERE id = ?", (payload.reward_id,)
        ).fetchone()
        if not reward or not reward["is_active"]:
            raise HTTPException(status_code=404, detail="Reward is not available.")

        cost = int(reward["points_cost"])
        # Atomic balance check & deduction prevents negative balance under concurrency
        cur = conn.execute(
            """
            UPDATE customers
            SET points_balance = points_balance - ?, last_seen_at = ?
            WHERE id = ? AND points_balance >= ?
            """,
            (cost, now_iso, cust["id"], cost),
        )
        if cur.rowcount != 1:
            raise HTTPException(status_code=409, detail="Insufficient points balance for this reward.")

        redemption_id = str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO redemptions (id, customer_id, reward_id, points_spent, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'pending', ?, ?)
            """,
            (redemption_id, cust["id"], reward["id"], cost, now_iso, now_iso),
        )
        conn.execute(
            """
            INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at)
            VALUES (?, ?, ?, 'redeem', ?, ?, ?)
            """,
            (str(uuid.uuid4()), cust["id"], -cost, redemption_id, f"Redeemed: {reward['title']}", now_iso),
        )
        new_bal = conn.execute("SELECT points_balance FROM customers WHERE id = ?", (cust["id"],)).fetchone()[0]

    return JSONResponse(
        {
            "status": "pending",
            "redemption_id": redemption_id,
            "reward_title": reward["title"],
            "points_spent": cost,
            "points_balance": new_bal,
        },
        status_code=201,
    )


@app.get("/api/admin/overview", dependencies=[Depends(require_admin)])
async def admin_overview() -> JSONResponse:
    with get_connection(settings.database_path) as conn:
        stats = conn.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM code_batches) AS total_batches,
                (SELECT COUNT(*) FROM claim_codes) AS total_codes,
                (SELECT COUNT(*) FROM claim_codes WHERE status = 'redeemed') AS redeemed_codes,
                (SELECT COUNT(*) FROM customers) AS total_customers,
                (SELECT COALESCE(SUM(points_balance), 0) FROM customers) AS active_points,
                (SELECT COUNT(*) FROM redemptions WHERE status = 'pending') AS pending_redemptions,
                (SELECT COUNT(*) FROM fraud_alerts) AS fraud_alert_count
            """
        ).fetchone()
        batches = conn.execute(
            """
            SELECT b.id, b.product_sku, b.product_name, b.points_value, b.quantity, b.expires_at, b.created_at,
                   SUM(CASE WHEN c.status = 'redeemed' THEN 1 ELSE 0 END) AS redeemed_count,
                   SUM(CASE WHEN c.status = 'revoked' THEN 1 ELSE 0 END) AS revoked_count
            FROM code_batches b
            LEFT JOIN claim_codes c ON c.batch_id = b.id
            GROUP BY b.id
            ORDER BY b.created_at DESC
            LIMIT 25
            """
        ).fetchall()
        rewards = conn.execute("SELECT id, title, description, points_cost, is_active FROM rewards ORDER BY points_cost ASC").fetchall()
        redemptions = conn.execute(
            """
            SELECT r.id, c.display_name, c.contact_key, rw.title AS reward_title, r.points_spent, r.status, r.created_at
            FROM redemptions r
            JOIN customers c ON c.id = r.customer_id
            JOIN rewards rw ON rw.id = r.reward_id
            ORDER BY r.created_at DESC
            LIMIT 30
            """
        ).fetchall()
        alerts = conn.execute(
            "SELECT id, ip_hash, contact_key, reason, attempt_count, created_at FROM fraud_alerts ORDER BY created_at DESC LIMIT 25"
        ).fetchall()

    total_codes = stats["total_codes"] or 0
    redeemed_codes = stats["redeemed_codes"] or 0
    rate = round((redeemed_codes / total_codes) * 100, 1) if total_codes > 0 else 0.0

    return JSONResponse(
        {
            "metrics": {**dict(stats), "redemption_rate_pct": rate},
            "batches": [dict(b) for b in batches],
            "rewards": [dict(r) for r in rewards],
            "redemptions": [dict(r) for r in redemptions],
            "fraud_alerts": [dict(a) for a in alerts],
        }
    )


@app.post("/api/admin/batches", dependencies=[Depends(require_admin)])
async def create_batch(payload: CreateBatchRequest) -> JSONResponse:
    batch_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    plaintext_codes = []

    with get_connection(settings.database_path, immediate=True) as conn:
        conn.execute(
            """
            INSERT INTO code_batches (id, product_sku, product_name, points_value, quantity, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (batch_id, payload.product_sku.strip(), payload.product_name.strip(), payload.points_value, payload.quantity, payload.expires_at, now_iso),
        )
        seen_hashes = set()
        while len(plaintext_codes) < payload.quantity:
            code = generate_box_code()
            digest = hash_code(code, settings.code_hmac_pepper)
            if digest in seen_hashes:
                continue
            seen_hashes.add(digest)
            plaintext_codes.append(code)
            conn.execute(
                """
                INSERT INTO claim_codes (id, batch_id, code_hash, code_hint, status)
                VALUES (?, ?, ?, ?, 'unused')
                """,
                (str(uuid.uuid4()), batch_id, digest, code[-4:]),
            )

    return JSONResponse(
        {
            "batch_id": batch_id,
            "product_sku": payload.product_sku.strip(),
            "product_name": payload.product_name.strip(),
            "points_value": payload.points_value,
            "quantity": payload.quantity,
            "codes": plaintext_codes,
        },
        status_code=201,
    )


@app.post("/api/admin/batches/{batch_id}/revoke", dependencies=[Depends(require_admin)])
async def revoke_batch(batch_id: str) -> JSONResponse:
    with get_connection(settings.database_path, immediate=True) as conn:
        cur = conn.execute(
            "UPDATE claim_codes SET status = 'revoked' WHERE batch_id = ? AND status = 'unused'",
            (batch_id,),
        )
    return JSONResponse({"status": "revoked", "batch_id": batch_id, "revoked_count": cur.rowcount})


@app.post("/api/admin/rewards", dependencies=[Depends(require_admin)])
async def create_reward(payload: CreateRewardRequest) -> JSONResponse:
    reward_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection(settings.database_path, immediate=True) as conn:
        conn.execute(
            "INSERT INTO rewards (id, title, description, points_cost, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
            (reward_id, payload.title.strip(), payload.description.strip(), payload.points_cost, now_iso),
        )
    return JSONResponse({"id": reward_id, "title": payload.title.strip(), "points_cost": payload.points_cost}, status_code=201)


@app.patch("/api/admin/rewards/{reward_id}", dependencies=[Depends(require_admin)])
async def update_reward(reward_id: str, payload: UpdateRewardRequest) -> JSONResponse:
    with get_connection(settings.database_path, immediate=True) as conn:
        row = conn.execute("SELECT id, is_active, points_cost FROM rewards WHERE id = ?", (reward_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Reward not found.")
        new_active = int(payload.is_active) if payload.is_active is not None else row["is_active"]
        new_cost = payload.points_cost if payload.points_cost is not None else row["points_cost"]
        conn.execute("UPDATE rewards SET is_active = ?, points_cost = ? WHERE id = ?", (new_active, new_cost, reward_id))
    return JSONResponse({"id": reward_id, "is_active": bool(new_active), "points_cost": new_cost})


@app.patch("/api/admin/redemptions/{redemption_id}", dependencies=[Depends(require_admin)])
async def update_redemption(redemption_id: str, payload: UpdateRedemptionRequest) -> JSONResponse:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection(settings.database_path, immediate=True) as conn:
        row = conn.execute(
            "SELECT id, customer_id, points_spent, status FROM redemptions WHERE id = ?", (redemption_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Redemption not found.")
        if row["status"] != "pending":
            raise HTTPException(status_code=409, detail="Redemption has already been processed.")

        conn.execute(
            "UPDATE redemptions SET status = ?, updated_at = ? WHERE id = ?",
            (payload.status, now_iso, redemption_id),
        )
        if payload.status == "rejected":
            pts = int(row["points_spent"])
            conn.execute("UPDATE customers SET points_balance = points_balance + ? WHERE id = ?", (pts, row["customer_id"]))
            conn.execute(
                """
                INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at)
                VALUES (?, ?, ?, 'admin_adjust', ?, 'Refunded rejected redemption', ?)
                """,
                (str(uuid.uuid4()), row["customer_id"], pts, redemption_id, now_iso),
            )
    return JSONResponse({"id": redemption_id, "status": payload.status})
