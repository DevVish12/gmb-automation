> **Note (Dec 2026):** Ye guide dry-run lock se pehle likhi gayi thi. Isme jahan "dry-run OFF" karne ko kaha gaya hai, wo steps ab lagu nahi hote — dry-run ab locked ON hai; live publishing sirf Go Live checklist poora hone + code change se unlock hoti hai. Andar likhe quota figures bhi us samay ke hain.

# Brief for ChatGPT: Add Automatic CI/CD Pipeline to GMB Automation

## Task
Add a GitHub Actions CI/CD pipeline to my existing project so that every push to the `main` branch automatically deploys to my VPS, after my manual approval.

## Project context (verified facts)
- GitHub repo: `DevVish12/gmb-automation` (public, default branch `main`)
- Stack: Python Flask backend + React/Vite frontend
- Backend runs on the VPS with gunicorn on `127.0.0.1:5003`, served publicly at `https://gmb-demo.duckdns.org` via nginx + Let's Encrypt
- The repo already contains `frontend/dist/` (committed), so a frontend build is safe to run on deploy
- The app uses a local SQLite database file `gmb_automation.db` and a local `tokens/` folder. Both are gitignored and must never be overwritten or deleted by a deploy

## Server context (VPS, Hostinger KVM, Ubuntu 24.04)
- App directory: `/var/www/gmb-automation`
- Python virtualenv: `/var/www/gmb-automation/.venv`
- Systemd service: `gmb-automation` (restart only this service on deploy)
- Health check endpoint (local only): `http://127.0.0.1:5003/api/status` (must return HTTP 200)
- Deployment must happen over SSH using GitHub secrets (names only, values are added by me, never hardcode or invent any):
  - `VPS_HOST`
  - `VPS_USER`
  - `VPS_SSH_KEY`

## What to create
One file: `.github/workflows/deploy.yml`

Trigger: on push to branch `main`.

Job: `deploy`, runs on `ubuntu-latest`, with `environment: production` (this is required so GitHub's Required Reviewers approval gate applies before the deploy runs).

Deploy steps, in order, executed over SSH on the VPS:
1. `cd /var/www/gmb-automation`
2. Backup `gmb_automation.db` and the `tokens/` folder to `/tmp` (ignore errors if they do not exist yet)
3. `git pull origin main`
4. Install Python dependencies: `/var/www/gmb-automation/.venv/bin/pip install -r requirements.txt`
5. Build the frontend: `cd frontend && npm install && npm run build && cd ..`
6. Restart only the GMB service: `sudo systemctl restart gmb-automation`
7. Wait 5 seconds, then health check: `curl -sf http://127.0.0.1:5003/api/status` — if this fails, the workflow must fail

## Hard constraints (do not violate any of these)
- Restart ONLY the `gmb-automation` service. Never restart, stop, or touch any other service.
- Never touch these unrelated projects on the same VPS:
  - TerraWine: `/var/www/terrawine/`, PM2 apps `terrabackend` (port 5000) and `terradeploy` (port 9000), database `terawine`
  - Terra Stays + Sea Royal Palace stack: `/var/www/terrastays-stack/`, systemd service `terrastays-api` (port 5100), database `terra_stays`, its nginx file and SSL certificates
- Never modify nginx files, SSL certificates, or any other site's configuration
- Never commit, print, or invent any secret, key, password, or token value. Use only the secret names listed above
- The workflow must fail (not silently pass) if the health check fails

## One-time prerequisites I will handle separately (just list them in your answer, do not do them)
- Confirm `/var/www/gmb-automation` on the VPS is a git clone with origin `https://github.com/DevVish12/gmb-automation.git` (if it was copied, not cloned, `git pull` will fail)
- Create the 3 GitHub secrets listed above
- Create a GitHub environment named `production` with me as a Required Reviewer, so every deploy waits for my approval

## Definition of done
- The workflow file exists at `.github/workflows/deploy.yml` and passes GitHub's workflow validation
- A push to `main` triggers the workflow, it waits for my approval (production environment), and after approval it deploys and the health check returns 200
- Your answer lists: the exact file created, the 3 secrets I must add, and the one-time VPS check above
