import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { AuditResult, Client } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, ConnDot, EmptyState, Loading, Modal, PageHeader } from '../components/shared'

const FIELDS: [string, string, string][] = [
  ['name', 'Business name', 'text'],
  ['description', 'Business description', 'textarea'],
  ['primary_category', 'Primary category', 'text'],
  ['secondary_categories', 'Secondary categories (comma separated)', 'text'],
  ['phone', 'Phone', 'text'],
  ['website', 'Website', 'text'],
  ['city', 'City', 'text'],
  ['services', 'Services (comma separated)', 'text'],
  ['photos_count', 'Photos on profile', 'number'],
  ['videos_count', 'Videos on profile', 'number'],
  ['posts_last_30d', 'Posts in last 30 days', 'number'],
  ['review_count', 'Total reviews', 'number'],
  ['rating', 'Average rating (0–5)', 'number'],
  ['unanswered_reviews', 'Unanswered reviews', 'number'],
  ['hours_set', 'Opening hours set', 'checkbox'],
  ['nap_name', 'Name matches everywhere (NAP)', 'checkbox'],
  ['nap_address', 'Address matches everywhere (NAP)', 'checkbox'],
  ['nap_phone', 'Phone matches everywhere (NAP)', 'checkbox'],
  ['website_name', 'Business name as shown on the website', 'text'],
  ['website_phone', 'Phone number as shown on the website', 'text'],
]

/**
 * The 14 health checks behind the score — the finding areas `gmb/audit.py`
 * can report on. A check passes when the audit found nothing in that
 * area; a failed check lists how many findings it has. Display only,
 * derived from the existing audit result — no new backend needed.
 */
const HEALTH_CHECKS: { area: string; label: string }[] = [
  { area: 'Profile Completeness', label: 'Profile completeness (name, hours)' },
  { area: 'Business Description', label: 'Business description' },
  { area: 'Categories', label: 'Categories (primary + secondary)' },
  { area: 'Services', label: 'Services listed' },
  { area: 'Contact Info', label: 'Contact info (phone, website)' },
  { area: 'Photos & Videos', label: 'Photos & videos' },
  { area: 'Posts', label: 'Recent posts (last 30 days)' },
  { area: 'Reviews', label: 'Reviews (count, rating, replies)' },
  { area: 'NAP Consistency', label: 'NAP consistency' },
  { area: 'Local Relevance', label: 'Local relevance (service city)' },
  { area: 'Keyword Usage', label: 'Target keywords used in profile' },
  { area: 'Review Response Quality', label: 'Review reply quality (personalized, not repeated)' },
  { area: 'Website Consistency', label: 'Website name/phone matches profile' },
  { area: 'Competitor Comparison', label: 'Competitor comparison (rating, reviews, posting)' },
]

/* OpenGMB status tones (tokens.ts): good / warn / bad pairs. Literals (not
   var()) because SVG fill/stroke presentation attributes cannot resolve
   CSS variables. */
function scoreColor(score: number): { bg: string; fg: string } {
  if (score >= 75) return { bg: '#e8f6ee', fg: '#166534' }
  if (score >= 50) return { bg: '#fff6db', fg: '#8a5a00' }
  return { bg: '#fdeeed', fg: '#b42318' }
}

/** SVG health-score ring (OpenGMB-style): score as a progress arc. */
function HealthRing({ score }: { score: number }) {
  const colors = scoreColor(score)
  const r = 34
  const circ = 2 * Math.PI * r
  const filled = (Math.max(0, Math.min(100, score)) / 100) * circ
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`Health score ${score} out of 100`}>
      <circle cx="42" cy="42" r={r} fill={colors.bg} stroke="#e6e4e1" strokeWidth="7" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke={colors.fg}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        transform="rotate(-90 42 42)"
      />
      <text x="42" y="40" textAnchor="middle" fontSize="20" fontWeight="700" fill={colors.fg}>
        {score}
      </text>
      <text x="42" y="55" textAnchor="middle" fontSize="10" fontWeight="600" fill="#5c5f66">
        / 100
      </text>
    </svg>
  )
}

