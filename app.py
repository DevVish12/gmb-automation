#!/usr/bin/env python3
"""GMB Automation Platform — JSON API backend (port 5003).

React SPA (frontend/dist) is served at / and talks to this backend via fetch('/api/...').
Chalao:  python app.py   ->   http://127.0.0.1:5003
Pehle README.md padho — Google API approval ke bina writes nahi honge (dry-run mode).
"""
import copy
import json
import logging
import os
import threading
from datetime import date
from pathlib import Path

import yaml
from flask import (Flask, Response, jsonify, redirect, request,
                   send_from_directory, session, url_for)
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token as google_id_token
from google_auth_oauthlib.flow import Flow
from werkzeug.security import check_password_hash, generate_password_hash

from gmb import auth, audit as audit_mod, content as content_mod
from gmb import reviews as reviews_mod, reports as reports_mod
from gmb import scheduler as sched_mod, dataforseo as dfs_mod
from gmb import workflow as workflow_mod
from gmb.tracker import Tracker, STATUS_FLOW

BASE_DIR = Path(__file__).resolve().parent
LOG_FILE = BASE_DIR / "run.log"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s: %(message)s",
    handlers=[logging.FileHandler(LOG_FILE, encoding="utf-8"),
              logging.StreamHandler()],
)
log = logging.getLogger("gmb.app")

# ---------- config ----------
with open(BASE_DIR / "config.yaml", encoding="utf-8") as f:
    CFG = yaml.safe_load(f)
runtime_cfg = copy.deepcopy(CFG)  # settings page se badal sakta hai


def eff_dry_run() -> bool:
    return tracker.kv_get("dry_run", str(bool((CFG["safety"]).get("dry_run", True)))) == "True"


def registration_open() -> bool:
    """Is self-registration open? The FIRST account on a fresh server is
    always allowed (bootstrap — it becomes super admin). After that, only
    a super admin can open/close registration via
    POST /api/settings/registration; the flag lives in the kv store
    (default open, so existing installs keep working until an admin
    closes it). The register endpoint enforces this server-side — the
    Login page only reads it to hide the form."""
    if len(tracker.list_operators()) == 0:
        return True
    return tracker.kv_get("allow_registration", "True") == "True"


tracker = Tracker(str(BASE_DIR / CFG["app"].get("db_path", "gmb_automation.db")))

# pehli boot: config se seed clients
if not tracker.get_clients(active_only=False) and CFG.get("clients"):
    for c in CFG["clients"]:
        tracker.add_client(c)
    log.info("seeded %d clients from config", len(CFG["clients"]))

# Workflow tables/columns (PDF Sections 2/5/10/12) — purani DBs par bhi safe.
workflow_mod.ensure_schema(str(BASE_DIR / CFG["app"].get("db_path", "gmb_automation.db")))

app = Flask(__name__)
app.secret_key = os.environ.get("GMB_SECRET_KEY") or os.urandom(24).hex()

state = {"task": None, "error": ""}


def run_bg(fn, *args, **kwargs):
    def w():
        state["task"] = fn.__name__
        state["error"] = ""
        try:
            fn(*args, **kwargs)
        except Exception as e:
            state["error"] = _google_err(e)
            log.error("bg task fail: %s", e)
        finally:
            state["task"] = None
    threading.Thread(target=w, daemon=True).start()


def jdata():
    return request.get_json(force=True, silent=True) or {}


def err(msg, code=400):
    return jsonify({"ok": False, "error": msg}), code


def _google_err(e: Exception) -> str:
    """Google API fail hone par UI/status ko dikhane layak chhota saaf
    message do — raw HttpError repr / JSON blob kabhi bahar nahi jata
    (woh sirf server logs me rehta hai, gmb/api.py dekho)."""
    from gmb.api import google_error_message
    return google_error_message(e)


# ================= OPERATOR AUTH (SaaS) =================
def public_op(op):
    if not op:
        return None
    return {"id": op["id"], "email": op["email"], "name": op.get("name", ""),
            "role": op.get("role", "operator"), "is_active": op.get("is_active", 1),
            "created_at": op.get("created_at", "")}


def current_operator():
    oid = session.get("operator_id")
    if not oid:
        return None
    op = tracker.get_operator(oid)
    if not op or not op.get("is_active"):
        session.clear()
        return None
    return op


def req_mode():
    """UI mode: 'live' (default, sirf real clients) ya 'demo' (demo client bhi dikhe)."""
    try:
        m = request.args.get("mode")
        if m in ("live", "demo"):
            return m
        d = request.get_json(force=True, silent=True) or {}
        if isinstance(d, dict) and d.get("mode") in ("live", "demo"):
            return d["mode"]
    except Exception:
        pass
    return "live"


def can_access_client(c, op):
    """Operator ko ye client dikhe / use kar sake ya nahi."""
    if not c:
        return False
    if c.get("is_demo"):
        # Demo client shared playground hai — sirf demo mode me dikhta hai.
        return req_mode() == "demo"
    if op and op.get("role") == "super_admin":
        return True
    if op and c.get("owner_id") == op["id"]:
        return True
    return False


def visible_clients(op, mode=None):
    """Operator ko dikhne wale clients (list endpoints ke liye)."""
    mode = mode or req_mode()
    out = []
    for c in tracker.get_clients():
        if c.get("is_demo"):
            if mode == "demo":
                out.append(c)
        elif op and op.get("role") == "super_admin":
            out.append(c)
        elif op and c.get("owner_id") == op["id"]:
            out.append(c)
    return out


def get_client_or_404(slug):
    c = tracker.get_client(slug)
    if not c:
        return None
    if not can_access_client(c, current_operator()):
        return None
    c["connected"] = auth.is_connected(slug)
    return c


def _check_slug_access(slug):
    """Id-only routes (post/keyword/competitor/activity) ke liye: slug ka client
    accessible hai to client dict, warna None."""
    c = tracker.get_client(slug)
    if not c or not can_access_client(c, current_operator()):
        return None
    return c


# Login gate: /api/* par session operator chahiye, in public paths ke siwa.
# /api/status public hai (deploy health check isko bina login ke curl karta hai),
# lekin guests ko sirf ok+dry_run milta hai, koi client data nahi.
PUBLIC_API_PATHS = {"/api/health", "/api/status", "/api/auth/me", "/api/auth/login",
                    "/api/auth/register", "/api/auth/google", "/api/auth/logout"}


@app.before_request
def _require_login():
    if request.path.startswith("/api/") and request.path not in PUBLIC_API_PATHS:
        if not current_operator():
            return err("Login required", 401)


def enriched_client(c):
    c["connected"] = auth.is_connected(c["slug"])
    c["pending"] = tracker.pending_approvals(c["slug"])
    c["drafts"] = len(tracker.get_posts(c["slug"], status="draft"))
    c["scheduled"] = len(tracker.get_posts(c["slug"], status="scheduled"))
    return c


def integrations_ctx():
    return {
        "dataforseo": dfs_mod.from_config(runtime_cfg) is not None,
        "dataforseo_key": bool(os.environ.get("DATAFORSEO_LOGIN")),
        "openai": bool(os.environ.get("OPENAI_API_KEY")),
    }


# ================= HEALTH / STATUS =================
@app.route("/api/health")
def api_health():
    return jsonify({"ok": True})


@app.route("/api/status")
def api_status():
    op = current_operator()
    if not op:
        # Deploy health check + public liveness: sirf ok+dry_run, koi client data nahi.
        return jsonify({"ok": True, "dry_run": eff_dry_run(),
                        "registration_open": registration_open()})
    slugs = [c["slug"] for c in visible_clients(op)]
    counts = {"posts": 0, "replies": 0, "media": 0, "qa": 0}
    for s in slugs:
        pc = tracker.pending_approvals(s)
        for k in counts:
            counts[k] += pc.get(k, 0)
    return jsonify({
        "ok": True,
        "dry_run": eff_dry_run(),
        "registration_open": registration_open(),
        "pending": counts,
        "pending_total": sum(counts.values()),
        "task": state["task"],
        "error": state["error"],
        "integrations": {
            "dataforseo": dfs_mod.from_config(runtime_cfg) is not None,
            "openai": bool(os.environ.get("OPENAI_API_KEY")),
        },
        "posting": (runtime_cfg.get("posting") or {}),
        "scheduler": (runtime_cfg.get("scheduler") or {}),
    })


# ================= CLIENTS =================
@app.route("/api/clients", methods=["GET"])
def api_clients():
    op = current_operator()
    clients = [enriched_client(c) for c in visible_clients(op)]
    return jsonify({"ok": True, "clients": clients})


@app.route("/api/clients", methods=["POST"])
def api_client_add():
    d = jdata()
    name = (d.get("name") or "").strip()
    if not name:
        return err("name khaali hai", 400)
    services = d.get("services", "")
    if isinstance(services, str):
        services = [s.strip() for s in services.split(",") if s.strip()]
    elif isinstance(services, list):
        services = [str(s).strip() for s in services if str(s).strip()]
    else:
        services = []
    slug = tracker.add_client({
        "name": name,
        "business_name": (d.get("business_name") or "").strip(),
        "city": (d.get("city") or "").strip(),
        "phone": (d.get("phone") or "").strip(),
        "website": (d.get("website") or "").strip(),
        "category": (d.get("category") or "").strip(),
        "services": services,
        "secrets_path": (d.get("secrets_path") or "").strip(),
        "owner_id": (current_operator() or {}).get("id"),
    })
    tracker.log_activity(slug, "Client onboarded", area="Onboarding", status="Pending")
    return jsonify({"ok": True, "slug": slug})


@app.route("/api/clients/<slug>", methods=["GET"])
def api_client_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    return jsonify({"ok": True, "client": c})


