> **Note (Dec 2026):** Ye guide dry-run lock se pehle likhi gayi thi. Isme jahan "dry-run OFF" karne ko kaha gaya hai, wo steps ab lagu nahi hote — dry-run ab locked ON hai; live publishing sirf Go Live checklist poora hone + code change se unlock hoti hai. Andar likhe quota figures bhi us samay ke hain.

# GMB Tool — Live Client + Live Work: Step-by-Step Guide

**Live site:** https://gmb-demo.duckdns.org/
**Server:** Hostinger VPS KVM 3 (72.61.224.196) — app port 5003, systemd `gmb-automation`
**Golden rule:** Pehle EK client pe live test karo, verify karo, TABHI baaki clients pe chalao.

---

## Phase 0 — Taiyaari (ek baar, tumhare side)

1. Site kholo: https://gmb-demo.duckdns.org/ — Dashboard dikhna chahiye.
2. Dry-run **ON aur locked** hai (Settings se OFF nahi hota — lock sirf code change se hat-ta hai, Google approval ke baad). Tab tak tool manual mode me kaam karta hai.
3. Demo client "Sharma Dental Clinic" alag entry hai — real client se takrayega nahi. Real client aane par chaaho to Settings → Reset demo data se demo hata sakte ho (saaf-suthra rakhne ke liye).
4. Google Cloud project ready rakho: `gmb-automation-516616` (4 APIs already enabled).

---

## Phase 1 — Client se chahiye (client ka kaam, 5 minute)

1. Client ko ye message bhejo:
   > business.google.com kholo → apni listing select karo → Settings → Managers → Add → mera email `vishalrajput15817@gmail.com` daalo → role **Manager** → Invite bhejo
2. Tumhare email pe invite aayega → **Accept** karo.
3. Check karo: business.google.com pe (usi email se) client ka business **dikhta** hai ya nahi.
   - Nahi dikhta → invite galat email pe gaya hai, dobara mangwao.
4. Client ka GBP **verified aur 60+ din purana** hona chahiye, aur uspe **live website** lagi honi chahiye — warna Google approval reject karega.

---

## Phase 2 — Google API approval (tumhara kaam, phir wait)

1. Form kholo: https://support.google.com/business/contact/api_default
2. Dropdown me **"Application for Basic API Access"** select karo.
3. Form me bharo:
   - **Project number** — Cloud Console → Dashboard → Project Info card (project ID nahi, NUMBER chahiye)
   - **Email** — wahi email jo client ke GBP pe Manager hai (Phase 1 wala)
4. Submit karo.
5. Wait karo — **kuch din se ~2 hafte** lagte hain.
6. Approval check karne ka tareeka: Cloud Console → APIs & Services → Quotas
   - **0 QPM** = abhi approve nahi hua
   - **300 QPM** = APPROVED — ab Phase 3 karo
7. Reject ho jaye to: Phase 1 dobara check karo (manager access? profile 60+ din? website?) — bina theek kiye dobara submit karne ka fayda nahi.

---

## Phase 3 — OAuth setup (approval ke BAAD, ek baar)

1. Cloud Console → APIs & Services → **Credentials** → Create Credentials → **OAuth client ID** → type: **Web application**
2. **Authorized redirect URI** me ye EXACT dalo (code se verified — koi aur path mat dalna):
   ```
   https://gmb-demo.duckdns.org/oauth/callback
   ```
   Galat URI = connect karte hi `redirect_uri_mismatch` error aayega.
3. OAuth consent screen pe scope hona chahiye:
   ```
   https://www.googleapis.com/auth/business.manage
   ```
4. Agar consent screen **Testing mode** me hai to: Audience/Test users me **client ka Google email** add karo — warna client connect hi nahi kar payega.
5. Client secrets **JSON download** karo.
6. JSON ko VPS pe safe jagah upload karo (scp/SFTP ya Hostinger File Manager se), jaise:
   ```
   /var/www/gmb-automation/oauth/client-secrets.json
   ```