export default function Audit() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [client, setClient] = useState<Client | null>(null)
  const [result, setResult] = useState<AuditResult | null>(null)
  // Tracker me "Audit run" logged hai par stored audit result nahi —
  // data disagreement; page khaali "No audit yet" ki jagah ye batata hai.
  const [auditRunLogged, setAuditRunLogged] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<Record<string, string | boolean>>({})
  const [running, setRunning] = useState(false)
  // Stale-response guard: client badalte hi purani request ka jawab aaye
  // to use ignore karo — warna purane client ka naam + connection state
  // naye client ke card par dikhta tha. Har load purana client bhi clear
  // karta hai, taaki stale card ek pal ke liye bhi na dikhe.
  const reqId = useRef(0)

  const load = useCallback(() => {
    if (!slug) return
    const my = ++reqId.current
    setErr('')
    setOk('')
    setResult(null)
    setClient(null)
    setAuditRunLogged('')
    apiClient
      .getClient(slug)
      .then((c) => {
        if (reqId.current === my) setClient(c.client ?? null)
      })
      .catch((e) => {
        if (reqId.current === my) setErr(e instanceof Error ? e.message : 'Could not load client')
      })
    apiClient
      .getAudit(slug)
      .then((a) => {
        if (reqId.current !== my) return
        setResult(a.result)
        if (!a.result && a.audit_run_logged) {
          const when = a.audit_run_logged_at ? ` (${a.audit_run_logged_at})` : ''
          setAuditRunLogged(
            `Tracker shows an audit was run for this client${when} — "${a.audit_run_logged_text || 'Audit run'}" — but no stored audit result was found. Re-run the audit to restore it.`,
          )
        }
      })
      .catch((e) => {
        if (reqId.current === my) setErr(e instanceof Error ? e.message : 'Could not load audit')
      })
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const runManual = async () => {
    setErr('')
    setOk('')
    setRunning(true)
    try {
      const body: Record<string, unknown> = { mode: 'manual' }
      FIELDS.forEach(([k, , t]) => {
        body[k] = t === 'checkbox' ? !!form[k] : form[k] || ''
      })
      const d = await apiClient.runAudit(slug, body)
      setResult(d.result)
      setShowForm(false)
      setOk('Audit complete.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Audit failed')
    }
    setRunning(false)
  }

  const runApi = async () => {
    setErr('')
    setOk('')
    setRunning(true)
    try {
      const d = await apiClient.runAudit(slug, { mode: 'api' })
      setResult(d.result)
      setShowForm(false)
      setOk('Audit complete — data pulled live from Google.')
    } catch (e) {
      // Live pull fail ho to modal band karo — error notice + stored manual
      // audit neeche turant dikhe, modal ke peeche chhupa na rahe.
      setErr(e instanceof Error ? e.message : 'Audit failed')
      setShowForm(false)
    }
    setRunning(false)
  }

  const push = async () => {
    setErr('')
    setOk('')
    try {
      const d = await apiClient.pushAudit(slug)
      setOk(`${d.pushed} High/Medium findings pushed to the Activity Tracker.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Push failed')
    }
  }

  if (clientsLoading && !clientsError) return <Loading />
  if (clientsError)
    return (
      <>
        <PageHeader title="Profile Audit" />
        <Alert kind="error">{clientsError}</Alert>
      </>
    )
  if (!clients.length)
    return (
      <>
        <PageHeader title="Profile Audit" />
        <EmptyState
          title="No clients yet"
          text="Add your first client to start using this page."
          action={
            <Link to="/clients" className="btn primary">
              Add client →
            </Link>
          }
        />
      </>
    )

  const groups = result
    ? ['High', 'Medium', 'Low'].map((p) => ({
        p,
        items: (result.findings || []).filter((f) => f.priority === p),
      }))
    : []

  return (
    <>
      <PageHeader
        title="Profile Audit"
        subtitle="A complete health check of the Google Business Profile — what’s fine, what’s broken, and exactly what to fix, in priority order."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <strong>{client?.business_name || client?.name}</strong> <ConnDot connected={client?.connected} />
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button className="btn primary" onClick={() => setShowForm(true)}>
              Run audit
            </button>
            {result && (
              <button className="btn" onClick={push}>
                Push findings to tracker
              </button>
            )}
          </div>
        </div>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
          Fill the profile details manually, or — if the client is Google-connected — pull everything live from Google with one click.
        </p>
      </div>

      {!result ? (
        <>
          {auditRunLogged && (
            <Alert kind="error">
              {auditRunLogged}
              <div style={{ marginTop: 8 }}>
                <button className="btn primary" onClick={() => setShowForm(true)}>
                  Run audit again
                </button>
              </div>
            </Alert>
          )}
          <EmptyState
            title="No audit yet"
            text="Run an audit to see the profile's health score and prioritized fixes."
            action={
              <button className="btn primary" onClick={() => setShowForm(true)}>
                Run audit
              </button>
            }
          />
        </>
      ) : (
        <>
          <div className="card">
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              <HealthRing score={result.score} />
              <div>
                <h3 style={{ margin: '0 0 4px' }}>
                  Grade: {result.grade}{' '}
                  <span className="muted" style={{ fontWeight: 400 }}>
                    · source: {result.source || result.findings?.[0]?.source || 'manual entry'}
                  </span>
                </h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Badge value={`${result.high} High`} tone="red" />
                  <Badge value={`${result.medium} Medium`} tone="amber" />
                  <Badge value={`${result.low} Low`} tone="slate" />
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <h3>
              Health checks{' '}
              <span className="sub">
                {HEALTH_CHECKS.filter((c) => !(result.findings || []).some((f) => f.area === c.area)).length} of{' '}
                {HEALTH_CHECKS.length} passing
              </span>
            </h3>
            {HEALTH_CHECKS.map((c) => {
              const fails = (result.findings || []).filter((f) => f.area === c.area)
              const passed = fails.length === 0
              return (
                <div
                  key={c.area}
                  style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    padding: '7px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span aria-hidden="true" style={{ color: passed ? '#166534' : '#b42318', fontWeight: 700 }}>
                    {passed ? '✓' : '✕'}
                  </span>
                  <span style={{ fontSize: 13.5 }}>{c.label}</span>
                  <span style={{ marginLeft: 'auto' }}>
                    {passed ? (
                      <Badge value="Pass" tone="green" />
                    ) : (
                      <Badge
                        value={`${fails.length} issue${fails.length > 1 ? 's' : ''} · ${fails[0].priority}`}
                        tone={fails[0].priority === 'High' ? 'red' : fails[0].priority === 'Medium' ? 'amber' : 'slate'}
                      />
                    )}
                  </span>
                </div>
              )
            })}
          </div>

          {groups.map(
            (g) =>
              g.items.length > 0 && (
                <div className="card" key={g.p}>
                  <h3>
                    {g.p} priority{' '}
                    <span className="sub">
                      {g.items.length} item{g.items.length > 1 ? 's' : ''}
                    </span>
                  </h3>
                  {g.items.map((f, i) => (
                    <div className="finding" key={i}>
                      <div className="f-head">
                        <Badge value={f.priority} />
                        <strong>{f.area}</strong>
                      </div>
                      <div className="f-body">
                        <div>
                          <span className="lbl">Now — </span>
                          {f.current_status}
                        </div>
                        <div>
                          <span className="lbl">Issue — </span>
                          {f.issue}
                        </div>
                        <div>
                          <span className="lbl">Fix — </span>
                          {f.action}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ),
          )}
        </>
      )}

      {showForm && (
        <Modal title="Run profile audit" onClose={() => setShowForm(false)} wide>
          {!!client?.connected && !!client?.location_id && (
            <div style={{ marginBottom: 14 }}>
              <button className="btn success" disabled={running} onClick={runApi}>
                {running ? 'Pulling…' : 'Pull live data from Google'}
              </button>
              <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 0' }}>
                Uses the connected Google account — no typing needed.
              </p>
              <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '14px 0' }} />
              <p className="muted" style={{ fontSize: 13 }}>
                <strong>Or</strong> fill manually:
              </p>
            </div>
          )}
          <div className="form-grid">
            {FIELDS.map(([k, label, t]) => (
              <div className={`field ${t === 'textarea' ? 'full' : ''}`} key={k}>
                {t === 'checkbox' ? (
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={!!form[k]}
                      onChange={(e) => setForm({ ...form, [k]: e.target.checked })}
                    />
                    {label}
                  </label>
                ) : (
                  <>
                    <label>{label}</label>
                    {t === 'textarea' ? (
                      <textarea
                        value={(form[k] as string) || ''}
                        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                      />
                    ) : (
                      <input
                        type={t}
                        value={(form[k] as string) || ''}
                        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                      />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={running} onClick={runManual}>
              {running ? 'Running…' : 'Run audit'}
            </button>
            <button className="btn" onClick={() => setShowForm(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