@app.route("/api/clients/<slug>", methods=["PATCH"])
def api_client_update(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    fields = {}
    for k in ("business_name", "account_id", "location_id", "category",
              "city", "phone", "website", "secrets_path"):
        if k in d:
            fields[k] = (d.get(k) or "").strip()
    if "services" in d:
        sv = d.get("services")
        if isinstance(sv, str):
            sv = [s.strip() for s in sv.split(",") if s.strip()]
        elif isinstance(sv, list):
            sv = [str(s).strip() for s in sv if str(s).strip()]
        else:
            sv = []
        fields["services"] = sv
    tracker.update_client(slug, **fields)
    return jsonify({"ok": True})


@app.route("/api/clients/<slug>", methods=["DELETE"])
def api_client_delete(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    op = current_operator()
    if c.get("is_demo") and (not op or op.get("role") != "super_admin"):
        return err("Demo client sirf super admin delete kar sakta hai", 403)
    removed = tracker.delete_client(slug)
    # OAuth token bhi hata do taaki dobara connect kiye bina use na ho
    try:
        p = auth.token_path(slug)
        if p.exists():
            p.unlink()
            removed["oauth_token"] = 1
    except Exception:
        pass
    tracker.log_activity("", f"Client '{c.get('name', slug)}' deleted — local data cleared",
                         area="clients", status="Verified")
    return jsonify({"ok": True, "removed": removed})


@app.route("/api/clients/<slug>/autopublish", methods=["POST"])
def api_client_autopublish(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    val = 1 if jdata().get("auto_publish") else 0
    tracker.update_client(slug, auto_publish=val)
    if val:
        log.warning("AUTO-PUBLISH ON for %s — user ne warning samajh ke on kiya", slug)
    return jsonify({"ok": True})


# ================= OPERATOR AUTH ROUTES (SaaS) =================
# Google sign-in ke liye alag scopes — GBP wale business.manage flow se alag.
# NOTE: Cloud Console consent screen par ye 3 scopes add hone chahiye, warna
# Google sign-in consent screen par dikhega hi nahi (user-side pending step).
LOGIN_SCOPES = ["openid", "https://www.googleapis.com/auth/userinfo.email",
                "https://www.googleapis.com/auth/userinfo.profile"]


def _set_login_session(op):
    session["operator_id"] = op["id"]
    session["operator_email"] = op["email"]
    session["operator_role"] = op.get("role", "operator")


def _client_ip():
    fwd = request.headers.get("X-Forwarded-For", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.remote_addr or ""


@app.route("/api/auth/register", methods=["POST"])
def api_auth_register():
    d = jdata()
    email = (d.get("email") or "").strip().lower()
    password = d.get("password") or ""
    name = (d.get("name") or "").strip()
    if not email or "@" not in email:
        return err("Valid email chahiye", 400)
    if len(password) < 6:
        return err("Password kam se kam 6 characters ka ho", 400)
    if tracker.get_operator_by_email(email):
        return err("Ye email pehle se registered hai", 400)
    is_first = len(tracker.list_operators()) == 0
    if not is_first and not registration_open():
        # Server-side gate: invite-only when a super admin closed it.
        return err("Registration is closed — ask a super admin for an invite", 403)
    role = "super_admin" if is_first else "operator"
    oid = tracker.create_operator(email, name or email.split("@")[0],
                                  generate_password_hash(password), role)
    if is_first:
        # Pehle se maujood owner-less real clients pehle operator ke ho gaye.
        tracker.claim_unowned_clients(oid)
    op = tracker.get_operator(oid)
    _set_login_session(op)
    # Register karte hi session banta hai — ye bhi ek login event hai.
    tracker.record_login(op["id"], email, _client_ip(),
                         request.headers.get("User-Agent", ""))
    return jsonify({"ok": True, "operator": public_op(op)})


@app.route("/api/auth/login", methods=["POST"])
def api_auth_login():
    d = jdata()
    email = (d.get("email") or "").strip().lower()
    password = d.get("password") or ""
    op = tracker.get_operator_by_email(email)
    if not op or not op.get("password_hash") or not check_password_hash(op["password_hash"], password):
        return err("Email ya password galat hai", 401)
    if not op.get("is_active"):
        return err("Account disabled hai — super admin se sampark karo", 403)
    _set_login_session(op)
    tracker.record_login(op["id"], email, _client_ip(),
                         request.headers.get("User-Agent", ""))
    return jsonify({"ok": True, "operator": public_op(op)})


@app.route("/api/auth/logout", methods=["POST"])
def api_auth_logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/auth/me")
def api_auth_me():
    op = current_operator()
    if not op:
        return jsonify({"ok": True, "authenticated": False, "operator": None})
    return jsonify({"ok": True, "authenticated": True, "operator": public_op(op)})


@app.route("/api/auth/google")
def api_auth_google():
    secrets = resolve_secrets_path({})
    if not secrets or not Path(secrets).exists():
        return err("OAuth client secrets file nahi mili. Server par client_secrets.json rakho "
                   "(app folder me) ya GMB_OAUTH_SECRETS env var set karo.", 400)
    flow = Flow.from_client_secrets_file(
        secrets, scopes=LOGIN_SCOPES,
        redirect_uri=url_for("auth_google_callback", _external=True))
    url, _ = flow.authorization_url(prompt="select_account")
    # PKCE: authorization_url ne code_verifier banaya hai; callback me dobara
    # banne wala Flow use kho dega, isliye session me save karo.
    session["login_verifier"] = flow.code_verifier
    session["login_flow"] = "1"
    return jsonify({"ok": True, "authorization_url": url})


@app.route("/auth/google/callback")
def auth_google_callback():
    def _fail(msg):
        return (f"<!doctype html><html><head><title>Google sign-in</title></head>"
                f"<body style='font-family:sans-serif;padding:40px'><h2>{msg}</h2>"
                f"<p><a href='/'>Wapas jao</a></p></body></html>")
    if not session.pop("login_flow", None):
        return _fail("Login session expire ho gayi — dobara Sign in dabao.")
    try:
        secrets = resolve_secrets_path({})
        flow = Flow.from_client_secrets_file(
            secrets, scopes=LOGIN_SCOPES,
            redirect_uri=url_for("auth_google_callback", _external=True))
        # PKCE verifier wapas lagao, warna Google "Missing code verifier" dega.
        flow.code_verifier = session.pop("login_verifier", None)
        flow.fetch_token(authorization_response=request.url)
        creds = flow.credentials
        info = None
        if creds.id_token:
            try:
                info = google_id_token.verify_oauth2_token(
                    creds.id_token, GoogleRequest(), creds.client_id)
            except Exception:
                info = None
        if not info:
            import requests as _req
            r = _req.get("https://openidconnect.googleapis.com/v1/userinfo",
                         headers={"Authorization": f"Bearer {creds.token}"}, timeout=15)
            info = r.json() if r.ok else {}
        email = (info.get("email") or "").strip().lower()
        if not email:
            raise ValueError("Google se email nahi mili")
        if info.get("email_verified") in (False, "false"):
            raise ValueError("Google email verified nahi hai")
        op = tracker.get_operator_by_email(email)
        if op is None:
            is_first = len(tracker.list_operators()) == 0
            role = "super_admin" if is_first else "operator"
            oid = tracker.create_operator(email, info.get("name") or email.split("@")[0],
                                          "", role)
            if is_first:
                tracker.claim_unowned_clients(oid)
            op = tracker.get_operator(oid)
        if not op.get("is_active"):
            return _fail("Account disabled hai — super admin se sampark karo.")
        _set_login_session(op)
        tracker.record_login(op["id"], email, _client_ip(),
                             request.headers.get("User-Agent", ""))
        return redirect("/")
    except Exception as e:
        log.error("google login fail: %s", e)
        return _fail(_google_err(e))


# ================= SUPER ADMIN =================
@app.route("/api/admin/users")
def api_admin_users():
    op = current_operator()
    if not op or op.get("role") != "super_admin":
        return err("Super admin only", 403)
    return jsonify({"ok": True, "users": [public_op(o) for o in tracker.list_operators()]})


@app.route("/api/admin/users/<int:oid>/toggle", methods=["POST"])
def api_admin_user_toggle(oid):
    op = current_operator()
    if not op or op.get("role") != "super_admin":
        return err("Super admin only", 403)
    if oid == op["id"]:
        return err("Apna khud ka account disable nahi kar sakte", 400)
    target = tracker.get_operator(oid)
    if not target:
        return err("User nahi mila", 404)
    new_state = 0 if target.get("is_active") else 1
    tracker.set_operator_active(oid, new_state)
    return jsonify({"ok": True, "is_active": new_state})


@app.route("/api/admin/logins")
def api_admin_logins():
    op = current_operator()
    if not op or op.get("role") != "super_admin":
        return err("Super admin only", 403)
    return jsonify({"ok": True, "logins": tracker.get_login_history(200)})


# ================= OAUTH =================
def resolve_secrets_path(client):
    """OAuth secrets JSON ka path — server default, har client ke liye same.

    Simplification: operator ko har client me path daalna nahi padta.
    1. GMB_OAUTH_SECRETS env var (agar set hai aur file maujood hai)
    2. App folder me client_secrets.json (server par bas ye ek file rakhni hai)
    3. Fallback: client ki purani saved path (pehle ki settings na toote)
    """
    env_path = os.environ.get("GMB_OAUTH_SECRETS", "").strip()
    if env_path and Path(env_path).exists():
        return env_path
    app_dir_file = Path(__file__).resolve().parent / "client_secrets.json"
    if app_dir_file.exists():
        return str(app_dir_file)
    saved = (client.get("secrets_path") or "").strip()
    if saved and Path(saved).exists():
        return saved
    return env_path or str(app_dir_file)


@app.route("/api/connect/<slug>")
def api_connect(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    secrets = resolve_secrets_path(c)
    if not secrets or not Path(secrets).exists():
        return err("OAuth client secrets file nahi mili. Server par client_secrets.json rakho "
                   "(app folder me) ya GMB_OAUTH_SECRETS env var set karo (README Step 3).")
    redirect_uri = url_for("oauth_callback", _external=True)
    flow = auth.build_flow(secrets, redirect_uri)
    auth_url = auth.authorization_url(flow, state=slug)
    session["oauth_slug"] = slug
    session["oauth_secrets"] = secrets
    # PKCE: verifier session me rakho, warna callback wala Flow use kho dega.
    session["oauth_verifier"] = flow.code_verifier
    return jsonify({"ok": True, "authorization_url": auth_url})


@app.route("/oauth/callback")
def oauth_callback():
    slug = session.pop("oauth_slug", None)
    secrets = session.pop("oauth_secrets", "")
    verifier = session.pop("oauth_verifier", None)
    msg = "Google connected! You can close this window."
    if not slug:
        msg = "OAuth session expire ho gayi — dobara Connect dabao."
    else:
        try:
            redirect_uri = url_for("oauth_callback", _external=True)
            flow = auth.build_flow(secrets, redirect_uri)
            # PKCE verifier wapas lagao, warna Google "Missing code verifier" dega.
            flow.code_verifier = verifier
            flow.fetch_token(authorization_response=request.url)
            auth.save_credentials(slug, flow.credentials)
            tracker.update_client(slug, connected=1)
            # Ek hi connect ek hi baar log ho — reconnect par duplicate
            # "Google OAuth connected" row nahi banni chahiye.
            already = any(a.get("activity") == "Google OAuth connected"
                          and a.get("area") == "Onboarding"
                          for a in tracker.get_activities(slug=slug))
            if not already:
                tracker.log_activity(slug, "Google OAuth connected", area="Onboarding", status="Verified")
        except Exception as e:
            msg = _google_err(e)
            log.error("oauth fail %s: %s", slug, e)
    html = f"""<!doctype html><html><head><title>GMB OAuth</title></head>
<body style="font-family:sans-serif;padding:40px"><h2>{msg}</h2>
<script>window.opener&&window.opener.postMessage('gmb-oauth-done','*');setTimeout(function(){{window.close()}},800);</script>
</body></html>"""
    return html


@app.route("/api/disconnect/<slug>", methods=["POST"])
def api_disconnect(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    auth.disconnect(slug)
    tracker.update_client(slug, connected=0)
    return jsonify({"ok": True})


# ================= AUDIT =================
AUDIT_FIELDS = ["name", "description", "primary_category", "phone", "website", "city",
                "secondary_categories", "services", "photos_count", "videos_count",
                "posts_last_30d", "review_count", "rating", "unanswered_reviews",
                "hours_set", "nap_name", "nap_address", "nap_phone",
                "website_name", "website_phone"]


def _parse_posting_per_month(freq: str) -> float:
    """'2x per week' / 'daily' / '3 per month' jaisi free-text frequency ko
    posts-per-month me badlo (competitor comparison ke liye, rough estimate)."""
    s = (freq or "").lower().strip()
    if not s:
        return 0.0
    import re as _re
    m = _re.search(r"(\d+(?:\.\d+)?)", s)
    n = float(m.group(1)) if m else 1.0
    if "day" in s or "daily" in s or "roz" in s:
        return n * 30.0
    if "week" in s:
        return n * 4.33
    if "month" in s:
        return n
    if "year" in s:
        return n / 12.0
    return n  # number mila par unit nahi — per-month maan lo


@app.route("/api/audit/<slug>", methods=["GET"])
def api_audit_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    saved = tracker.kv_get(f"audit:{slug}")
    result = json.loads(saved) if saved else None
    info: dict = {"ok": True, "result": result}
    if not result:
        # Tracker me "Audit run" activity hai par stored result nahi —
        # ye disagreement hai (live check me TBM par mila: Tracker me
        # "Audit run" dikhta tha, Audit page "No audit yet" kehta tha).
        # Frontend ko saaf batao taaki woh khaali empty-state ki jagah
        # sach dikhaye + dobara run karne ka rasta de. Stored result
        # kv me hota hai (view-independent) — isliye ye dono views me
        # ek jaisa hi hoga.
        runs = [a for a in tracker.get_activities(slug=slug)
                if (a.get("activity") or "").startswith("Audit run")]
        if runs:
            latest = runs[0]  # get_activities: updated_at DESC
            info["audit_run_logged"] = True
            info["audit_run_logged_at"] = latest.get("created_at") or latest.get("updated_at") or ""
            info["audit_run_logged_text"] = latest.get("activity") or ""
    return jsonify(info)


@app.route("/api/audit/<slug>", methods=["POST"])
def api_audit_run(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    mode = d.get("mode", "manual")
    profile = {}
    if mode == "api" and c["connected"] and c.get("location_id"):
        try:
            from gmb.api import GBPClient, normalize_location_name
            creds = auth.load_credentials(slug)
            if not creds:
                # Token file hai (isliye connected dikhta hai) par
                # credentials load/refresh nahi ho rahe — dobara connect
                # karna hoga; GBPClient(None) se cryptic error aata.
                return err("Google credentials load nahi ho rahe — dobara Connect Google karo.")
            api = GBPClient(creds, dry_run=True)
            # Business Information v1 locations.get needs 'locations/{id}'
            # only — never 'accounts/{a}/locations/{id}'.
            loc_name = normalize_location_name(c["location_id"])
            loc = api.get_location(loc_name)
            profile = audit_mod.profile_from_api_location(loc)
            # v4 (reviews/posts) still needs the accounts/ parent — only when
            # an account id is actually stored. Without it the profile audit
            # still runs; review/post counts just stay at 0.
            loc_id = loc_name.rsplit("/", 1)[-1]
            v4_parent = (
                f"accounts/{c['account_id'].strip()}/locations/{loc_id}"
                if (c.get("account_id") or "").strip()
                else None
            )
            if v4_parent:
                revs = api.list_reviews(v4_parent) or []
                profile["review_count"] = len(revs)
                unans = sum(1 for r in revs if not r.get("reviewReply"))
                profile["unanswered_reviews"] = unans
                ratings = [reviews_mod._star_num(r.get("starRating")) for r in revs]
                ratings = [x for x in ratings if x]
                profile["rating"] = round(sum(ratings) / len(ratings), 1) if ratings else 0
                try:
                    posts = api.list_local_posts(v4_parent) or []
                    from datetime import datetime, timedelta
                    recent = 0
                    for p in posts:
                        ct = p.get("createTime", "")
                        try:
                            dt = datetime.fromisoformat(ct.replace("Z", "+00:00"))
                            if dt > datetime.now(dt.tzinfo) - timedelta(days=30):
                                recent += 1
                        except Exception:
                            pass
                    profile["posts_last_30d"] = recent
                except Exception:
                    pass
            profile["source"] = "Google API (live)"
        except Exception as e:
            # Raw HttpError dump kabhi UI par nahi — saaf Hinglish notice do.
            # Stored manual audit neeche waisa ka waisa dikhta rehta hai (is
            # route ne kv overwrite nahi kiya), isliye notice me woh bhi likho.
            log.warning("API audit fail %s: %s", slug, e)
            msg = f"Live data nahi mila — {_google_err(e)}"
            if tracker.kv_get(f"audit:{slug}"):
                msg += " Neeche manual audit dikhaya ja raha hai."
            state["error"] = msg
            return err(msg)
    else:
        for f in AUDIT_FIELDS:
            v = d.get(f, "")
            profile[f] = v.strip() if isinstance(v, str) else v
        for f in ["secondary_categories", "services"]:
            raw = profile[f]
            if isinstance(raw, list):
                profile[f] = [str(x).strip() for x in raw if str(x).strip()]
            else:
                profile[f] = [x.strip() for x in str(raw or "").split(",") if x.strip()]
        for f in ["photos_count", "videos_count", "posts_last_30d", "review_count", "unanswered_reviews"]:
            try:
                profile[f] = int(profile[f] or 0)
            except Exception:
                profile[f] = 0
        try:
            profile["rating"] = float(profile["rating"] or 0)
        except Exception:
            profile["rating"] = 0
        hs = d.get("hours_set", False)
        profile["hours_set"] = bool(hs) if isinstance(hs, bool) else str(hs).lower() in ("on", "true", "1")
        profile["source"] = "manual entry"
    # PDF Section 1 ke naye checks ke liye local data inject karo (dono modes):
    # tracked keywords (keyword usage), local reviews (reply quality),
    # tracked competitors (comparison). Ye tool ke apne tables se aata hai,
    # Google se nahi — isliye API mode me bhi available hai.
    profile["target_keywords"] = [k["keyword"] for k in tracker.get_keywords(slug)]
    local_revs = tracker.get_reviews(slug, only_pending=False)
    if local_revs:
        profile["replied_reviews"] = sum(1 for r in local_revs if r.get("has_reply"))
        seen_hashes: dict[str, int] = {}
        for r in local_revs:
            h = (r.get("reply_hash") or "").strip()
            if h:
                seen_hashes[h] = seen_hashes.get(h, 0) + 1
        profile["duplicate_replies"] = sum(1 for h, n in seen_hashes.items() if n > 1)
    comps = tracker.get_competitors(slug)
    if comps:
        profile["competitor_ratings"] = [c.get("rating") for c in comps]
        profile["competitor_review_counts"] = [c.get("review_count") for c in comps]
        profile["competitor_posting_per_month"] = [
            _parse_posting_per_month(c.get("posting_freq") or "") for c in comps]
    result = audit_mod.run_audit(profile)
    tracker.kv_set(f"audit:{slug}", json.dumps(result))
    tracker.log_activity(slug, f"Audit run — score {result['score']} ({result['grade']})",
                         area="Audit", status="In Progress",
                         notes=f"{result['high']} high, {result['medium']} medium, {result['low']} low")
    return jsonify({"ok": True, "result": result})


@app.route("/api/audit/<slug>/push", methods=["POST"])
def api_audit_push(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    saved = tracker.kv_get(f"audit:{slug}")
    if not saved:
        return err("Audit pehle run karo", 400)
    result = json.loads(saved)
    # Idempotent push: jo finding pehle se tracker me hai (same text +
    # area), use dobara log mat karo — warna har click par har finding
    # duplicate hoti thi (live tracker me ek hi finding 6 baar).
    existing = {(a.get("activity"), a.get("area"))
                for a in tracker.get_activities(slug=slug)}
    n = 0
    skipped = 0
    for f in result["findings"]:
        if f["priority"] in ("High", "Medium"):
            text = f"[{f['priority']}] {f['area']}: {f['issue']}"
            if (text, f["area"]) in existing:
                skipped += 1
                continue
            tracker.log_activity(slug, text,
                                 area=f["area"], status="Pending", notes=f["action"])
            existing.add((text, f["area"]))
            n += 1
    log.info("audit push %s: %d activities (%d skipped, already logged)", slug, n, skipped)
    return jsonify({"ok": True, "pushed": n, "skipped": skipped})


# ================= KEYWORDS =================
@app.route("/api/keywords/<slug>", methods=["GET"])
def api_keywords_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    kws = tracker.get_keywords(slug)
    dfs_on = dfs_mod.from_config(runtime_cfg) is not None
    return jsonify({"ok": True, "keywords": kws, "dataforseo_on": dfs_on})


@app.route("/api/keywords/<slug>", methods=["POST"])
def api_keywords_add(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    if not (d.get("keyword") or "").strip():
        return err("keyword khaali hai", 400)
    kw = (d.get("keyword") or "").strip()
    ktype = d.get("ktype", "secondary")
    mapped = (d.get("mapped_to") or "").strip()
    tracker.add_keyword(slug, kw, ktype, mapped,
                        (d.get("volume") or "").strip())
    # PDF Section 8: keywords targeted bhi tracker me log honi chahiye.
    tracker.log_activity(slug, f"Keyword targeted: {kw} ({ktype})" + (f" → {mapped}" if mapped else ""),
                         area="Keywords", status="Pending")
    return jsonify({"ok": True})


@app.route("/api/keywords/<slug>/<int:kid>", methods=["PATCH"])
def api_keyword_update(slug, kid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    kw = tracker.get_keyword(kid)
    if not kw or kw.get("client_slug") != slug:
        return err("Keyword nahi mili", 404)
    d = jdata()
    fields = {}
    for k in ("keyword", "ktype", "mapped_to", "volume"):
        if k in d:
            fields[k] = (d.get(k) or "").strip()
    tracker.update_keyword(kid, **fields)
    return jsonify({"ok": True})


@app.route("/api/keywords/<slug>/<int:kid>", methods=["DELETE"])
def api_keyword_delete(slug, kid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    kw = tracker.get_keyword(kid)
    if not kw or kw.get("client_slug") != slug:
        return err("Keyword nahi mili", 404)
    tracker.delete_keyword(kid)
    return jsonify({"ok": True})


@app.route("/api/keywords/<slug>/dataforseo", methods=["POST"])
def api_keyword_dataforseo(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    try:
        dfs = dfs_mod.from_config(runtime_cfg)
        if not dfs:
            raise dfs_mod.DataForSEOError("DataForSEO enabled nahi hai (Settings dekho).")
        seed = (d.get("seed") or "").strip() or c.get("category") or c.get("name")
        loc = (d.get("location") or "").strip() or f"{c.get('city')},India"
        suggs = dfs.keyword_suggestions(seed, location_name=loc)
        added = 0
        for s in suggs[:30]:
            if s.get("keyword"):
                tracker.add_keyword(slug, s["keyword"], "secondary", "",
                                    str(s.get("volume") or ""))
                added += 1
        log.info("dataforseo: %d keywords added for %s", added, slug)
        return jsonify({"ok": True, "added": added})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)})


# ================= CONTENT CALENDAR =================
def _caldraft_load(slug):
    """saved caldraft ko (year, month, slots) me badlo; purana list-format bhi support karo."""
    saved = tracker.kv_get(f"caldraft:{slug}")
    if not saved:
        return date.today().year, date.today().month, []
    try:
        data = json.loads(saved)
    except Exception:
        return date.today().year, date.today().month, []
    if isinstance(data, dict) and "slots" in data:
        return data.get("year") or date.today().year, data.get("month") or date.today().month, data["slots"]
    if isinstance(data, list):
        return date.today().year, date.today().month, data
    return date.today().year, date.today().month, []


@app.route("/api/calendar/<slug>", methods=["GET"])
def api_calendar_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    year, month, slots = _caldraft_load(slug)
    # PDF Section 6: har slot par description/creative/approval/publishing status.
    # Queued post mile to uska status, warna slot ki apni haalat.
    by_key = {}
    for p in tracker.get_posts(slug):
        by_key[(p.get("scheduled_date"), p.get("topic"))] = p
    for s in slots:
        p = by_key.get((s.get("scheduled_date") or s.get("date"), s.get("topic")))
        if p:
            s["approval_status"] = ("Approved" if p.get("status") in ("approved", "scheduled", "published")
                                    else ("Pending" if p.get("requires_approval") else "Not required"))
            s["publishing_status"] = p.get("status") or "draft"
            s["description_status"] = "Ready" if p.get("summary") else "Pending"
            s["creative_status"] = "Linked" if p.get("creative_id") else "Pending"
        else:
            s["approval_status"] = "Not queued"
            s["publishing_status"] = "Not queued"
            s["description_status"] = "Ready" if s.get("headline") else "Pending"
            s["creative_status"] = "Pending"
    return jsonify({"ok": True, "slots": slots, "year": year, "month": month})


@app.route("/api/calendar/<slug>/generate", methods=["POST"])
def api_calendar_generate(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    today = date.today()
    try:
        year = int(d.get("year", today.year))
    except Exception:
        year = today.year
    try:
        month = int(d.get("month", today.month))
    except Exception:
        month = today.month
    kws = tracker.get_keywords(slug)
    mix = (runtime_cfg.get("posting") or {}).get("content_mix", {})
    days = (runtime_cfg.get("posting") or {}).get("post_days", ["tuesday", "thursday"])
    slots = content_mod.generate_calendar(c, year, month, kws, mix, days)
    tracker.kv_set(f"caldraft:{slug}", json.dumps({"year": year, "month": month, "slots": slots}))
    return jsonify({"ok": True, "slots": slots})


@app.route("/api/calendar/<slug>/queue", methods=["POST"])
def api_calendar_queue(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    year, month, slots = _caldraft_load(slug)
    if not slots:
        return err("Pehle calendar generate karo", 400)
    n = 0
    for slot in slots:
        draft = content_mod.draft_post(c, slot)
        draft["client_slug"] = slug
        draft["status"] = "draft"
        tracker.queue_post(draft)
        n += 1
    tracker.log_activity(slug, f"Content calendar queued: {n} drafts", area="Posts",
                         status="In Progress")
    log.info("calendar queue %s: %d drafts", slug, n)
    return jsonify({"ok": True, "queued": n})


# ================= CONTENT QUEUE =================
@app.route("/api/queue/<slug>", methods=["GET"])
def api_queue_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    posts = tracker.get_posts(slug)
    return jsonify({"ok": True, "posts": posts})


@app.route("/api/queue/<slug>/<int:pid>", methods=["PATCH"])
def api_queue_update(slug, pid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    p = tracker.get_post(pid)
    if not p or p.get("client_slug") != slug:
        return err("Post nahi mili", 404)
    d = jdata()
    fields = {}
    for k in ("summary", "topic", "cta_url", "topic_type", "cta_type",
              "intent", "problem", "offer_details"):
        if k in d:
            fields[k] = (d.get(k) or "").strip()
    if "creative_id" in d:
        try:
            fields["creative_id"] = int(d.get("creative_id") or 0)
        except (TypeError, ValueError):
            fields["creative_id"] = 0
    # PDF Section 4: summary edit hote hi keyword stuffing dobara check karo.
    # Flagged text ko approval chahiye — block nahi, bas warning + approval.
    if "summary" in fields:
        stuff = content_mod.check_keyword_stuffing(fields["summary"], p.get("keyword") or "")
        fields["stuffing_flag"] = 1 if stuff["flagged"] else 0
        if stuff["flagged"]:
            fields["requires_approval"] = 1
    tracker.update_post(pid, **fields)
    return jsonify({"ok": True})


@app.route("/api/queue/<slug>/<int:pid>/approve", methods=["POST"])
def api_queue_approve(slug, pid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    p = tracker.get_post(pid)
    if not p or p.get("client_slug") != slug:
        return err("Post nahi mili", 404)
    tracker.update_post(pid, status="approved")
    tracker.log_activity(slug, f"Post #{pid} approved", area="Posts", status="Approved")
    return jsonify({"ok": True})


@app.route("/api/queue/<slug>/<int:pid>/schedule", methods=["POST"])
def api_queue_schedule(slug, pid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    p = tracker.get_post(pid)
    if not p or p.get("client_slug") != slug:
        return err("Post nahi mili", 404)
    d = (jdata().get("scheduled_date") or "").strip()
    if d:
        tracker.update_post(pid, scheduled_date=d, status="scheduled")
        tracker.log_activity(slug, f"Post #{pid} scheduled for {d}", area="Posts",
                             status="Scheduled")
    return jsonify({"ok": True})


@app.route("/api/queue/<slug>/<int:pid>", methods=["DELETE"])
def api_queue_delete(slug, pid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    p = tracker.get_post(pid)
    if not p or p.get("client_slug") != slug:
        return err("Post nahi mili", 404)
    tracker.delete_post(pid)
    return jsonify({"ok": True})


def try_publish_post(pid: int, slug: str) -> tuple[bool, str]:
    """Ek post abhi publish karo — saare safety guards ke saath.
    Sirf usi client ke posts me dhoondo (multi-tenancy: dusre operator ka post kabhi nahi)."""
    client = tracker.get_client(slug)
    if not client:
        return False, "Post nahi mili"
    p = None
    for cand in tracker.get_posts(slug):
        if cand["id"] == pid:
            p = cand
            break
    if p is None:
        return False, "Post nahi mili"
    if eff_dry_run():
        return False, ("DRY-RUN ON hai (locked) — dry-run Settings se band nahi hota. "
                       "Ye sirf code change se hat-ta hai, Google approval (Basic Access) ke baad. "
                       "Tab tak post manually publish karo (business.google.com).")
    if not auth.is_connected(slug):
        return False, "Client Google se connected nahi hai."
    if p.get("requires_approval") and p.get("status") not in ("approved", "scheduled"):
        return False, "Approval pending hai — pehle Approve karo."
    try:
        from gmb.api import GBPClient
        api = GBPClient(auth.load_credentials(slug), dry_run=False)
        payload = {"languageCode": "en", "summary": p["summary"],
                   "topicType": p.get("topic_type") or "STANDARD",
                   "callToAction": {"actionType": p.get("cta_type") or "LEARN_MORE"}}
        if p.get("cta_url"):
            payload["callToAction"]["url"] = p["cta_url"]
        parent = f"accounts/{client['account_id']}/locations/{client['location_id']}"
        resp = api.create_local_post(parent, payload)
        if resp and resp.get("dry_run"):
            return False, "API dry-run ne block kiya."
        tracker.update_post(pid, status="published", gmb_post_name=resp.get("name", ""))
        tracker.log_activity(slug, f"Post published: {p.get('topic')}", area="Posts",
                             status="Published")
        return True, "Published!"
    except Exception as e:
        tracker.update_post(pid, status="failed")
        log.warning("publish fail %s: %s", pid, e)
        return False, f"Publish fail: {_google_err(e)}"


@app.route("/api/queue/<slug>/<int:pid>/publish", methods=["POST"])
def api_queue_publish(slug, pid):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    ok, msg = try_publish_post(pid, slug)
    return jsonify({"ok": ok, "message": msg})


# ================= REVIEWS =================
@app.route("/api/reviews/<slug>", methods=["GET"])
def api_reviews_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    revs = tracker.get_reviews(slug)
    last = tracker.kv_get(f"last_review_check:{slug}")
    return jsonify({"ok": True, "reviews": revs, "last_check": last,
                    "reply_priority": [reviews_mod.REPLY_PRIORITY_LABELS[s]
                                      for s in reviews_mod.REPLY_PRIORITY]})


@app.route("/api/reviews/<slug>/check", methods=["POST"])
def api_reviews_check(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    run_bg(sched_mod.check_reviews, tracker, runtime_cfg)
    # single client ke liye turant bhi try karo
    try:
        if auth.is_connected(slug) and c.get("location_id"):
            from gmb.api import GBPClient
            api = GBPClient(auth.load_credentials(slug), dry_run=True)
            parent = f"accounts/{c['account_id']}/locations/{c['location_id']}"
            new = reviews_mod.poll_new_reviews(api, parent, tracker.known_review_names(slug))
            for r in new:
                rec = reviews_mod.review_record(slug, r)
                d = reviews_mod.draft_reply(r, c, tracker.recent_reply_hashes(slug))
                rec.update({"reply_text": d["reply_text"], "reply_hash": d["reply_hash"],
                            "reply_status": "draft", "needs_human": int(d["needs_human"])})
                tracker.save_review(rec)
                # PDF Section 8: reviews received bhi tracker me log honi chahiye
                # (scheduler wala check_reviews bhi yahi message log karta hai).
                tracker.log_activity(slug, f"Naya review ({d.get('stars')}*): reply draft ready",
                                     area="Reviews", status="Ready for QA")
    except Exception as e:
        log.warning("review check fail %s: %s", slug, e)
        state["error"] = f"Review check fail: {_google_err(e)}"
    return jsonify({"ok": True, "message": "Check started"})


@app.route("/api/reviews/<slug>", methods=["PATCH"])
def api_review_save(slug):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    rname = d.get("review_name", "")
    if not rname:
        return err("review_name khaali hai", 400)
    rv = tracker.get_review(rname)
    if not rv or rv.get("client_slug") != slug:
        return err("Review nahi mili", 404)
    tracker.update_review_reply(rname, reply_text=(d.get("reply_text") or "").strip(),
                                reply_status="draft")
    return jsonify({"ok": True})


@app.route("/api/reviews/<slug>/send", methods=["POST"])
def api_review_send(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    rname = d.get("review_name", "")
    if eff_dry_run():
        return jsonify({"ok": False,
                        "message": "DRY-RUN ON hai — reply nahi bheja gaya."})
    if not auth.is_connected(slug):
        return jsonify({"ok": False, "message": "Client Google se connected nahi hai."})
    revs = {r["review_name"]: r for r in tracker.get_reviews(slug, only_pending=False)}
    r = revs.get(rname)
    if not r:
        return jsonify({"ok": False, "message": "Review nahi mili."})
    text = (d.get("reply_text") or r.get("reply_text") or "").strip()
    if not text:
        return jsonify({"ok": False, "message": "Reply text khaali hai."})
    try:
        from gmb.api import GBPClient
        api = GBPClient(auth.load_credentials(slug), dry_run=False)
        api.reply_review(rname, text)
        tracker.update_review_reply(rname, reply_text=text, reply_status="sent", has_reply=1)
        tracker.log_activity(slug, f"Review reply sent ({r.get('stars')}*)", area="Reviews",
                             status="Published")
        return jsonify({"ok": True, "message": "Reply sent"})
    except Exception as e:
        log.warning("reply fail %s: %s", rname, e)
        return jsonify({"ok": False, "message": f"Reply fail: {_google_err(e)}"})


# ================= MEDIA =================
@app.route("/api/media/<slug>", methods=["GET"])
def api_media_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    items = tracker.get_media(slug)
    return jsonify({"ok": True, "items": items})


@app.route("/api/media/<slug>", methods=["POST"])
def api_media_add(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    mid = tracker.add_media({
        "client_slug": slug,
        "kind": d.get("kind", "photo"),
        "note": (d.get("note") or "").strip(),
        "caption": (d.get("caption") or "").strip(),
        "file_url": (d.get("file_url") or "").strip(),
        "scheduled_date": (d.get("scheduled_date") or "").strip(),
        "visual_category": (d.get("visual_category") or "").strip(),
    })
    return jsonify({"ok": True, "id": mid})


@app.route("/api/media/<slug>/<int:mid>/publish", methods=["POST"])
def api_media_publish(slug, mid):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    items = {m["id"]: m for m in tracker.get_media(slug)}
    m = items.get(mid)
    if not m or not m.get("file_url"):
        return jsonify({"ok": False,
                        "message": "Pehle publicly-hosted file URL add karo (Google ko direct file upload nahi hota, URL chahiye)."})
    if eff_dry_run():
        return jsonify({"ok": False, "message": "DRY-RUN ON hai — upload nahi hua."})
    if not auth.is_connected(slug):
        return jsonify({"ok": False, "message": "Client Google se connected nahi hai."})
    try:
        from gmb.api import GBPClient
        api = GBPClient(auth.load_credentials(slug), dry_run=False)
        parent = f"accounts/{c['account_id']}/locations/{c['location_id']}"
        api.create_media(parent, {
            "mediaFormat": "VIDEO" if m["kind"] == "video" else "PHOTO",
            "locationAssociation": {"category": "ADDITIONAL"},
            "sourceUrl": m["file_url"],
            "description": m.get("caption", ""),
        })
        tracker.update_media(mid, status="published", published_at=tracker.now())
        tracker.log_activity(slug, f"Media uploaded: {m.get('note')}", area="Media",
                             status="Published")
        return jsonify({"ok": True, "message": "Uploaded"})
    except Exception as e:
        log.warning("media upload fail %s: %s", mid, e)
        return jsonify({"ok": False, "message": f"Upload fail: {_google_err(e)}"})


# ================= COMPETITORS =================
@app.route("/api/competitors/<slug>", methods=["GET"])
def api_competitors_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    comps = tracker.get_competitors(slug)
    dfs_on = dfs_mod.from_config(runtime_cfg) is not None
    return jsonify({"ok": True, "competitors": comps, "dataforseo_on": dfs_on})


@app.route("/api/competitors/<slug>", methods=["POST"])
def api_competitors_add(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    cid = tracker.add_competitor({
        "client_slug": slug,
        "name": (d.get("name") or "").strip(),
        "maps_url": (d.get("maps_url") or "").strip(),
        "rating": (d.get("rating") or "").strip(),
        "review_count": (d.get("review_count") or "").strip(),
        "categories": (d.get("categories") or "").strip(),
        "posting_freq": (d.get("posting_freq") or "").strip(),
        "notes": (d.get("notes") or "").strip(),
        "services": (d.get("services") or "").strip(),
        "offers": (d.get("offers") or "").strip(),
        "post_topics": (d.get("post_topics") or "").strip(),
        # PDF Section 7 — review responses, photos/videos, customer questions,
        # aur structured output (doing → missing → improve/test).
        "review_responses": (d.get("review_responses") or "").strip(),
        "photos_videos": (d.get("photos_videos") or "").strip(),
        "customer_questions": (d.get("customer_questions") or "").strip(),
        "comp_doing": (d.get("comp_doing") or "").strip(),
        "client_missing": (d.get("client_missing") or "").strip(),
        "improve_test": (d.get("improve_test") or "").strip(),
        "source": "manual",
    })
    return jsonify({"ok": True, "id": cid})


@app.route("/api/competitors/<slug>/<int:cid>", methods=["PATCH"])
def api_competitor_update(slug, cid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    comp = tracker.get_competitor(cid)
    if not comp or comp.get("client_slug") != slug:
        return err("Competitor nahi mila", 404)
    d = jdata()
    fields = {k: (d.get(k) or "").strip() for k in
              ("name", "maps_url", "rating", "review_count", "categories",
               "posting_freq", "notes", "services", "offers", "post_topics",
               "review_responses", "photos_videos", "customer_questions",
               "comp_doing", "client_missing", "improve_test") if k in d}
    if not tracker.update_competitor(cid, **fields):
        return err("Competitor update fail hua", 400)
    return jsonify({"ok": True})


@app.route("/api/competitors/<slug>/<int:cid>", methods=["DELETE"])
def api_competitor_delete(slug, cid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    comp = tracker.get_competitor(cid)
    if not comp or comp.get("client_slug") != slug:
        return err("Competitor nahi mila", 404)
    tracker.delete_competitor(cid)
    return jsonify({"ok": True})


@app.route("/api/competitors/<slug>/dataforseo", methods=["POST"])
def api_competitors_dataforseo(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    try:
        dfs = dfs_mod.from_config(runtime_cfg)
        if not dfs:
            raise dfs_mod.DataForSEOError("DataForSEO enabled nahi hai (Settings dekho).")
        kw = (d.get("keyword") or "").strip() or c.get("category") or "services"
        loc = (d.get("location") or "").strip() or f"{c.get('city')},India"
        results = dfs.maps_search(kw, location_name=loc)
        added = 0
        for r in results:
            if not r.get("name"):
                continue
            tracker.add_competitor({
                "client_slug": slug, "name": r["name"], "maps_url": r.get("url", ""),
                "rating": str(r.get("rating") or ""), "review_count": str(r.get("review_count") or ""),
                "categories": r.get("categories", ""), "notes": r.get("address", ""),
                "source": "dataforseo",
            })
            added += 1
        log.info("dataforseo: %d competitors saved for %s", added, slug)
        return jsonify({"ok": True, "added": added})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)})


# ================= REPORTS =================
PERF_KEYS = ["impressions", "search_views", "maps_views", "website_clicks", "calls", "directions"]
ACT_KEYS = ["posts_published", "graphics_created", "images_uploaded", "videos_uploaded",
            "services_updated", "categories_updated", "reviews_received", "reviews_replied"]


@app.route("/api/reports/<slug>", methods=["GET"])
def api_reports_get(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    reps = tracker.get_reports(slug)
    return jsonify({"ok": True, "reports": reps, "perf_keys": PERF_KEYS, "act_keys": ACT_KEYS})


PERF_METRICS = [
    "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
    "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
    "WEBSITE_CLICKS", "CALL_CLICKS", "BUSINESS_DIRECTION_REQUESTS",
]
PERF_DEFAULT_DAYS = 180


def _sum_perf_totals(resp):
    """Performance API ke daily series ko totals me jodo (compile wali mapping)."""
    totals = {}
    for series in (resp.get("multiDailyMetricTimeSeries") or []):
        m = series.get("dailyMetric", "")
        for pt in series.get("timeSeries", {}).get("datedValues", []):
            totals[m] = totals.get(m, 0) + int(pt.get("value") or 0)
    return {
        "impressions": sum(v for k, v in totals.items() if "IMPRESSIONS" in k),
        "search_views": sum(v for k, v in totals.items() if "_SEARCH" in k),
        "maps_views": sum(v for k, v in totals.items() if "_MAPS" in k),
        "website_clicks": totals.get("WEBSITE_CLICKS", 0),
        "calls": totals.get("CALL_CLICKS", 0),
        "directions": totals.get("BUSINESS_DIRECTION_REQUESTS", 0),
    }


@app.route("/api/reports/<slug>/performance", methods=["GET"])
def api_reports_performance(slug):
    """Read-only: connected client ka HISTORICAL (old) SEO performance, Google se live.
    Report compile kiye bina — sirf dikhane ke liye. Koi write/publish nahi hota."""
    from datetime import timedelta
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    creds = auth.load_credentials(slug)
    if not creds:
        return jsonify({"ok": False, "code": "not_connected",
                        "error": "Client Google se connected nahi hai — pehle Connect Google karo."}), 200
    if not c.get("location_id"):
        return jsonify({"ok": False, "code": "no_location",
                        "error": "Is client ki Google location link nahi hai — Clients page se location set karo."}), 200
    try:
        days = int(request.args.get("days", PERF_DEFAULT_DAYS))
    except (TypeError, ValueError):
        days = PERF_DEFAULT_DAYS
    days = max(1, min(days, 365))
    end = date.today()
    start = end - timedelta(days=days - 1)
    try:
        from gmb.api import GBPClient
        api = GBPClient(creds, dry_run=True)  # read-only: dry_run reads ko nahi rokta
        resp = api.get_daily_metrics(f"locations/{c['location_id']}", PERF_METRICS, start, end)
        return jsonify({"ok": True, "source": "google",
                        "period": {"start": start.isoformat(), "end": end.isoformat()},
                        "days": days, "stats": _sum_perf_totals(resp)})
    except Exception as e:
        log.warning("performance fetch fail %s: %s", slug, e)
        return jsonify({"ok": False, "code": "data_unavailable",
                        "error": "Google se live data nahi mila — API access/quota issue ho sakta hai (Basic Access approval ke baad try karo)."}), 200


def _in_period(ts: str, ps: str, pe: str) -> bool:
    """ISO timestamp/date string ka date part period ke andar hai ya nahi."""
    d = (ts or "")[:10]
    return bool(d) and ps <= d <= pe


def _derive_report_numbers(slug: str, ps: str, pe: str) -> tuple[dict, dict]:
    """Report ke Activity/SEO numbers tracker data se auto-derive karo
    (PDF Section 9). Manual entry khaali ho to ye values use hoti hain —
    manual value hamesha jeetta hai. Source 'tracker' label lagta hai."""
    activity: dict = {}
    posts = tracker.get_posts(slug)
    activity["posts_published"] = sum(
        1 for p in posts if p.get("status") == "published"
        and _in_period(p.get("published_at") or "", ps, pe))
    crs = workflow_mod.get_creatives(_wf_db(), slug)
    activity["graphics_created"] = sum(
        1 for c in crs if _in_period(c.get("created_at") or "", ps, pe))
    media = tracker.get_media(slug)
    activity["images_uploaded"] = sum(
        1 for m in media if m.get("kind") == "photo" and m.get("status") == "published"
        and _in_period(m.get("published_at") or "", ps, pe))
    activity["videos_uploaded"] = sum(
        1 for m in media if m.get("kind") == "video" and m.get("status") == "published"
        and _in_period(m.get("published_at") or "", ps, pe))
    opts = workflow_mod.get_optimizations(_wf_db(), slug)
    activity["services_updated"] = sum(
        1 for o in opts if o.get("opt_type") == "service" and o.get("status") == "applied"
        and _in_period(o.get("updated_at") or "", ps, pe))
    activity["categories_updated"] = sum(
        1 for o in opts if o.get("opt_type") == "category" and o.get("status") == "applied"
        and _in_period(o.get("updated_at") or "", ps, pe))
    revs = tracker.get_reviews(slug, only_pending=False)
    activity["reviews_received"] = sum(
        1 for r in revs if _in_period(r.get("fetched_at") or "", ps, pe))
    acts = tracker.get_activities(slug=slug)
    activity["reviews_replied"] = sum(
        1 for a in acts if a.get("area") == "Reviews"
        and (a.get("activity") or "").startswith("Review reply sent")
        and _in_period(a.get("created_at") or "", ps, pe))
    seo = {"keywords_targeted": str(len(tracker.get_keywords(slug)))}
    comps = tracker.get_competitors(slug)
    if comps:
        seo["competitor_notes"] = (f"{len(comps)} competitors tracked: "
                                   + ", ".join(c.get("name", "") for c in comps if c.get("name")))
    return activity, seo


@app.route("/api/reports/<slug>/compile", methods=["POST"])
def api_reports_compile(slug):
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    d = jdata()
    ps, pe = (d.get("period_start") or ""), (d.get("period_end") or "")
    perf, activity, sources = {}, {}, {}
    use_api = bool(d.get("use_api")) and c["connected"] and c.get("location_id")
    if use_api:
        try:
            from gmb.api import GBPClient
            from datetime import datetime as dt
            api = GBPClient(auth.load_credentials(slug), dry_run=True)
            loc = f"locations/{c['location_id']}"
            s = dt.strptime(ps, "%Y-%m-%d").date()
            e = dt.strptime(pe, "%Y-%m-%d").date()
            resp = api.get_daily_metrics(loc, [
                "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
                "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
                "WEBSITE_CLICKS", "CALL_CLICKS", "BUSINESS_DIRECTION_REQUESTS"], s, e)
            totals: dict[str, int] = {}
            for series in (resp.get("multiDailyMetricTimeSeries") or []):
                m = series.get("dailyMetric", "")
                for pt in series.get("timeSeries", {}).get("datedValues", []):
                    totals[m] = totals.get(m, 0) + int(pt.get("value") or 0)
            perf = {
                "impressions": sum(v for k, v in totals.items() if "IMPRESSIONS" in k),
                "search_views": sum(v for k, v in totals.items() if "_SEARCH" in k),
                "maps_views": sum(v for k, v in totals.items() if "_MAPS" in k),
                "website_clicks": totals.get("WEBSITE_CLICKS", 0),
                "calls": totals.get("CALL_CLICKS", 0),
                "directions": totals.get("BUSINESS_DIRECTION_REQUESTS", 0),
            }
            sources = {k: "API" for k in perf}
        except Exception as e:
            log.warning("performance API fail %s: %s", slug, e)
            msg = f"Performance API fail: {_google_err(e)}"
            state["error"] = msg
            return err(msg)
    # manual fields (API values ko override nahi karte — khaali ho to bharo)
    perf_in = d.get("perf") or {}
    for k in PERF_KEYS:
        v = str(perf_in.get(k, "")).strip()
        if v and k not in perf:
            perf[k], sources[k] = v, "manual"
    act_in = d.get("activity") or {}
    derived_act, derived_seo = _derive_report_numbers(slug, ps, pe)
    for k in ACT_KEYS:
        v = str(act_in.get(k, "")).strip()
        if v:
            activity[k], sources[k] = v, "manual"
        elif k in derived_act:
            # Manual khaali hai to tracker se auto-derive (source: tracker).
            activity[k], sources[k] = derived_act[k], "tracker"
    seo_in = d.get("seo") or {}
    seo = {"keywords_targeted": (seo_in.get("keywords_targeted") or "").strip(),
           "new_opportunities": (seo_in.get("new_opportunities") or "").strip(),
           "competitor_notes": (seo_in.get("competitor_notes") or "").strip()}
    if not seo["keywords_targeted"] and derived_seo.get("keywords_targeted"):
        seo["keywords_targeted"] = derived_seo["keywords_targeted"]
        sources["keywords_targeted"] = "tracker"
    if not seo["competitor_notes"] and derived_seo.get("competitor_notes"):
        seo["competitor_notes"] = derived_seo["competitor_notes"]
        sources["competitor_notes"] = "tracker"
    np = d.get("next_plan") or {}
    changes = np.get("changes") or []
    if isinstance(changes, str):
        changes = [x.strip() for x in changes.splitlines() if x.strip()]
    else:
        changes = [str(x).strip() for x in changes if str(x).strip()]
    next_plan = {
        "changes": changes,
        "keywords": (np.get("keywords") or "").strip(),
        "services": (np.get("services") or "").strip(),
        "topics": (np.get("topics") or "").strip(),
        "offers": (np.get("offers") or "").strip(),
        "visuals": (np.get("visuals") or "").strip(),
        "optimizations": (np.get("optimizations") or "").strip(),
    }
    md, html_path = reports_mod.compile_report(c, ps, pe, perf, activity, seo,
                                               next_plan, sources)
    rid = tracker.save_report(slug, ps, pe, html_path, sources)
    tracker.log_activity(slug, f"Report compiled ({ps} to {pe})", area="Reporting",
                         status="Verified")
    return jsonify({"ok": True, "id": rid})


@app.route("/api/report/<int:rid>")
def api_report_view(rid):
    op = current_operator()
    for cl in tracker.get_clients():
        # Demo reports shared dummy data hain; real reports sirf owner/super admin ko.
        if not cl.get("is_demo") and not (
                op and (op.get("role") == "super_admin" or cl.get("owner_id") == op["id"])):
            continue
        for r in tracker.get_reports(cl["slug"]):
            if r["id"] == rid:
                # Purani stored reports (compile-fix se pehle ki) raw
                # Markdown <pre> me rakhti hain — viewer unhe bhi
                # formatted HTML bana kar deta hai; file ko rewrite
                # nahi karta, live reports untouched rehti hain.
                from gmb import reports as reports_mod
                html_doc = reports_mod.render_stored_report(r["html_path"])
                if html_doc is None:
                    return jsonify({"ok": False, "error": "Report file nahi mili"}), 404
                return Response(html_doc, mimetype="text/html")
    return jsonify({"ok": False, "error": "Report nahi mili"}), 404


# ================= MASTER TRACKER =================
@app.route("/api/tracker", methods=["GET"])
def api_tracker_get():
    op = current_operator()
    qslug = request.args.get("client_slug") or None
    if qslug:
        if not get_client_or_404(qslug):
            return err("Client nahi mila", 404)
        acts = tracker.get_activities(slug=qslug,
                                      status=request.args.get("status") or None)
    else:
        allowed = {c["slug"] for c in visible_clients(op)}
        acts = [a for a in tracker.get_activities(
                    status=request.args.get("status") or None)
                if not a.get("client_slug") or a["client_slug"] in allowed]
    return jsonify({"ok": True, "activities": acts, "statuses": STATUS_FLOW})


@app.route("/api/tracker", methods=["POST"])
def api_tracker_add():
    d = jdata()
    cslug = d.get("client_slug", "")
    if cslug and not _check_slug_access(cslug):
        return err("Client nahi mila", 404)
    aid = tracker.log_activity(d.get("client_slug", ""),
                               (d.get("activity") or "").strip(),
                               area=(d.get("area") or "").strip(),
                               status="Pending",
                               owner=(d.get("owner") or "").strip(),
                               due_date=(d.get("due_date") or "").strip(),
                               notes=(d.get("notes") or "").strip(),
                               keyword=(d.get("keyword") or "").strip(),
                               topic=(d.get("topic") or "").strip(),
                               copy_text=(d.get("copy_text") or "").strip(),
                               creative=(d.get("creative") or "").strip(),
                               qa_approval=(d.get("qa_approval") or "pending").strip(),
                               published=(d.get("published") or "").strip(),
                               proof=(d.get("proof") or "").strip())
    return jsonify({"ok": True, "id": aid})


@app.route("/api/tracker/<int:aid>/transition", methods=["POST"])
def api_tracker_transition(aid):
    act = tracker.get_activity(aid)
    if not act:
        return jsonify({"ok": False, "message": "Activity nahi mili"})
    if act.get("client_slug") and not _check_slug_access(act["client_slug"]):
        return err("Client nahi mila", 404)
    ok, msg = tracker.transition_activity(aid, jdata().get("status", ""))
    return jsonify({"ok": ok, "message": msg})


# ================= CLIENT SUMMARY (PDF Section 8) =================
# Central tracking sheet: har client ke 12 tracked items ek jagah —
# sab real tables se derive hote hain, koi invented number nahi.
SUMMARY_LABELS = [
    ("posts_published", "Posts published"),
    ("keywords_targeted", "Keywords targeted"),
    ("services_updated", "Services added / optimized"),
    ("categories_updated", "Categories updated"),
    ("reviews_received", "Reviews received"),
    ("reviews_replied", "Reviews responded to"),
    ("images_uploaded", "Images uploaded"),
    ("videos_uploaded", "Videos uploaded"),
    ("offers_published", "Offers published"),
    ("profile_changes", "Profile changes"),
    ("issues_identified", "Issues identified"),
    ("pending_approvals", "Pending client approvals"),
]

# Har summary number kahan se aaya — taaki number aur dikhne wali rows
# reconcile hon (jaise "Keywords targeted 10" = Keywords table me 10
# keywords, activity rows me sirf 1 keyword row hone par bhi).
SUMMARY_SOURCES = {
    "posts_published": "Content Queue — published posts",
    "keywords_targeted": "Keywords table",
    "services_updated": "Optimizations — approved / applied",
    "categories_updated": "Optimizations — approved / applied",
    "reviews_received": "Reviews inbox",
    "reviews_replied": "Reviews inbox — replied",
    "images_uploaded": "Media — published photos",
    "videos_uploaded": "Media — published videos",
    "offers_published": "Content Queue — published offer posts",
    "profile_changes": "Optimizations — applied",
    "issues_identified": "Latest audit",
    "pending_approvals": "Approvals inbox",
}


def _client_summary(slug: str) -> dict:
    posts = tracker.get_posts(slug)
    kws = tracker.get_keywords(slug)
    opts = workflow_mod.get_optimizations(_wf_db(), slug)
    revs = tracker.get_reviews(slug, only_pending=False)
    media = tracker.get_media(slug)
    saved_audit = tracker.kv_get(f"audit:{slug}")
    issues = 0
    if saved_audit:
        try:
            issues = int(json.loads(saved_audit).get("total") or 0)
        except Exception:
            issues = 0
    pend = tracker.pending_approvals(slug)
    return {
        "posts_published": sum(1 for p in posts if p.get("status") == "published"),
        "keywords_targeted": len(kws),
        "services_updated": sum(1 for o in opts
                                if o.get("opt_type") == "service"
                                and o.get("status") in ("approved", "applied")),
        "categories_updated": sum(1 for o in opts
                                  if o.get("opt_type") == "category"
                                  and o.get("status") in ("approved", "applied")),
        "reviews_received": len(revs),
        "reviews_replied": sum(1 for r in revs
                               if r.get("has_reply") or r.get("reply_status") == "sent"),
        "images_uploaded": sum(1 for m in media
                               if m.get("kind") == "photo" and m.get("status") == "published"),
        "videos_uploaded": sum(1 for m in media
                               if m.get("kind") == "video" and m.get("status") == "published"),
        "offers_published": sum(1 for p in posts
                                if p.get("post_type") == "offer" and p.get("status") == "published"),
        "profile_changes": sum(1 for o in opts if o.get("status") == "applied"),
        "issues_identified": issues,
        "pending_approvals": sum(pend.values()),
    }


@app.route("/api/summary/<slug>", methods=["GET"])
def api_summary_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    return jsonify({"ok": True, "summary": _client_summary(slug),
                    "labels": [{"key": k, "label": v} for k, v in SUMMARY_LABELS],
                    "sources": SUMMARY_SOURCES})


# ================= WORKFLOW (PDF Sections 2.2/2.3/2.4, 5, 10, 12) =================
# Profile Optimization: category/service/description proposals. Approved
# proposals ko /apply se Google par live apply kiya ja sakta hai (dry-run +
# connected gates ke saath); dry-run ON hai to apply refuse hota hai aur
# operator Google par manually apply karta hai. Creatives: brief + QA
# checklist. Pipeline: stage progression.

def _wf_db():
    return str(BASE_DIR / CFG["app"].get("db_path", "gmb_automation.db"))


@app.route("/api/optimizations/<slug>", methods=["GET"])
def api_opt_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    return jsonify({"ok": True, "optimizations": workflow_mod.get_optimizations(_wf_db(), slug),
                    "types": workflow_mod.OPT_TYPES, "statuses": workflow_mod.OPT_STATUSES})


@app.route("/api/optimizations/<slug>", methods=["POST"])
def api_opt_add(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    oid = workflow_mod.add_optimization(_wf_db(), {
        "client_slug": slug,
        "opt_type": (d.get("opt_type") or "category").strip(),
        "item_name": (d.get("item_name") or "").strip(),
        "current_value": (d.get("current_value") or "").strip(),
        "proposed_value": (d.get("proposed_value") or "").strip(),
        "keywords": (d.get("keywords") or "").strip(),
        "priority": (d.get("priority") or "Medium").strip(),
        "status": "proposed",
        "notes": (d.get("notes") or "").strip(),
    })
    tracker.log_activity(slug, f"Optimization proposed ({d.get('opt_type')}): {d.get('item_name')}",
                         area="Optimization", status="Pending")
    return jsonify({"ok": True, "id": oid})


@app.route("/api/optimizations/<slug>/<int:oid>", methods=["PATCH"])
def api_opt_update(slug, oid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    fields = {k: (d.get(k) or "").strip() for k in
              ("opt_type", "item_name", "current_value", "proposed_value",
               "keywords", "priority", "status", "notes") if k in d}
    if not workflow_mod.update_optimization(_wf_db(), oid, slug, fields):
        return err("Optimization nahi mili", 404)
    if fields.get("status") == "applied":
        tracker.log_activity(slug, "Optimization applied", area="Optimization",
                             status="Published")
    return jsonify({"ok": True})


@app.route("/api/optimizations/<slug>/<int:oid>", methods=["DELETE"])
def api_opt_delete(slug, oid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    if not workflow_mod.delete_optimization(_wf_db(), oid, slug):
        return err("Optimization nahi mili", 404)
    return jsonify({"ok": True})


@app.route("/api/optimizations/<slug>/<int:oid>/apply", methods=["POST"])
def api_opt_apply(slug, oid):
    """APPROVED optimization ko Google par live apply karo (PDF 2.2/2.3/2.4).
    Same gates as publish: dry-run OFF + connected + status 'approved'.
    Dry-run ON hai to refuse — lock sirf code change se hat-ta hai, Settings se nahi.
    Category/description change re-verification trigger kar sakta hai — isliye
    ye action sirf approved proposals par, confirm karke hota hai."""
    c = get_client_or_404(slug)
    if not c:
        return err("Client nahi mila", 404)
    if eff_dry_run():
        return jsonify({"ok": False,
                        "message": "DRY-RUN ON hai (locked) — profile change Google par nahi bheja gaya. "
                                   "Dry-run Settings se band nahi hota; ye sirf code change se hat-ta hai, "
                                   "Google approval (Basic Access) ke baad."})
    if not auth.is_connected(slug):
        return jsonify({"ok": False, "message": "Client Google se connected nahi hai."})
    opt = workflow_mod.get_optimization(_wf_db(), oid, slug)
    if not opt:
        return err("Optimization nahi mili", 404)
    if opt.get("status") != "approved":
        return jsonify({"ok": False,
                        "message": "Pehle Approve karo — sirf approved proposal Google par apply hota hai."})
    proposed = (opt.get("proposed_value") or "").strip()
    if not proposed:
        return jsonify({"ok": False, "message": "Proposed value khaali hai."})
    try:
        from gmb.api import GBPClient, normalize_location_name
        api = GBPClient(auth.load_credentials(slug), dry_run=False)
        loc_name = normalize_location_name(c["location_id"])
        # Live location fetch karo — baaki fields (secondary categories,
        # baaki services) waisi ki waisi rahen, sirf ye ek change jaye.
        loc = api.get_location(loc_name)
        otype = opt.get("opt_type")
        if otype == "description":
            body, mask = {"profile": {"description": proposed}}, "profile.description"
        elif otype == "category":
            cats = dict((loc.get("categories") or {}))
            primary = dict(cats.get("primaryCategory") or {})
            primary["displayName"] = proposed
            cats["primaryCategory"] = primary
            body, mask = {"categories": cats}, "categories"
        elif otype == "service":
            items = [dict(s) for s in (loc.get("serviceItems") or []) if isinstance(s, dict)]
            item_name = (opt.get("item_name") or "").strip()
            found = False
            for s in items:
                if (s.get("displayName") or "").strip().lower() == item_name.lower():
                    s["description"] = proposed
                    found = True
                    break
            if not found:
                items.append({"displayName": item_name, "description": proposed})
            body, mask = {"serviceItems": items}, "serviceItems"
        else:
            return jsonify({"ok": False, "message": f"Unknown type: {otype}"})
        resp = api.patch_location(loc_name, body, mask)
        if resp and resp.get("dry_run"):
            return jsonify({"ok": False, "message": "API dry-run ne block kiya."})
        workflow_mod.update_optimization(_wf_db(), oid, slug, {"status": "applied"})
        tracker.log_activity(
            slug, f"Optimization applied to Google ({otype}): {opt.get('item_name')}",
            area="Optimization", status="Published")
        return jsonify({"ok": True, "message": "Google par apply ho gaya."})
    except Exception as e:
        log.warning("apply fail %s: %s", oid, e)
        return jsonify({"ok": False, "message": f"Apply fail: {_google_err(e)}"})


@app.route("/api/creatives/<slug>", methods=["GET"])
def api_creatives_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    return jsonify({"ok": True, "creatives": workflow_mod.get_creatives(_wf_db(), slug),
                    "qa_items": workflow_mod.QA_ITEMS})


@app.route("/api/creatives/<slug>", methods=["POST"])
def api_creative_add(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    cid = workflow_mod.add_creative(_wf_db(), {
        "client_slug": slug,
        "post_id": int(d.get("post_id") or 0),
        "keyword": (d.get("keyword") or "").strip(),
        "topic": (d.get("topic") or "").strip(),
        "headline": (d.get("headline") or "").strip(),
        "supporting_text": (d.get("supporting_text") or "").strip(),
        "cta": (d.get("cta") or "").strip(),
        "brand_notes": (d.get("brand_notes") or "").strip(),
        "visual_concept": (d.get("visual_concept") or "").strip(),
        "offer_info": (d.get("offer_info") or "").strip(),
        "qa_json": {},
        "qa_status": "pending",
        "status": "draft",
    })
    return jsonify({"ok": True, "id": cid})


@app.route("/api/creatives/<slug>/from-post/<int:pid>", methods=["POST"])
def api_creative_from_post(slug, pid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    p = tracker.get_post(pid)
    if not p or p.get("client_slug") != slug:
        return err("Post nahi mili", 404)
    c = get_client_or_404(slug)
    brief = workflow_mod.brief_from_post(p, c or {})
    brief["client_slug"] = slug
    brief["post_id"] = pid
    brief["qa_json"] = {}
    brief["qa_status"] = "pending"
    brief["status"] = "draft"
    cid = workflow_mod.add_creative(_wf_db(), brief)
    tracker.update_post(pid, creative_id=cid)
    return jsonify({"ok": True, "id": cid, "brief": brief})


@app.route("/api/creatives/<slug>/<int:cid>", methods=["PATCH"])
def api_creative_update(slug, cid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    d = jdata()
    fields = {}
    for k in ("keyword", "topic", "headline", "supporting_text", "cta",
              "brand_notes", "visual_concept", "offer_info", "qa_status", "status"):
        if k in d:
            fields[k] = (d.get(k) or "").strip()
    if "post_id" in d:
        try:
            fields["post_id"] = int(d.get("post_id") or 0)
        except (TypeError, ValueError):
            fields["post_id"] = 0
    if "qa_json" in d:
        fields["qa_json"] = d.get("qa_json") or {}
    if not workflow_mod.update_creative(_wf_db(), cid, slug, fields):
        return err("Creative nahi mila", 404)
    if fields.get("qa_status") == "passed":
        tracker.log_activity(slug, "Creative QA passed", area="Creative", status="Approved")
    return jsonify({"ok": True})


@app.route("/api/creatives/<slug>/<int:cid>", methods=["DELETE"])
def api_creative_delete(slug, cid):
    if not _check_slug_access(slug):
        return err("Client nahi mila", 404)
    if not workflow_mod.delete_creative(_wf_db(), cid, slug):
        return err("Creative nahi mila", 404)
    for p in tracker.get_posts(slug):
        if p.get("creative_id") == cid:
            tracker.update_post(p["id"], creative_id=0)
    return jsonify({"ok": True})


@app.route("/api/pipeline/<slug>", methods=["GET"])
def api_pipeline_get(slug):
    if not get_client_or_404(slug):
        return err("Client nahi mila", 404)
    return jsonify({"ok": True,
                    **workflow_mod.pipeline_status(tracker, slug, dry_run=eff_dry_run())})


# ================= SETTINGS =================
@app.route("/api/settings", methods=["GET"])
def api_settings_get():
    op = current_operator()
    clients = visible_clients(op, mode="live")
    summary = []
    for c in clients:
        summary.append({
            "slug": c["slug"],
            "name": c.get("name"),
            "auto_publish": c.get("auto_publish", 0),
            "connected": auth.is_connected(c["slug"]),
        })
    return jsonify({
        "ok": True,
        "dry_run": eff_dry_run(),
        "integrations": integrations_ctx(),
        "clients": summary,
    })


@app.route("/api/settings", methods=["POST"])
def api_settings_set():
    # Production safety: dry-run is LOCKED ON. The dashboard cannot switch
    # it off — any value sent here is ignored and dry-run stays True.
    # The lock is reported back (locked: true + reason) so the UI shows
    # "locked" honestly instead of a fake "Dry-run OFF — publishing is LIVE"
    # success. Only a code change (after the Go Live checklist is done)
    # may ever remove this lock.
    tracker.kv_set("dry_run", "True")
    log.warning("dry_run forced to True by production safety guard (locked)")
    return jsonify({"ok": True, "dry_run": True, "locked": True,
                    "reason": "Dry-run is locked ON. It cannot be switched off from Settings — see the Go Live checklist."})


@app.route("/api/settings/registration", methods=["POST"])
def api_settings_registration():
    """Super admin only: open or close self-registration (invite-only
    switch). Stored in the kv store as `allow_registration`. The first
    account on a fresh server is always allowed (bootstrap) — this
    switch only gates registrations after that. The register endpoint
    enforces it server-side; the Login page only reads it."""
    op = current_operator()
    if not op or op.get("role") != "super_admin":
        return err("Super admin only", 403)
    d = jdata()
    val = bool(d.get("allow_registration"))
    tracker.kv_set("allow_registration", "True" if val else "False")
    log.warning("registration %s by super admin %s",
                "opened" if val else "closed", op.get("email"))
    return jsonify({"ok": True, "allow_registration": val})


@app.route("/api/demo/seed", methods=["POST"])
def api_demo_seed():
    """Settings page ka 'Add demo client' button — local demo data banata hai.
    Google ko kuch nahi bhejta, sirf local DB me dummy records."""
    from gmb import seed as seed_mod
    d = jdata()
    try:
        if d.get("reset"):
            seed_mod.reset_demo_data(tracker)
        summary = seed_mod.seed_demo_data(tracker, runtime_cfg.get("posting", {}) or {})
        tracker.log_activity(summary["slug"], "Demo data seeded from Settings",
                             area="System", status="Verified")
        return jsonify({"ok": True, **summary})
    except ValueError as e:
        return err(str(e), 400)
    except Exception as e:
        log.exception("demo seed failed")
        return err(f"Seed failed: {e}", 500)


# ================= SPA SERVING (sab /api routes ke baad) =================
DIST = BASE_DIR / "frontend" / "dist"


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def spa(path):
    if path.startswith("api/"):
        return jsonify({"ok": False, "error": "unknown endpoint"}), 404
    f = DIST / path if path else None
    if f and f.is_file():
        return send_from_directory(str(DIST), path)
    idx = DIST / "index.html"
    if idx.exists():
        # index.html kabhi cache nahi hona chahiye — isme naye bundle ka
        # hashed naam hota hai. Flask ka default send_from_directory
        # index.html ko 12 ghante tak cache karwata hai, to deploy ke
        # baad bhi browser purana bundle load karta rehta hai aur naya
        # fix "live nahi dikhta". Hashed assets (index-*.js) apne naam
        # ki wajah se khud hi fresh hote hain, unhe chhedo mat.
        resp = send_from_directory(str(DIST), "index.html", max_age=0)
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        resp.headers["Pragma"] = "no-cache"
        resp.headers["Expires"] = "0"
        return resp
    return jsonify({"ok": False, "error": "frontend not built yet — run: cd frontend && npm install && npm run build"}), 503


# ================= MAIN =================
# Gunicorn/Render jaise WSGI server import par chalate hain (__main__ nahi chalta),
# isliye scheduler env flag se start hota hai. Local `python app.py` me __main__ wala rasta same hai.
if os.environ.get("START_SCHEDULER") == "1" and os.environ.get("ENABLE_GMB_SCHEDULER") == "1":
    sched_mod.start(tracker, runtime_cfg)

if __name__ == "__main__":
    sched_mod.start(tracker, runtime_cfg)
    port = int(os.environ.get("PORT") or (CFG.get("app") or {}).get("port", 5003))
    host = (CFG.get("app") or {}).get("host", "127.0.0.1")
    print(f"UI kholo: http://{host}:{port}")
    if eff_dry_run():
        print("MODE: DRY-RUN — Google par kuch publish nahi hoga. Dry-run locked ON hai; "
              "Settings se band nahi hota (sirf code change se hat-ta hai, API approval ke baad).")
    app.run(host=host, port=port, debug=False, use_reloader=False)
