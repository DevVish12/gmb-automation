import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icons } from '../components/icons'

/**
 * Public landing / branding page — the root `/` for LOGGED-OUT visitors
 * (logged-in users still land on the Dashboard at `/`, see App.tsx).
 *
 * Design language borrowed from gmbbriefcase.com (dark hero #060606,
 * header #181D27, purple accent #7A5AF8, white primary CTA) — STYLE ONLY.
 * Every word here is our own tool's real content: no copied stats,
 * testimonials or pricing, no invented claims, no fake screenshots.
 */

const FEATURES = [
  {
    icon: Icons.audit,
    title: 'AI GMB Audit',
    text: 'Current status, issues found, recommended action, and a High / Medium / Low priority for every fix — the audit format from the workflow, not a vanity score.',
  },
  {
    icon: Icons.keywords,
    title: 'Keyword research',
    text: 'Nine keyword types with keyword mapping and search volume — DataForSEO when configured, or manual entry from Google Keyword Planner.',
  },
  {
    icon: Icons.calendar,
    title: 'Content calendar',
    text: 'A monthly calendar with a Week 1–4 mix across ten post types — offers, events, updates and more, no keyword stuffing.',
  },
  {
    icon: Icons.creatives,
    title: 'Creative briefs + 12-point QA',
    text: 'Every creative gets a written brief and a 12-point quality checklist. It passes only at 12/12.',
  },
  {
    icon: Icons.approvals,
    title: 'Approvals inbox',
    text: 'Every draft post and review reply waits for a human yes. Nothing goes out unapproved.',
  },
  {
    icon: Icons.reviews,
    title: 'Review management',
    text: 'Reply drafts for every review. 1–2 star reviews are held for human review, never auto-sent.',
  },
  {
    icon: Icons.reports,
    title: 'Performance reports',
    text: 'Profile views, calls, direction requests and more — 180 days of live data from Google once connected, plus manual reports.',
  },
  {
    icon: Icons.pipeline,
    title: 'Pipeline tracker',
    text: 'The 17-step automation pipeline, tracked stage by stage: Pending → In Progress → Ready for QA → Approved → Scheduled → Published → Verified.',
  },
]

const STEPS = [
  {
    title: 'Add your client',
    text: 'Name, business details, services. No Google account is needed to start planning.',
  },
  {
    title: 'Run the audit',
    text: "See what's missing, what to fix first, and what matters most — with a clear priority on every issue.",
  },
  {
    title: 'Plan & approve',
    text: 'Keywords, calendar, drafts and replies. You approve every post and every reply before it goes anywhere.',
  },
  {
    title: 'Publish',
    text: 'Dry-run mode is honest: nothing is published to Google until the live setup is complete. Until then, you publish the plan manually.',
  },
]

const FAQS = [
  {
    q: 'What is dry-run mode?',
    a: 'The tool prepares audits, drafts, calendars and reports, but does not publish anything to Google. Every page shows the dry-run banner honestly until the live setup is complete.',
  },
  {
    q: 'What does the business owner have to do?',
    a: 'Add the operator as Manager on their Google Business Profile (about 2 minutes), share business details, and approve posts. That is it — owners never log in to the tool.',
  },
  {
    q: 'What does it cost?',
    a: 'The trial is free and there is no card. The tool has no pricing plan; contact Vishal for setup.',
  },
  {
    q: 'Is my data shared with anyone?',
    a: "No. Data lives on the operator's own server. Only Google's Business Profile APIs — and DataForSEO, only if you configure it — ever receive data.",
  },
  {
    q: 'Can the owner try it with their own business?',
    a: 'The trial uses the demo business. Seeing a real business\u2019s own data in its own login needs a client portal, which is not built yet — the operator runs the tool for now.',
  },
]

