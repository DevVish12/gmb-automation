"""Google OAuth for the GBP API.

Per-client flow: har client ek baar browser me authorize karega,
refresh token tokens/<slug>.json me save hoga (gitignored).
Secrets kabhi code/config/chat me nahi aane chahiye.
"""
import json
import os
import threading
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

SCOPES = ["https://www.googleapis.com/auth/business.manage"]

BASE_DIR = Path(__file__).resolve().parent.parent
TOKENS_DIR = BASE_DIR / "tokens"
TOKENS_DIR.mkdir(exist_ok=True)


def token_path(slug: str) -> Path:
    return TOKENS_DIR / f"{slug}.json"


def build_flow(client_secrets_path: str, redirect_uri: str) -> Flow:
    """OAuth Flow banao — client_secrets_path Google Cloud se download ki hui JSON hai."""
    return Flow.from_client_secrets_file(
        client_secrets_path, scopes=SCOPES, redirect_uri=redirect_uri
    )


def authorization_url(flow: Flow, state: str) -> str:
    url, _ = flow.authorization_url(
        access_type="offline", include_granted_scopes="true", state=state,
        prompt="consent",  # refresh_token pakka mile
    )
    return url


def save_credentials(slug: str, creds: Credentials) -> None:
    data = {
        "token": creds.token,
        "refresh_token": creds.refresh_token,
        "token_uri": creds.token_uri,
        "client_id": creds.client_id,
        "client_secret": creds.client_secret,
        "scopes": list(creds.scopes or SCOPES),
    }
    # Atomic write: temp file + replace, taaki concurrent reader ko
    # kabhi aadhi likhi file na mile (aadha JSON parse fail hota tha
    # aur us ek request ke liye client "Not connected" dikhta tha,
    # jabki Dashboard use connected dikhata tha).
    tmp = token_path(slug).with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data), encoding="utf-8")
    os.replace(tmp, token_path(slug))


# Refresh + save ek hi waqt par ek hi thread kare — scheduler ke
# background threads aur web requests ek saath token refresh karte
# the, jisse torn write / interleaved save hota tha.
_refresh_lock = threading.Lock()


def has_token(slug: str) -> bool:
    """Token file maujood + parse ho rahi hai ya nahi — bina network
    refresh ke. Yehi 'connected' badge ka single source of truth hai:
    Dashboard, Audit, Tracker, Go Live, status — sab isi se decide
    karte hain, isliye state kabhi flicker nahi karti. Token ki
    validity API call ke waqt load_credentials() check karta hai
    (wahan fail ho to route apna 'reconnect karo' error deta hai)."""
    p = token_path(slug)
    if not p.exists():
        return False
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return False
    return isinstance(data, dict) and bool(data.get("token") or data.get("refresh_token"))


def load_credentials(slug: str) -> Credentials | None:
    """Saved credentials lao; expired ho to refresh karo. None = connect nahi hua."""
    p = token_path(slug)
    if not p.exists():
        return None
    with _refresh_lock:
        try:
            creds = Credentials.from_authorized_user_file(str(p), SCOPES)
        except Exception:
            return None
        if creds and creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
                save_credentials(slug, creds)
            except Exception:
                return None
        return creds if (creds and creds.valid) else None


def is_connected(slug: str) -> bool:
    # Deterministic: token file hai = connected. Pehle ye har call par
    # network refresh karta tha — refresh fail hote hi ek page
    # "connected" aur dusra "Not connected" dikhata tha.
    return has_token(slug)


def disconnect(slug: str) -> None:
    p = token_path(slug)
    if p.exists():
        p.unlink()
