"""AI-based GMB audit (PDF Section 1).

run_audit(profile: dict) -> findings list, har finding:
  {area, current_status, issue, action, priority}
Priority: High / Medium / Low. Pure function — API ke bina bhi chalti hai.

profile dict ke expected keys (API ya manual entry se):
  name, description, primary_category, secondary_categories (list),
  services (list), phone, website, hours_set (bool), photos_count,
  videos_count, posts_last_30d (int), review_count, rating (float),
  unanswered_reviews (int), city, nap_name, nap_address, nap_phone,
  website_name, website_phone (website par dikhne wala naam/phone),
  target_keywords (list — tracked keywords), replied_reviews (int),
  duplicate_replies (int), competitor_ratings (list[float]),
  competitor_review_counts (list[int]), competitor_posting_per_month (list[float])
"""
import re
from datetime import datetime

PRIORITY_ORDER = {"High": 0, "Medium": 1, "Low": 2}


def _f(area, current_status, issue, action, priority):
    return {
        "area": area,
        "current_status": current_status,
        "issue": issue,
        "action": action,
        "priority": priority,
    }


def run_audit(p: dict) -> dict:
    p = p or {}
    findings = []

    def val(k, default="—"):
        v = p.get(k, default)
        return default if v in (None, "") else v

    # 1. Business name
    if not p.get("name"):
        findings.append(_f("Profile Completeness", "Business name missing",
                           "Profile ka naam set nahi hai — search me dikhega hi nahi.",
                           "Google Business Profile me sahi business name add karo.", "High"))

    # 2. Description
    desc = (p.get("description") or "").strip()
    if not desc:
        findings.append(_f("Business Description", "Description missing",
                           "Description khaali hai — keywords aur trust signals ka loss.",
                           "150-750 characters ki customer-focused description likho: kya karte ho, "
                           "kiske liye, kaunsa area, differentiators.", "High"))
    elif len(desc) < 120:
        findings.append(_f("Business Description", f"Bahut chhoti ({len(desc)} chars)",
                           "Description me services/keywords/location cover nahi hue.",
                           "Description ko 200+ characters tak badhao, keywords naturally daalo.", "Medium"))

    # 3. Primary category
    if not p.get("primary_category"):
        findings.append(_f("Categories", "Primary category missing",
                           "Primary category ranking ka sabse bada factor hai.",
                           "Core business ko represent karne wali sabse relevant primary category select karo.", "High"))

    # 4. Secondary categories
    secs = p.get("secondary_categories") or []
    if len(secs) < 2:
        findings.append(_f("Categories", f"Sirf {len(secs)} secondary categories",
                           "Genuine services ke liye secondary categories missing.",
                           "Offer ki hui har genuine service ke liye relevant secondary categories add karo "
                           "(keyword ke liye irrelevant category kabhi mat daalo).", "Medium"))

    # 5. Services
    services = p.get("services") or []
    if not services:
        findings.append(_f("Services", "Services section khaali",
                           "Services section se service+location keywords ka mauka miss ho raha hai.",
                           "Saari genuine services add karo, har ek par useful description + natural keywords.", "High"))
    elif len(services) < 5:
        findings.append(_f("Services", f"Sirf {len(services)} services listed",
                           "Competitors zyada services list kar rahe honge.",
                           "Missing genuine services identify karke add karo.", "Medium"))

    # 6. Phone / website
    if not p.get("phone"):
        findings.append(_f("Contact Info", "Phone number missing",
                           "Call button kaam nahi karega — direct lead loss.",
                           "Verified business phone number add karo.", "High"))
    if not p.get("website"):
        findings.append(_f("Contact Info", "Website link missing",
                           "Website clicks track nahi honge, credibility kam.",
                           "Business website ka sahi URL add karo.", "Medium"))

    # 7. Hours
    if not p.get("hours_set"):
        findings.append(_f("Profile Completeness", "Business hours set nahi",
                           "'Hours may differ' jaisa dikhega — customers hesitate karenge.",
                           "Regular hours + special/holiday hours set karo.", "Medium"))

    # 8. Photos / videos
    photos = int(p.get("photos_count") or 0)
    if photos < 10:
        findings.append(_f("Photos & Videos", f"Sirf {photos} photos",
                           "Kam photos = kam trust, kam engagement.",
                           f"Exterior, interior, team, work/process ki {max(10 - photos, 0)}+ real photos upload karo. "
                           "Stock/irrelevant photos avoid karo.", "Medium"))
    if int(p.get("videos_count") or 0) == 0:
        findings.append(_f("Photos & Videos", "Koi video nahi",
                           "Short videos profile ko active aur authentic dikhate hain.",
                           "30-60 sec ki service/process video upload karo.", "Low"))

    # 9. Posts recency
    posts = int(p.get("posts_last_30d") or 0)
    if posts == 0:
        findings.append(_f("Posts", "Pichhle 30 din me 0 posts",
                           "Profile inactive lag raha hai Google ko.",
                           "Content calendar ke hisaab se hafte me 2 posts shuru karo.", "Medium"))

    # 10. Reviews
    rc = int(p.get("review_count") or 0)
    rating = float(p.get("rating") or 0)
    if rc < 10:
        findings.append(_f("Reviews", f"Sirf {rc} reviews",
                           "Kam reviews = kam social proof, kam local ranking.",
                           "Har happy customer se review request ka process banao.", "High"))
    if rating and rating < 4.0:
        findings.append(_f("Reviews", f"Rating {rating} (< 4.0)",
                           "Low rating click-through aur ranking dono girata hai.",
                           "Negative reviews ka pattern nikalo, service issue fix karo, phir naye reviews lao.", "High"))
    unans = int(p.get("unanswered_reviews") or 0)
    if unans > 0:
        findings.append(_f("Reviews", f"{unans} reviews ka jawab nahi diya",
                           "Unanswered reviews customer experience kharab dikhate hain.",
                           "Saare pending reviews ka personalized jawab do (Reviews page se).", "Medium"))

    # 11. NAP consistency
    nap_bits = [p.get("nap_name"), p.get("nap_address"), p.get("nap_phone")]
    if any(not b for b in nap_bits):
        findings.append(_f("NAP Consistency", "Website/profile NAP verify nahi hua",
                           "Name/Address/Phone website se match nahi kar raha ho sakta hai.",
                           "Website, profile aur directories par NAP bilkul identical rakho.", "Medium"))

    # 12. Location relevance
    if not p.get("city"):
        findings.append(_f("Local Relevance", "Service city/area define nahi",
                           "Location keywords map nahi ho payenge.",
                           "Service areas clearly define karo.", "Low"))

    # 13. Keyword usage (PDF Section 1: "Existing keyword usage")
    # Target keywords description/services me naturally use ho rahe hain ya nahi?
    def _norm_text(s):
        return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()

    target_kws = [k for k in (p.get("target_keywords") or [])
                  if isinstance(k, str) and k.strip()]
    if target_kws:
        # Keyword "used" mana jata hai jab uske saare words (2+ letters)
        # description/services me aayein — exact phrase adjacent hona
        # zaroori nahi (natural language me words alag bhi ho sakte hain).
        hay_words = set(_norm_text(desc + " " + " ".join(services)).split())
        used = []
        for k in target_kws:
            kwords = [w for w in _norm_text(k).split() if len(w) > 2]
            if kwords and all(w in hay_words for w in kwords):
                used.append(k)
        if not used:
            findings.append(_f("Keyword Usage", f"0/{len(target_kws)} target keywords profile me use hue",
                               "Tracked keywords description ya services me kahin nahi aaye — "
                               "keyword mapping ka fayda nahi mil raha.",
                               "Description aur service descriptions me target keywords naturally daalo "
                               "(stuffing nahi — ek keyword ek jagah kaafi hai).", "High"))
        elif len(used) < len(target_kws) / 2:
            findings.append(_f("Keyword Usage", f"Sirf {len(used)}/{len(target_kws)} keywords use hue",
                               "Aadhe se kam target keywords profile text me hain.",
                               "Missing keywords ko relevant service/description me naturally add karo.", "Medium"))

    # 14. Review response quality (PDF Section 1 + 2.5: replies personalized
    # hone chahiye, ek jaisa jawab baar-baar nahi). replied_reviews /
    # duplicate_replies sirf tab set hote hain jab local reviews data ho.
    replied = p.get("replied_reviews")
    dupes = int(p.get("duplicate_replies") or 0)
    if dupes > 0:
        findings.append(_f("Review Response Quality", f"{dupes} duplicate replies",
                           "Ek jaisa jawab baar-baar use ho raha hai — Google repetitive "
                           "replies ko pasand nahi karta.",
                           "Har review ka personalized jawab likho — reviewer ka naam + "
                           "unki baat ka specific jawab.", "Medium"))
    if replied is not None and rc > 0 and replied / rc < 0.8:
        findings.append(_f("Review Response Quality", f"Sirf {replied}/{rc} reviews ke jawab diye",
                           "20% se zyada reviews bina jawab ke hain — customer experience "
                           "aur trust dono girte hain.",
                           "Pending reviews ka personalized jawab do (Reviews page se).", "Medium"))

    # 15. Website/profile consistency (PDF Section 1: NAP ke aage — website
    # par dikhne wala naam/phone profile se match karna chahiye).
    def _norm_cmp(s):
        return re.sub(r"[^a-z0-9]+", "", (s or "").lower())

    wname = (p.get("website_name") or "").strip()
    if wname and p.get("name") and _norm_cmp(wname) != _norm_cmp(p.get("name")):
        findings.append(_f("Website Consistency", "Website par business name alag hai",
                           f"Website par '{wname}' dikhta hai, profile par '{p.get('name')}' — "
                           "mismatch trust aur NAP consistency kharab karta hai.",
                           "Website aur profile par business name bilkul ek jaisa rakho.", "Medium"))
    wphone = re.sub(r"\D", "", p.get("website_phone") or "")
    phone_digits = re.sub(r"\D", "", p.get("phone") or "")
    if wphone and phone_digits and wphone[-10:] != phone_digits[-10:]:
        findings.append(_f("Website Consistency", "Website par phone number alag hai",
                           "Website aur profile par alag phone numbers hain — calls aur "
                           "trust dono ka loss.",
                           "Dono jagah ek hi verified phone number rakho.", "Medium"))

    # 16. Competitor comparison (PDF Section 1, page 2: rating, review count,
    # posting frequency me competitors se tulna).
    def _num_list(key, cast):
        out = []
        for x in (p.get(key) or []):
            try:
                out.append(cast(x))
            except Exception:
                pass
        return out

    comp_ratings = _num_list("competitor_ratings", float)
    comp_counts = _num_list("competitor_review_counts", int)
    comp_posting = _num_list("competitor_posting_per_month", float)
    if comp_ratings and rating and max(comp_ratings) > rating + 0.3:
        findings.append(_f("Competitor Comparison", f"Competitor rating {max(comp_ratings)} > tumhari {rating}",
                           "Paas ke competitors ki rating tumse zyada hai — search me wahi upar dikhenge.",
                           "Low-rating reviews ka pattern nikalo, service fix karo, naye reviews lao.", "Medium"))
    if comp_counts and rc > 0 and max(comp_counts) > rc * 1.5:
        findings.append(_f("Competitor Comparison", f"Competitor ke paas {max(comp_counts)} reviews, tumhare paas {rc}",
                           "Competitors ke paas 1.5x se zyada reviews hain — social proof me peeche ho.",
                           "Har happy customer se review request ka process banao.", "Medium"))
    if comp_posting and max(comp_posting) > posts:
        findings.append(_f("Competitor Comparison",
                           f"Competitors ~{max(comp_posting):.0f}/month post kar rahe, tum {posts}/month",
                           "Competitors profile ko tumse zyada active rakh rahe hain.",
                           "Content calendar ke hisaab se hafte me 2 posts shuru karo.", "Low"))

    findings.sort(key=lambda f: PRIORITY_ORDER[f["priority"]])
    score = _score(findings)
    return {
        "score": score,
        "grade": _grade(score),
        "total": len(findings),
        "high": sum(1 for f in findings if f["priority"] == "High"),
        "medium": sum(1 for f in findings if f["priority"] == "Medium"),
        "low": sum(1 for f in findings if f["priority"] == "Low"),
        "findings": findings,
        "audited_at": datetime.now().isoformat(timespec="seconds"),
    }


