import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app, claim_limiter, fraud_tracker


class LoyaltySystemTests(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_loyalty.db"
        object.__setattr__(settings, "database_path", self.db_path)
        claim_limiter._hits.clear()
        fraud_tracker._failures.clear()
        self.admin_headers = {"X-Admin-Token": settings.admin_access_token}
        self._ctx = TestClient(app)
        self.client = self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)
        self.tmp_dir.cleanup()

    def _create_batch(self, qty: int = 3, points: int = 100):
        res = self.client.post(
            "/api/admin/batches",
            headers=self.admin_headers,
            json={
                "product_sku": "BOX-SKU-1",
                "product_name": "Factory Widget Box",
                "points_value": points,
                "quantity": qty,
            },
        )
        self.assertEqual(res.status_code, 201)
        return res.json()

    def test_01_admin_auth_required(self):
        no_auth = self.client.get("/api/admin/overview")
        self.assertEqual(no_auth.status_code, 401)
        bad_auth = self.client.get("/api/admin/overview", headers={"X-Admin-Token": "wrong"})
        self.assertEqual(bad_auth.status_code, 401)
        ok = self.client.get("/api/admin/overview", headers=self.admin_headers)
        self.assertEqual(ok.status_code, 200)

    def test_02_batch_codes_stored_as_hmac_not_plaintext(self):
        batch = self._create_batch(qty=2, points=150)
        code = batch["codes"][0]
        with sqlite3.connect(self.db_path) as conn:
            rows = conn.execute("SELECT code_hash, code_hint FROM claim_codes").fetchall()
        self.assertEqual(len(rows), 2)
        for code_hash, _ in rows:
            self.assertNotEqual(code_hash, code)
            self.assertEqual(len(code_hash), 64)

    def test_03_single_use_claim_and_duplicate_rejected(self):
        batch = self._create_batch(qty=1, points=200)
        code = batch["codes"][0]
        r1 = self.client.post("/api/claim", json={"name": "Asha", "contact": "asha@example.com", "code": code})
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["points_balance"], 200)

        r2 = self.client.post("/api/claim", json={"name": "Asha", "contact": "asha@example.com", "code": code})
        self.assertEqual(r2.status_code, 409)

    def test_04_concurrent_double_claim_race_prevented(self):
        batch = self._create_batch(qty=1, points=100)
        code = batch["codes"][0]

        def attempt(idx: int):
            return self.client.post(
                "/api/claim",
                json={"name": f"User{idx}", "contact": f"u{idx}@example.com", "code": code},
            ).status_code

        with ThreadPoolExecutor(max_workers=8) as pool:
            statuses = list(pool.map(attempt, range(8)))

        self.assertEqual(statuses.count(200), 1)
        self.assertEqual(statuses.count(409), 7)

    def test_05_concurrent_double_redeem_never_negative(self):
        batch = self._create_batch(qty=1, points=300)
        self.client.post("/api/claim", json={"name": "Buyer", "contact": "buyer@example.com", "code": batch["codes"][0]})
        rewards = self.client.get("/api/rewards").json()["rewards"]
        reward_300 = next(r for r in rewards if r["points_cost"] == 300)

        def redeem_once(_):
            return self.client.post(
                "/api/redeem",
                json={"contact": "buyer@example.com", "reward_id": reward_300["id"]},
            ).status_code

        with ThreadPoolExecutor(max_workers=4) as pool:
            statuses = list(pool.map(redeem_once, range(4)))

        self.assertEqual(statuses.count(201), 1)
        self.assertEqual(statuses.count(409), 3)
        summary = self.client.get("/api/customer/summary?contact=buyer@example.com").json()
        self.assertEqual(summary["points_balance"], 0)

    def test_06_rate_limit_and_fraud_alerts(self):
        for _ in range(5):
            self.client.post("/api/claim", json={"name": "Bot", "contact": "bot@example.com", "code": "BOX-ZZZZ-ZZZZ"})
        overview = self.client.get("/api/admin/overview", headers=self.admin_headers).json()
        self.assertGreaterEqual(overview["metrics"]["fraud_alert_count"], 1)

        statuses = [
            self.client.post("/api/claim", json={"name": "Bot", "contact": "bot@example.com", "code": "BOX-ZZZZ-ZZZZ"}).status_code
            for _ in range(7)
        ]
        self.assertIn(429, statuses)

    def test_07_batch_revoke_and_redemption_refund(self):
        batch = self._create_batch(qty=2, points=300)
        c1, c2 = batch["codes"]
        self.client.post("/api/claim", json={"name": "Maya", "contact": "maya@example.com", "code": c1})

        # Revoke remaining unused code
        rev = self.client.post(f"/api/admin/batches/{batch['batch_id']}/revoke", headers=self.admin_headers)
        self.assertEqual(rev.json()["revoked_count"], 1)
        blocked = self.client.post("/api/claim", json={"name": "Maya", "contact": "maya@example.com", "code": c2})
        self.assertEqual(blocked.status_code, 409)

        # Redeem & reject -> points refunded
        reward_300 = next(r for r in self.client.get("/api/rewards").json()["rewards"] if r["points_cost"] == 300)
        red = self.client.post("/api/redeem", json={"contact": "maya@example.com", "reward_id": reward_300["id"]}).json()
        rej = self.client.patch(
            f"/api/admin/redemptions/{red['redemption_id']}",
            headers=self.admin_headers,
            json={"status": "rejected"},
        )
        self.assertEqual(rej.status_code, 200)
        bal = self.client.get("/api/customer/summary?contact=maya@example.com").json()["points_balance"]
        self.assertEqual(bal, 300)


if __name__ == "__main__":
    unittest.main()
