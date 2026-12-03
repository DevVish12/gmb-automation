import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/**
 * Shell for the public legal pages (/privacy-policy, /terms). These pages
 * render without logging in, so they use their own minimal shell — not the
 * app Layout (which needs an operator) and no client data.
 */
export function PublicPage({
  title,
  updated,
  children,
}: {
  title: string
  updated: string
  children: ReactNode
}) {
  return (
    <div className="public-page">
      <header className="public-brand">
        <span className="logo-mark">G</span>
        <div>
          <strong>GMB Automation</strong>
          <span>Local SEO, on autopilot</span>
        </div>
      </header>
      <main className="card public-doc">
        <h2>{title}</h2>
        <p className="muted">Last updated: {updated}</p>
        {children}
      </main>
      <footer className="public-foot">
        <Link to="/login">← Back to sign in</Link>
        <span>Questions? Contact Vishal — vishalrajput15817@gmail.com</span>
      </footer>
    </div>
  )
}