def _score(findings) -> int:
    s = 100
    for f in findings:
        s -= {"High": 12, "Medium": 6, "Low": 3}[f["priority"]]
    return max(0, s)


def _grade(score: int) -> str:
    if score >= 85:
        return "A — Strong"
    if score >= 70:
        return "B — Good"
    if score >= 50:
        return "C — Needs work"
    return "D — Critical gaps"


def profile_from_api_location(loc: dict) -> dict:
    """Business Information API ke location dict ko audit profile dict me badlo."""
    cats = (loc.get("categories") or {})
    services = loc.get("serviceItems") or []
    profile = loc.get("profile") or {}
    phones = loc.get("phoneNumbers") or {}
    return {
        "name": loc.get("title"),
        "description": profile.get("description"),
        "primary_category": (cats.get("primaryCategory") or {}).get("displayName"),
        "secondary_categories": [
            c.get("displayName") for c in (cats.get("additionalCategories") or [])
        ],
        "services": [s.get("displayName") for s in services if isinstance(s, dict)],
        "phone": (phones.get("primaryPhone") if isinstance(phones, dict) else None),
        "website": (loc.get("websiteUri") or None),
        "hours_set": bool(loc.get("regularHours")),
        "city": ((loc.get("address") or {}).get("locality")),
    }
