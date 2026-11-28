import os
from dataclasses import dataclass
from pathlib import Path


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


BASE_DIR = Path(__file__).resolve().parent.parent
_load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_host: str = os.getenv("APP_HOST", "0.0.0.0")
    app_port: int = int(os.getenv("APP_PORT", "8001"))
    base_url: str = os.getenv("BASE_URL", "http://localhost:8001").rstrip("/")
    database_path: Path = Path(os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "loyalty.db")))
    code_hmac_pepper: str = os.getenv("CODE_HMAC_PEPPER", "dev-local-loyalty-pepper-change-in-prod")
    admin_access_token: str = os.getenv("ADMIN_ACCESS_TOKEN", "factory-owner-dev-token")
    claim_rate_limit_per_minute: int = int(os.getenv("CLAIM_RATE_LIMIT_PER_MINUTE", "10"))
    admin_rate_limit_per_minute: int = int(os.getenv("ADMIN_RATE_LIMIT_PER_MINUTE", "30"))
    fraud_alert_threshold: int = int(os.getenv("FRAUD_ALERT_THRESHOLD", "5"))


settings = Settings()