7. **Kabhi mat karo:** JSON ko GitHub repo me mat daalo, kisi ko WhatsApp/email pe mat bhejo, demo ZIP me mat rakho. Ye file sirf server pe rahe.

---

## Phase 4 — Real client tool me add + connect karo

1. Tool me **Clients → Add client** → naam, category, city, phone, website bharo → Save.
2. Usi client me **OAuth secrets file path** daalo (Phase 3, step 6 wala path).
3. **Connect Google** dabao → client ke Google account se sign in karo → **Allow** karo.
   - Ye step client khud kare, ya screenshare pe tumhare saath kare — tumhara apna Google account use mat karo.
4. Connect ke baad client ke **account_id / location_id** bharo (pehli baar khaali honge).
5. Verify karo: Clients page pe us client ke saamne **Connected** dikhna chahiye.
   - Nahi dikha → redirect URI (Phase 3, step 2) aur test user (Phase 3, step 4) dobara check karo.

---

## Phase 5 — Pehla LIVE test (ek client, guided, screenshare pe)

1. **Audit** chalao (connected hai to API audit, warna manual audit).
2. **Keywords** add karo (2-4 kaafi hai test ke liye).
3. **Calendar generate** karo → 1-2 drafts queue me aayenge.
4. Ek draft ko **Approve** karo.
5. Ab safety settings check karo:
   - Client ka **auto_publish OFF** rakho (pehle test me scheduler se auto-publish mat karao)
   - **require_approval ON** rakho
6. Settings me **dry-run OFF** karo.
7. Approved post pe **Publish now** dabao.
8. **Verify karo:** business.google.com pe client ke GBP pe jaake dekho — post **sach me dikhni chahiye**.
   - Dikh gayi → LIVE WORKING ✅
   - Nahi dikhi → Settings → Logs/Activity dekho, error mujhe bhejo, dry-run wapas ON kar do.
9. **Review reply test:** ek review ka draft reply banao → Approve & Send → GBP pe verify karo.
10. **Performance test:** Reports me API se numbers aane chahiye (approval ke baad hi aayenge).

Sirf jab upar ke 3 test (post + reply + numbers) pass ho jayein, tabhi Phase 6 pe jao.

---

## Phase 6 — Roz ka live workflow (har client ke liye)

1. **Calendar generate** karo (mahine ka) → drafts queue me.
2. Drafts **edit → approve → schedule** karo.
3. Agar client ka **auto_publish ON** hai to scheduler har 15 minute me approved+scheduled posts auto-publish karega. OFF hai to **Publish now** se bhejo.
4. **Reviews:** scheduler har ghante naye reviews check karega → draft replies banao → approve → send.
5. **Media:** photo/video queue me daalo (public URL chahiye) → upload karo.
6. **Reports:** mahine ke end me report compile karo → client ko bhejo.

---

## Safety rules (hamesha yaad rakho)

1. **dry-run OFF sirf tab** jab approval + connect + pehla test verify ho chuka ho.
2. **Pehle 1 client, phir baaki** — kabhi sab clients pe ek saath live mat karo.
3. **Category/description change = HIGH RISK** — Google re-verification trigger ho sakta hai, hamesha explicit approval ke baad hi karo.
4. **1–2 star reviews** hamesha human review ke baad hi bhejo.
5. **Tokens/secrets kabhi share mat karo** — `tokens/` folder aur secrets JSON sirf server pe.
6. **Demo data real client se alag rakho** — demo client pe live test mat karo.
7. Agar kuch gadbad lage → Settings me **dry-run wapas ON** kar do, phir diagnose karo. Dry-run ON = Google pe kuch nahi jayega.

---

## Agar approval na mile to (backup plan)

Approval ke bina bhi client ka kaam rukega nahi — **semi-auto mode**:
- Tool me content banao → approve karo → business.google.com pe manually publish karo (2 minute ka kaam).
- Reviews ka reply tool me draft karo → GBP me manually bhejo.
- Reports me numbers manually bharo.
- Ye 100% legitimate hai, aur isi mode me tool ka 90% kaam aaj bhi chal raha hai.
