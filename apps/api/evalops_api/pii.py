import re
from typing import Any, Dict


EMAIL_RE = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")
PHONE_RE = re.compile(r"\+?\d[\d\-\s]{7,}\d")

SENSITIVE_KEYS = {"email", "phone", "ssn", "credit_card", "card_number"}


def _redact_string(value: str) -> str:
    value = EMAIL_RE.sub("[redacted-email]", value)
    value = PHONE_RE.sub("[redacted-phone]", value)
    return value


def _redact_any(value: Any) -> Any:
    if isinstance(value, str):
        return _redact_string(value)
    if isinstance(value, list):
        return [_redact_any(v) for v in value]
    if isinstance(value, dict):
        return {k: _redact_any(v) for k, v in value.items()}
    return value


def redact_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Apply simple regex and key-based PII redaction to an arbitrary JSON-like payload."""
    redacted: Dict[str, Any] = {}
    for key, value in payload.items():
        if key in SENSITIVE_KEYS:
            redacted[key] = "[redacted]"
        else:
            redacted[key] = _redact_any(value)
    return redacted

