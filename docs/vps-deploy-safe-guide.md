> **Note (Dec 2026):** Ye guide dry-run lock se pehle likhi gayi thi. Isme jahan "dry-run OFF" karne ko kaha gaya hai, wo steps ab lagu nahi hote — dry-run ab locked ON hai; live publishing sirf Go Live checklist poora hone + code change se unlock hoti hai. Andar likhe quota figures bhi us samay ke hain.

# GMB Automation — VPS Safe Deploy Guide (Zero Touch to Existing Projects)

**Server:** Hostinger VPS KVM 3, Ubuntu 24.04, IP `72.61.224.196`
**Tool:** GMB Automation Platform (Flask + React dist served by Flask itself)
**Repo (public):** https://github.com/DevVish12/gmb-automation

## Golden rule

**Kuch bhi existing cheez ko haath nahi lagana:**
- TerraWine: `/var/www/terrawine/`, PM2 `terrabackend` (5000), `terradeploy` (9000), DB `terawine` — NO TOUCH
- Terra Stays / Sea Royal Palace: `/var/www/terrastays-stack/`, systemd `terrastays-api` (5100), DB `terra_stays` — NO TOUCH
- Existing nginx files (`/etc/nginx/sites-available/terrastays-stack` etc.), SSL certs, cron, `deploy.sh` — NO TOUCH
- MySQL — GMB tool ko MySQL chahiye hi nahi (apni SQLite use karta hai)

## Why this plan is safe (isolation design)

| Cheez | GMB tool (naya) | Existing projects |
|---|---|---|
| Directory | `/var/www/gmb-automation/` (naya) | alag-alag folders, untouched |
| Port | `5003` (sirf localhost pe) | 5000, 9000, 5100 se koi takraar nahi |
| Process | nayi systemd service `gmb-automation` | PM2 aur `terrastays-api` ko restart nahi |
| Database | apni SQLite file, apne folder me | MySQL ko haath nahi |
| Nginx | NAYI file `gmb-automation` | existing files edit nahi hongi |
| Domain | alag DuckDNS subdomain | `terrastays.co.in` (DNS pending) aur `searoyalpalace.in` (LiteSpeed issue) se door |
| Load cap | systemd `MemoryMax=512M`, `CPUQuota=50%` | worst case me bhi existing apps ko load nahi |

Domain ke liye DuckDNS isliye: `terrastays.co.in` ka DNS abhi NXDOMAIN hai (GoDaddy verification pending) aur `searoyalpalace.in` public pe purana LiteSpeed content dikha raha hai — dono domains abhi GMB demo ke liye bharosemand nahi. DuckDNS subdomain in sab se alag rahega.

---

## PART A — Read-only audit (PEHLE ye chalao, kuch change mat karo)

VPS pe SSH karke ye ek block paste karo:

```bash
echo "=== PM2 (TerraWine) ==="; pm2 list
echo "=== terrastays-api ==="; systemctl status terrastays-api --no-pager | head -5
echo "=== Ports (5000/5003/5100/9000) ==="; ss -tlnp | grep -E ':5000|:5003|:5100|:9000' || echo "koi match nahi"
echo "=== RAM / Disk ==="; free -h; df -h /var/www
echo "=== /var/www ==="; ls /var/www/
echo "=== Nginx enabled sites ==="; ls /etc/nginx/sites-enabled/
echo "=== Nginx test ==="; nginx -t
```

**Aage badhne se pehle ye confirm karo:**
1. `5003` port kisi line me NAHI aana chahiye (free hona chahiye).
2. `pm2 list` me `terrabackend` aur `terradeploy` online dikhne chahiye.
3. `terrastays-api` active dikhna chahiye.
4. Disk me kam se kam 2 GB free ho.
5. `nginx -t` me `successful` aana chahiye.

Agar 5003 busy nikla to mujhe batao — port badal dunga, baaki plan wahi rahega.

---

## PART B — Deploy (audit pass hone ke BAAD hi)

### Step 0 — DuckDNS subdomain (apne laptop/browser se)

1. https://www.duckdns.org pe jao → sign in → ek subdomain banao, jaise `gmb-demo`
2. Uska IP set karo: `72.61.224.196`
3. VPS pe propagation check karo: `nslookup gmb-demo.duckdns.org` → `72.61.224.196` aana chahiye

(Neeche `gmb-demo.duckdns.org` ki jagah apna asli subdomain likhna.)

### Step 1 — User + code + venv

