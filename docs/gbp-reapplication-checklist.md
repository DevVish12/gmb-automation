> **Note (Dec 2026):** Ye guide dry-run lock se pehle likhi gayi thi. Isme jahan "dry-run OFF" karne ko kaha gaya hai, wo steps ab lagu nahi hote — dry-run ab locked ON hai; live publishing sirf Go Live checklist poora hone + code change se unlock hoti hai. Andar likhe quota figures bhi us samay ke hain.

# GBP API Basic Access — Re-application Checklist

Prepared 2026-10-05 for the gmb-automation project.
First application rejected 2026-09-29: "We can't move forward with your application
for the GBP API at this time, as it doesn't meet our criteria."
Reviews / Posts / Media live integration is blocked until this is approved.

Sources: https://developers.google.com/my-business/content/prereqs#request-access
(GMB API prerequisites), https://developers.google.com/my-business/content/faq
(GBP API FAQ — reviews within 14 days), and
https://help.zapier.com/hc/en-us/articles/8496048935821-How-to-get-started-with-Google-Business-Profile-on-Zapier

## Hard eligibility — Google checks ALL of these before reading your answers

- [ ] A **verified** Business Profile (postcard/phone/video verification completed),
      **active 60+ days** — your own, or a client's you manage.
- [ ] The Google account you apply with is **owner or manager** on that GBP.
      A viewer or "communications manager" role does not count.
- [ ] The GBP has a **legitimate, live website** linked that clearly represents
      the business on the profile.
- [ ] The GBP is **fully complete** — hours, description, categories, photos,
      services. Incomplete profiles get auto-rejected.
- [ ] Apply from a **business email tied to your business domain** (not a
      personal Gmail if you can avoid it).
- [ ] **Advanced Protection Program is disabled** on the applying Google account.
- [ ] Your Google Cloud project exists; you will be asked for its project number.

## The fast-track route we already planned (client-manager path)

- [ ] Client adds **your** Google account (the exact one you will apply with) as
      **Manager** on their already-verified GBP.
- [ ] Wait until the invite is accepted and the role shows in the GBP dashboard.
- [ ] YOU (the agency) submit the request form with YOUR Cloud project number —
      the client does not submit.

## Common rejection traps

- Linking your **own portfolio/consultant landing page** instead of the client's
  actual site. Google checks: GBP says "JMD Menswear", website must be the
  menswear store's site, not a consultant page. Use the CLIENT's website in the
  form.
- Applying with an account that is not yet owner/manager (invitation still
  pending counts as not-owner).
- Incomplete profile fields — fill everything before submitting.
- Advanced Protection enabled on the account.

## What to write in the "why do you need access" answers

Keep it short and concrete:
1. Who you are: an agency/freelancer building a Google Business Profile
   management tool for your clients.
2. What it does: audit → keyword research → content calendar → **approval-gated**
   posting (nothing publishes without the client's explicit approval), review
   monitoring and reply drafts, media scheduling, competitor tracking, reporting.
3. Which APIs you will call: Business Information, Local Posts, Reviews, Media,
   Account Management, Notifications.
4. Data handling: you do not sell or share GBP data with third parties.
5. Which client profile(s) this serves — name the business and confirm your
   manager role.

## After approval (not before)

- Enable the GBP API set in the Cloud console (Google My Business API, My
  Business Account Management, Business Information, Notifications, Place
  Actions, Verifications, Lodging, Q&A).
- Create an OAuth 2.0 client ID; use `validateOnly` to test calls without
  modifying live data — there is no sandbox.
- Google reviews requests within ~14 days; re-check the form status page.
