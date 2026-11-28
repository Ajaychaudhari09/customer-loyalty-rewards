import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

_IMMEDIATE_WRITE_LOCK = threading.Lock()

SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS code_batches (
    id TEXT PRIMARY KEY,
    product_sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    points_value INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    expires_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    contact_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
    lifetime_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claim_codes (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    code_hash TEXT NOT NULL UNIQUE,
    code_hint TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'redeemed', 'revoked')),
    redeemed_by TEXT,
    redeemed_at TEXT,
    FOREIGN KEY (batch_id) REFERENCES code_batches(id) ON DELETE CASCADE,
    FOREIGN KEY (redeemed_by) REFERENCES customers(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_claim_codes_batch ON claim_codes(batch_id, status);

CREATE TABLE IF NOT EXISTS point_ledger (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    delta INTEGER NOT NULL,
    reason TEXT NOT NULL,
    reference_id TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ledger_customer ON point_ledger(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    points_cost INTEGER NOT NULL CHECK (points_cost > 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS redemptions (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    reward_id TEXT NOT NULL,
    points_spent INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'rejected')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    FOREIGN KEY (reward_id) REFERENCES rewards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fraud_alerts (
    id TEXT PRIMARY KEY,
    ip_hash TEXT NOT NULL,
    contact_key TEXT,
    reason TEXT NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);
"""

DEFAULT_REWARDS = [
    ("Free Bonus Product Box", "Redeem for any standard factory product box shipped free.", 300),
    ("$10 Factory Store Voucher", "Digital discount code valid on direct factory orders.", 500),
    ("Limited Edition Merch Kit", "Factory-branded insulated bottle and tote bag.", 1000),
]


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path, timeout=15.0) as conn:
        conn.executescript(SCHEMA_SQL)
        count = conn.execute("SELECT COUNT(*) FROM rewards").fetchone()[0]
        if count == 0:
            now = datetime.now(timezone.utc).isoformat()
            for title, desc, cost in DEFAULT_REWARDS:
                conn.execute(
                    "INSERT INTO rewards (id, title, description, points_cost, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
                    (str(uuid.uuid4()), title, desc, cost, now),
                )
        conn.commit()


@contextmanager
def get_connection(db_path: Path, immediate: bool = False) -> Iterator[sqlite3.Connection]:
    if immediate:
        _IMMEDIATE_WRITE_LOCK.acquire()
    conn = None
    try:
        conn = sqlite3.connect(db_path, timeout=15.0, check_same_thread=False, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("BEGIN IMMEDIATE;" if immediate else "BEGIN;")
        yield conn
        conn.execute("COMMIT;")
    except Exception:
        if conn is not None:
            try:
                conn.execute("ROLLBACK;")
            except sqlite3.Error:
                pass
        raise
    finally:
        if conn is not None:
            conn.close()
        if immediate:
            _IMMEDIATE_WRITE_LOCK.release()