```bash
sudo useradd -r -m -d /var/www/gmb-automation -s /usr/sbin/nologin gmb 2>/dev/null || true
sudo mkdir -p /var/www/gmb-automation
cd /var/www
sudo git clone https://github.com/DevVish12/gmb-automation.git gmb-automation-tmp
sudo cp -r gmb-automation-tmp/. /var/www/gmb-automation/
sudo rm -rf gmb-automation-tmp
sudo chown -R gmb:gmb /var/www/gmb-automation
sudo -u gmb python3 -m venv /var/www/gmb-automation/venv
sudo -u gmb /var/www/gmb-automation/venv/bin/pip install -r /var/www/gmb-automation/requirements.txt
```

### Step 2 — Smoke test (service banane se pehle)

```bash
cd /var/www/gmb-automation
sudo -u gmb env START_SCHEDULER=1 venv/bin/python -c "from app import app; print('IMPORT OK')"
```

`IMPORT OK` aana chahiye. Error aaye to aage mat badho — output mujhe bhejo.

### Step 3 — systemd service (NAYI file, kisi existing service ko haath nahi)

File: `/etc/systemd/system/gmb-automation.service`

```ini
[Unit]
Description=GMB Automation Platform
After=network.target

[Service]
User=gmb
Group=gmb
WorkingDirectory=/var/www/gmb-automation
Environment="START_SCHEDULER=1"
ExecStart=/var/www/gmb-automation/venv/bin/gunicorn app:app --bind 127.0.0.1:5003 --workers 1 --timeout 120 --forwarded-allow-ips="*"
Restart=on-failure
RestartSec=5
MemoryMax=512M
CPUQuota=50%
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

Notes:
- `workers 1` zaroori hai — scheduler ek hi worker me chalna chahiye, warna duplicate jobs chalengi.
- `--forwarded-allow-ips="*"` isliye taaki nginx ke peeche OAuth callback ka URL sahi `https://` bane.
- `127.0.0.1` bind isliye taaki app seedha public internet pe na khule — sirf nginx se aaye.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now gmb-automation
sudo systemctl status gmb-automation --no-pager | head -8
curl -s http://127.0.0.1:5003/api/status | head -c 300; echo
```

`/api/status` me `"ok":true` aana chahiye.

### Step 4 — Nginx (NAYI file, existing files edit nahi)

File: `/etc/nginx/sites-available/gmb-automation`

```nginx
server {
    listen 80;
    server_name gmb-demo.duckdns.org;

    location / {
        proxy_pass http://127.0.0.1:5003;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/gmb-automation /etc/nginx/sites-enabled/gmb-automation
sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/
```

### Step 5 — HTTPS (sirf NAYI site ke liye certbot)

```bash
sudo certbot --nginx -d gmb-demo.duckdns.org
```

Certbot sirf `gmb-automation` file me SSL block jodega. Existing sites ke certs ko haath nahi lagayega.

### Step 6 — Public verification

```bash
curl -s https://gmb-demo.duckdns.org/api/status | head -c 300; echo
```

Browser me kholo: `https://gmb-demo.duckdns.org/` → Dashboard dikhna chahiye.
Phir **Settings → Add demo client** se demo data banao.

---

## PART C — Safety settings (public demo ke liye)

1. **Settings me dry-run ON rakho** jab tak GBP API approval na mile. (Approval ke baad hi OFF karna.)
2. OAuth callback: jab GBP approval mil jaye, Google Cloud console me redirect URI update karna hoga: `https://gmb-demo.duckdns.org/api/auth/callback` — tabhi live connect chalega. Demo ke liye iski zaroorat nahi.
3. Tokens (`tokens/` folder) aur database (`gmb_automation.db`) isi server ki disk pe rahenge. Agar ye shared/dost ka VPS hai to yaad rakho: root user technically ye files padh sakta hai — real client connect karne se pehle ye risk samajh lo.

## PART D — Rollback (kuch gadbad ho to, 1 minute)

```bash
sudo systemctl stop gmb-automation
sudo systemctl disable gmb-automation
sudo rm /etc/nginx/sites-enabled/gmb-automation
sudo nginx -t && sudo systemctl reload nginx
```

Bas — GMB tool band, baaki sab kuch jaisa tha waisa hi chalega. Koi existing site, service ya database isse affect nahi hoti.

## PART E — PythonAnywhere se farq

VPS move ke baad PythonAnywhere wali site ki zaroorat nahi rahegi:
- Monthly "Run until" login ka jhanjhat khatam
- Scheduler 24/7 chalega (free plan pe worker recycle hota tha)
- Google calls pe proxy whitelist ka issue nahi

PythonAnywhere site tab band karna jab VPS wali public URL verify ho jaye.