export default function Landing() {
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-header-inner">
          <Link className="landing-logo" to="/">
            <span className="landing-logo-mark">G</span>
            GMB Automation
          </Link>
          <nav className="landing-nav">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#trial">Free trial</a>
            <a href="#faq">Help</a>
          </nav>
          <div className="landing-header-actions">
            <Link className="landing-signin" to="/login">
              Sign in
            </Link>
            <Link className="landing-cta-pill" to="/login?tab=register">
              Try free demo
            </Link>
          </div>
        </div>
      </header>

      <section className="landing-hero">
        <span className="landing-pill">For agencies &amp; consultants</span>
        <h1>Local SEO, on autopilot.</h1>
        <p>
          One tool for the whole Google Business Profile workflow — audit, keywords, posts,
          reviews and reports for your clients&apos; profiles. Built for consultants and
          agencies, not just one listing.
        </p>
        <div className="landing-hero-ctas">
          <Link className="landing-btn-white" to="/login?tab=register">
            Try the free demo
          </Link>
          <a className="landing-btn-outline" href="#how-it-works">
            See how it works
          </a>
        </div>
        <p className="landing-hero-note">Free trial · No card needed · Demo business included</p>
      </section>

      <section className="landing-section light" id="features">
        <div className="landing-wrap">
          <p className="landing-eyebrow">Everything in one place</p>
          <h2 className="landing-h2">Every step of the workflow, in one dashboard</h2>
          <p className="landing-sub">
            The tool follows the post-onboarding workflow end to end — from the first audit to
            the monthly report.
          </p>
          <div className="landing-features">
            {FEATURES.map((f) => (
              <div className="landing-feature" key={f.title}>
                <div className="landing-feature-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section dark" id="how-it-works">
        <div className="landing-wrap">
          <p className="landing-eyebrow">How it works</p>
          <h2 className="landing-h2">From first audit to published post</h2>
          <p className="landing-sub">
            Four steps. A human approves everything before it goes live.
          </p>
          <div className="landing-steps">
            {STEPS.map((s, i) => (
              <div className="landing-step" key={s.title}>
                <div className="landing-step-num">{i + 1}</div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          <p className="landing-dryrun">
            <strong>Honest about dry-run:</strong> the tool prepares everything, but nothing is
            published to Google until the live setup is complete — Google&apos;s OAuth
            verification and GBP Basic Access approval come first. Until then, you publish the
            plan manually.
          </p>
        </div>
      </section>

      <section className="landing-section grey" id="trial">
        <div className="landing-wrap">
          <p className="landing-eyebrow">Free trial</p>
          <h2 className="landing-h2">Try it free, with a real demo business</h2>
          <p className="landing-sub">
            Explore the demo business, Sharma Dental Clinic, Pune — audit score, keywords,
            calendar, draft posts, reviews and reports, all there to look around.
          </p>
          <div className="landing-trial-points">
            <div className="landing-trial-point">
              <strong>Full demo data</strong>
              Audit, keywords, calendar, drafts, reviews and reports — everything is explorable.
            </div>
            <div className="landing-trial-point">
              <strong>Two clicks in</strong>
              Create a free account, switch View to Demo, and look around. No setup, no card.
            </div>
            <div className="landing-trial-point">
              <strong>Nothing publishes</strong>
              Approving a draft in the demo publishes nothing to Google. It is a safe sandbox.
            </div>
          </div>
          <div className="landing-center">
            <Link className="landing-btn-purple" to="/login?tab=register">
              Create a free account
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-section light" id="faq">
        <div className="landing-wrap">
          <p className="landing-eyebrow">Questions, answered</p>
          <h2 className="landing-h2">Frequently asked questions</h2>
          <div className="landing-faq">
            {FAQS.map((f, i) => (
              <div className="landing-faq-item" key={f.q}>
                <button
                  type="button"
                  className="landing-faq-q"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  aria-expanded={openFaq === i}
                >
                  {f.q}
                  <span aria-hidden="true">{openFaq === i ? '−' : '+'}</span>
                </button>
                {openFaq === i && <div className="landing-faq-a">{f.a}</div>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section light">
        <div className="landing-wrap">
          <div className="landing-final">
            <h2>See GMB Automation in action.</h2>
            <p>
              Create a free account and explore the demo business — or write to us and we will
              walk you through the live setup.
            </p>
            <div className="landing-hero-ctas">
              <Link className="landing-btn-purple" to="/login?tab=register">
                Try the free demo
              </Link>
              <a className="landing-btn-outline" href="mailto:vishalrajput15817@gmail.com">
                Contact
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-brand">
            <Link className="landing-logo" to="/">
              <span className="landing-logo-mark">G</span>
              GMB Automation
            </Link>
            <p>Local SEO, on autopilot.</p>
            <p>
              Contact: <a href="mailto:vishalrajput15817@gmail.com">vishalrajput15817@gmail.com</a>
            </p>
          </div>
          <div className="landing-footer-links">
            <div className="landing-footer-col">
              <h4>Product</h4>
              <a href="#features">Features</a>
              <a href="#how-it-works">How it works</a>
              <a href="#trial">Free trial</a>
            </div>
            <div className="landing-footer-col">
              <h4>Tool</h4>
              <Link to="/login">Sign in</Link>
              <a href="#faq">Help</a>
              <Link to="/privacy-policy">Privacy Policy</Link>
              <Link to="/terms">Terms of Service</Link>
            </div>
          </div>
        </div>
        <div className="landing-footer-bottom">GMB Automation — Local SEO, on autopilot.</div>
      </footer>
    </div>
  )
}
