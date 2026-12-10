import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid


def hash_password(password: str) -> str:
    """Hash a staff password with a unique salt using scrypt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return "$".join(("scrypt", "16384", "8", "1", _b64(salt), _b64(digest)))


def verify_password(password: str, encoded_hash: str) -> bool:
    try:
        algorithm, n, r, p, salt, expected = encoded_hash.split("$", 5)
        if algorithm != "scrypt":
            return False
        actual = hashlib.scrypt(
            password.encode("utf-8"), salt=_unb64(salt),
            n=int(n), r=int(r), p=int(p), dklen=32,
        )
        return hmac.compare_digest(actual, _unb64(expected))
    except (ValueError, TypeError):
        return False


def make_session_token(user_id: uuid.UUID, secret: str, ttl_seconds: int) -> str:
    payload = _b64(json.dumps({"sub": str(user_id), "exp": int(time.time()) + ttl_seconds}, separators=(",", ":")).encode())
    signature = hmac.new(secret.encode(), payload.encode("ascii"), hashlib.sha256).digest()
    return f"{payload}.{_b64(signature)}"


def read_session_token(token: str, secret: str | None) -> uuid.UUID | None:
    if not secret:
        return None
    try:
        payload, supplied_signature = token.split(".", 1)
        expected_signature = hmac.new(secret.encode(), payload.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(expected_signature, _unb64(supplied_signature)):
            return None
        data = json.loads(_unb64(payload))
        if int(data["exp"]) <= int(time.time()):
            return None
        return uuid.UUID(data["sub"])
    except (ValueError, TypeError, KeyError, json.JSONDecodeError):
        return None


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
