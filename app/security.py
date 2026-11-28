import hashlib
import hmac
import re
import secrets
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Tuple

# Unambiguous Base32 alphabet (excludes 0, O, 1, I, L)
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_NORMALIZE_RE = re.compile(r"[^A-Z0-9]+")
CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]+")
WHITESPACE_RE = re.compile(r"\s+")


class ValidationError(ValueError):
    """Raised when customer or code input fails validation."""


def sanitize_name(raw: str) -> str:
    cleaned = WHITESPACE_RE.sub(" ", CONTROL_CHARS_RE.sub("", raw or "")).strip()
    if len(cleaned) < 1 or len(cleaned) > 60:
        raise ValidationError("Name must be between 1 and 60 characters.")
    return cleaned


def normalize_contact(raw: str) -> str:
    cleaned = WHITESPACE_RE.sub("", CONTROL_CHARS_RE.sub("", raw or "")).strip().lower()
    if len(cleaned) < 4 or len(cleaned) > 120:
        raise ValidationError("Please enter a valid email or phone number.")
    return cleaned


def generate_box_code() -> str:
    """Generate a high-entropy single-use code in BOX-XXXX-XXXX format (40-bit random)."""
    part1 = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
    part2 = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
    return f"BOX-{part1}-{part2}"


def normalize_claim_code(raw: str) -> Tuple[str, str]:
    """Normalize user-entered code and return (canonical_code, last_4_hint)."""
    compact = CODE_NORMALIZE_RE.sub("", (raw or "").upper())
    if compact.startswith("BOX") and len(compact) == 11:
        body = compact[3:]
    elif len(compact) == 8:
        body = compact
    else:
        raise ValidationError("Claim code must be in BOX-XXXX-XXXX format.")
    canonical = f"BOX-{body[:4]}-{body[4:]}"
    return canonical, body[4:]


def hash_code(canonical_code: str, pepper: str) -> str:
    return hmac.new(pepper.encode("utf-8"), canonical_code.encode("utf-8"), hashlib.sha256).hexdigest()


def hash_ip(ip_address: str, pepper: str) -> str:
    return hmac.new(pepper.encode("utf-8"), (ip_address or "unknown").encode("utf-8"), hashlib.sha256).hexdigest()[:16]


def verify_admin_token(provided: str | None, expected: str) -> bool:
    if not provided or not expected:
        return False
    return hmac.compare_digest(provided.strip().encode("utf-8"), expected.encode("utf-8"))


def compute_tier(lifetime_points: int) -> str:
    if lifetime_points >= 1500:
        return "Gold"
    if lifetime_points >= 500:
        return "Silver"
    return "Bronze"


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                return False
            q.append(now)
            return True


class FailedAttemptTracker:
    """Tracks repeated invalid/duplicate claim attempts per IP to trigger fraud alerts."""

    def __init__(self, threshold: int = 5, window_seconds: int = 300) -> None:
        self.threshold = threshold
        self.window_seconds = window_seconds
        self._failures: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def record_failure(self, ip_hash: str) -> int:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._failures[ip_hash]
            while q and q[0] < cutoff:
                q.popleft()
            q.append(now)
            return len(q)
