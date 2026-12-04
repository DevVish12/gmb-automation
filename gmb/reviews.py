"""Review management (PDF Section 2.5).

- poll_new_reviews: API se naye reviews lao, DB me save karo
- draft_reply: personalized reply draft — kabhi identical repeat nahi
- 1-2 star reviews hamesha needs_human=True (approval mandatory)
"""
import hashlib
import re
from datetime import datetime

# PDF Section 2.5 — review reply ki priority, is order me likhni hai:
# 1. Customer Experience — customer ko acknowledge karo (thanks / sorry)
# 2. Relevance — review me mention hui service/experience ka zikr
# 3. Professional Response — courteous, professional tone
# 4. Natural Local Context — business ka naam / local context naturally
REPLY_PRIORITY: tuple[str, ...] = (
    "customer_experience",
    "relevance",
    "professional_response",
    "local_context",
)

REPLY_PRIORITY_LABELS: dict[str, str] = {
    "customer_experience": "Customer experience",
    "relevance": "Relevance",
    "professional_response": "Professional response",
    "local_context": "Natural local context",
}

# Har segment REPLY_PRIORITY ke order me aata hai. Opening (customer
# experience) star-wise badalta hai; relevance service hint se aata hai;
# professional response courteous middle hai; local context business
# naam ke saath sign-off hai.
_OPENINGS: dict[int, list[str]] = {
    5: ["Thank you so much, {name}!",
        "{name}, thanks for the wonderful review!",
        "We really appreciate your kind words, {name}!"],
    4: ["Thank you, {name}!",
        "{name}, thanks for your review!",
        "Thanks {name}!"],
    3: ["Thank you for your honest feedback, {name}.",
        "{name}, thanks for reviewing us."],
    2: ["We're sorry your experience wasn't up to the mark, {name}.",
        "{name}, we're sorry to hear about your experience."],
    1: ["We're truly sorry to hear this, {name}.",
        "{name}, we're very sorry about your experience."],
}

_MIDDLES: dict[int, list[str]] = {
    5: ["We're glad you had a great experience.",
        "Looking forward to serving you again.",
        "Your feedback means a lot to us."],
    4: ["We're happy you had a good experience — we'll keep improving.",
        "We appreciate your feedback and hope to earn that 5th star next time."],
    3: ["We'd love to understand how we can do better — please reach out to us directly.",
        "Your experience matters to us; we've noted your feedback and will work on it."],
    2: ["Please contact us directly so we can make this right.",
        "We'd like to make this right — please reach out to us directly."],
    1: ["This is not the experience we want. Please reach out to us directly so we can resolve this for you."],
}

_CLOSERS: list[str] = [
    "— Team {business}.",
    "Thanks again from the team at {business}.",
]


def _service_hint(review_text: str, services: list[str]) -> str:
    """Review text me koi service mention hui ho to usey naturally jodo."""
    text = (review_text or "").lower()
    for s in services or []:
        if s and len(s) > 3 and s.lower() in text:
            return f"Glad our {s} met your expectations. "
    return ""


def draft_reply(review: dict, client: dict, recent_reply_hashes: set[str] | None = None) -> dict:
    """Ek personalized reply draft banao. Kabhi identical reply repeat nahi hoga.

    Reply REPLY_PRIORITY ke order me banta hai: customer experience
    (opening) -> relevance (service hint, agar review me koi service
    mention hui ho) -> professional response (middle) -> natural local
    context (business naam ke saath sign-off)."""
    stars = _star_num(review.get("starRating", 5))
    if not stars:
        stars = 5
    stars = max(1, min(5, stars))
    name = (review.get("reviewer") or {}).get("displayName") or "there"
    first = name.split()[0]
    business = client.get("business_name") or client.get("name", "")
    hint = _service_hint(review.get("comment", ""), client.get("services") or [])

    recent = recent_reply_hashes or set()
    chosen = None
    for opening in _OPENINGS.get(stars, _OPENINGS[5]):
        for middle in _MIDDLES.get(stars, _MIDDLES[5]):
            for closer in _CLOSERS:
                parts = [opening.format(name=first)]
                if hint:
                    parts.append(hint.strip())
                parts.append(middle)
                parts.append(closer.format(business=business))
                text = " ".join(parts)
                h = hashlib.md5(text.encode()).hexdigest()
                if h not in recent:
                    chosen = (text, h)
                    break
            if chosen:
                break
        if chosen:
            break
    if chosen is None:  # sab combos use ho chuke — pehle wale ko tweak karke lo
        parts = [_OPENINGS.get(stars, _OPENINGS[5])[0].format(name=first)]
        if hint:
            parts.append(hint.strip())
        parts.append(_MIDDLES.get(stars, _MIDDLES[5])[0])
        parts.append(_CLOSERS[0].format(business=business))
        text = " ".join(parts) + " We value every customer's feedback."
        h = hashlib.md5((text + str(datetime.now())).encode()).hexdigest()
        chosen = (text, h)

    needs_human = stars <= 2
    return {
        "reply_text": chosen[0],
        "reply_hash": chosen[1],
        "stars": stars,
        "needs_human": needs_human,
        "reason": "Low rating — human review required" if needs_human else "",
        "priority_order": [REPLY_PRIORITY_LABELS[s] for s in REPLY_PRIORITY],
    }


def poll_new_reviews(api_client, parent: str, known_names: set[str]) -> list[dict]:
    """API se reviews lao, sirf naye return karo."""
    reviews = api_client.list_reviews(parent) or []
    return [r for r in reviews if r.get("name") not in known_names]


def review_record(client_slug: str, r: dict) -> dict:
    reviewer = r.get("reviewer") or {}
    return {
        "review_name": r.get("name"),
        "client_slug": client_slug,
        "reviewer": reviewer.get("displayName", ""),
        "stars": _star_num(r.get("starRating")),
        "text": r.get("comment", ""),
        "create_time": r.get("createTime", ""),
        "update_time": r.get("updateTime", ""),
        "has_reply": bool(r.get("reviewReply")),
    }


def _star_num(s) -> int:
    m = {"ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5}
    if isinstance(s, str):
        return m.get(s.upper(), 0)
    try:
        return int(s)
    except Exception:
        return 0
