"""Reports compiler (PDF Section 9).

compile_report -> markdown + HTML file.
RULE: sirf real data — API ya manual entry. Missing values '— (no data)'.
Har number ke saath source label (API / manual / tracker).

The HTML file is rendered as real formatted HTML (headings, lists, bold
labels, source tags) — never the raw Markdown source. Earlier versions
escaped the Markdown text into a <pre>, so the opened report showed
literal '#', '**' and '##' characters.
"""
import html
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REPORTS_DIR = BASE_DIR / "reports"
REPORTS_DIR.mkdir(exist_ok=True)


def _v(value, source=""):
    """Value + source label. Empty value -> '— (no data)' with no source."""
    if value in (None, "", []):
        return "— (no data)", ""
    return f"{value}", (f"[{source}]" if source else "")


def compile_report(client: dict, period_start: str, period_end: str,
                   perf: dict, activity: dict, seo: dict,
                   next_plan: dict, sources: dict) -> tuple[str, str]:
    """Returns (markdown, html). perf/activity/seo/next_plan me sirf real numbers."""
    bname = client.get("business_name") or client.get("name", "")
    generated = datetime.now().strftime('%Y-%m-%d %H:%M')

    # Structured sections — one source of truth for both the Markdown
    # text and the formatted HTML. Each row: (label, value, source-key).
    sections = [
        ("1. Profile Performance", [
            ("Profile views (impressions)", perf.get("impressions"), "impressions"),
            ("Search views", perf.get("search_views"), "search_views"),
            ("Maps views", perf.get("maps_views"), "maps_views"),
            ("Website clicks", perf.get("website_clicks"), "website_clicks"),
            ("Calls", perf.get("calls"), "calls"),
            ("Direction requests", perf.get("directions"), "directions"),
        ]),
        ("2. GMB Activity (is period me)", [
            ("Posts published", activity.get("posts_published"), "posts_published"),
            ("Graphics created", activity.get("graphics_created"), "graphics_created"),
            ("Images uploaded", activity.get("images_uploaded"), "images_uploaded"),
            ("Videos uploaded", activity.get("videos_uploaded"), "videos_uploaded"),
            ("Services added/optimized", activity.get("services_updated"), "services_updated"),
            ("Categories optimized", activity.get("categories_updated"), "categories_updated"),
            ("Reviews received", activity.get("reviews_received"), "reviews_received"),
            ("Reviews responded", activity.get("reviews_replied"), "reviews_replied"),
        ]),
        ("3. SEO Activity", [
            ("Keywords targeted", seo.get("keywords_targeted"), "keywords_targeted"),
            ("New keyword opportunities", seo.get("new_opportunities"), "new_opportunities"),
            ("Competitor observations", seo.get("competitor_notes"), "competitor_notes"),
        ]),
    ]
    changes = next_plan.get("changes", []) or []
    plan_rows = [
        ("Keywords to target", next_plan.get("keywords"), "keywords"),
        ("Services to promote", next_plan.get("services"), "services"),
        ("Content topics", next_plan.get("topics"), "topics"),
        ("Offers/promotions", next_plan.get("offers"), "offers"),
        ("Visual content needed", next_plan.get("visuals"), "visuals"),
        ("Profile optimization tasks", next_plan.get("optimizations"), "optimizations"),
    ]

    # ---- Markdown (kept as the plain-text return value) ----
    md = []
    md.append(f"# GMB Performance Report — {bname}")
    md.append(f"**Period:** {period_start} to {period_end}")
    md.append(f"**Generated:** {generated}")
    md.append("")
    for heading, rows in sections:
        md.append(f"## {heading}")
        for label, value, key in rows:
            val, srclbl = _v(value, (sources or {}).get(key, ""))
            md.append(f"- {label}: {val} {srclbl}".rstrip())
        md.append("")
    md.append("## 4. Key Changes")
    for line in changes or ["— (no data)"]:
        md.append(f"- {line}")
    md.append("")
    md.append("## 5. Next Period Plan")
    for label, value, key in plan_rows:
        val, srclbl = _v(value, (sources or {}).get(key, ""))
        md.append(f"- {label}: {val} {srclbl}".rstrip())
    markdown = "\n".join(md)

    # ---- HTML (real formatted markup, values escaped, sources as tags) ----
    def esc(s):
        return html.escape(str(s))

    h = []
    h.append(f"<h1>GMB Performance Report — {esc(bname)}</h1>")
    h.append(f"<p><strong>Period:</strong> {esc(period_start)} to {esc(period_end)}</p>")
    h.append(f"<p><strong>Generated:</strong> {esc(generated)}</p>")
    for heading, rows in sections:
        h.append(f"<h2>{esc(heading)}</h2>")
        h.append("<ul>")
        for label, value, key in rows:
            val, srclbl = _v(value, (sources or {}).get(key, ""))
            src_tag = f" <span class='src'>{esc(srclbl)}</span>" if srclbl else ""
            h.append(f"<li><strong>{esc(label)}:</strong> {esc(val)}{src_tag}</li>")
        h.append("</ul>")
    h.append("<h2>4. Key Changes</h2>")
    h.append("<ul>")
    for line in changes or ["— (no data)"]:
        h.append(f"<li>{esc(line)}</li>")
    h.append("</ul>")
    h.append("<h2>5. Next Period Plan</h2>")
    h.append("<ul>")
    for label, value, key in plan_rows:
        val, srclbl = _v(value, (sources or {}).get(key, ""))
        src_tag = f" <span class='src'>{esc(srclbl)}</span>" if srclbl else ""
        h.append(f"<li><strong>{esc(label)}:</strong> {esc(val)}{src_tag}</li>")
    h.append("</ul>")
    body = "\n".join(h)

    html_doc = f"""<!doctype html><html><head><meta charset="utf-8">
<title>GMB Report — {esc(bname)}</title>
<style>body{{font-family:system-ui,sans-serif;max-width:800px;margin:0 auto;padding:24px}}
.src{{color:#888;font-size:11px}}h1{{font-size:20px}}h2{{font-size:16px;margin-top:24px}}
li{{margin:4px 0}}</style></head>
<body>{body}</body></html>"""

    fname = f"report_{client.get('slug','client')}_{period_start}_{period_end}.html".replace("/", "-")
    path = REPORTS_DIR / fname
    path.write_text(html_doc, encoding="utf-8")
    return markdown, str(path)


def src(sources: dict, key: str) -> str:
    s = (sources or {}).get(key, "")
    return f"[{s}]" if s else ""
