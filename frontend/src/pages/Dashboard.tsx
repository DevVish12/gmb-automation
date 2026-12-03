import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Activity, Client, StatusResponse } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { Alert, Badge, ConnDot, Loading, PageHeader, Stat } from '../components/shared'
import { Icons } from '../components/icons.tsx'

/**
 * Dashboard (Phase 3 Group A, TypeScript).
 *
 * Clients now come from the shared ClientContext (fetched once by the
 * shell) instead of a per-page /clients fetch. Status + recent activity
 * still come from the typed API client.
 *
 * "Needs attention" is built from data the API already returns — each
 * client's `pending` counts (posts / replies / media / QA from
 * tracker.pending_approvals) — no invented numbers. Items link to the
 * Approvals inbox, filtered to that client.
 */
export default function Dashboard() {
  const { clients, loading: clientsLoading } = useClientContext()
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [activity, setActivity] = useState<Activity[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    Promise.all([apiClient.getStatus(), apiClient.getTracker()])
      .then(([s, t]) => {
        setStatus(s)
        setActivity(t.activities.slice(0, 8))
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load the dashboard'))
  }, [])

  if (err) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Alert kind="error">{err}</Alert>
      </>
    )
  }
  if (!status || clientsLoading) return <Loading />

  const scheduled = clients.reduce((n, c) => n + (c.scheduled || 0), 0)
  const connected = clients.filter((c) => c.connected).length

  const steps = [
    { label: 'Add your first client', done: clients.length > 0, to: '/clients' },
    { label: 'Run a profile audit', done: activity.some((a) => a.area === 'Audit'), to: '/audit' },
    { label: 'Generate the content calendar', done: activity.some((a) => a.area === 'Posts'), to: '/calendar' },
    { label: 'Connect Google for live publishing', done: connected > 0, to: '/help' },
  ]

  /** Clients with anything waiting — from the pending counts the API returns. */
  const needsAttention = clients
    .map((c) => {
      const p = c.pending ?? { posts: 0, replies: 0, media: 0, qa: 0 }
      const total = (p.posts || 0) + (p.replies || 0) + (p.media || 0) + (p.qa || 0)
      return { client: c, pending: p, total }
    })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total)

  const pendingLabel = (c: Client): string => {
    const p = c.pending ?? { posts: 0, replies: 0, media: 0, qa: 0 }
    const parts: string[] = []
    if (p.posts) parts.push(`${p.posts} post${p.posts > 1 ? 's' : ''}`)
    if (p.replies) parts.push(`${p.replies} ${p.replies > 1 ? 'replies' : 'reply'}`)
    if (p.media) parts.push(`${p.media} media`)
    if (p.qa) parts.push(`${p.qa} QA`)
    return parts.join(' · ')
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="One place to see every client's Google Business Profile work — what's drafted, what's waiting for approval, and what's live."
      />
      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <Stat icon={Icons.clients} label="Clients" value={clients.length} sub={`${connected} Google-connected`} />
        <Stat icon={Icons.queue} label="Pending approvals" value={status.pending_total ?? 0} sub="Posts, replies, QA items" />
        <Stat icon={Icons.calendar} label="Scheduled posts" value={scheduled} sub="Waiting to publish" />
        <Stat icon={Icons.settings} label="Mode" value={status.dry_run ? 'Dry-run' : 'Live'} sub={status.dry_run ? 'Nothing publishes yet' : 'Publishing is active'} />
      </div>

      {needsAttention.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Needs attention</h3>
          <ul className="checklist">
            {needsAttention.map(({ client, total }) => (
              <li key={client.slug}>
                <span style={{ flex: 1 }}>
                  <strong>{client.business_name || client.name}</strong>
                  <br />
                  <span className="muted">{pendingLabel(client)}</span>
                </span>
                <Badge value={`${total} waiting`} tone="amber" />
                <Link to={`/approvals?client=${client.slug}`}>Review →</Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid cols-2">
        <div className="card">
          <h3>Clients</h3>
          {clients.length === 0 ? (
            <p className="muted">
              No clients yet. <Link to="/clients">Add your first client →</Link>
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Connection</th>
                    <th>Drafts</th>
                    <th>Scheduled</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((c) => (
                    <tr key={c.slug}>
                      <td>
                        <Link to={`/audit?client=${c.slug}`}>
                          <strong>{c.business_name || c.name}</strong>
                        </Link>
                        <br />
                        <span className="muted">{typeof c.city === 'string' ? c.city : ''}</span>
                      </td>
                      <td>
                        <ConnDot connected={c.connected} />
                      </td>
                      <td>{c.drafts || 0}</td>
                      <td>{c.scheduled || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div>
          <div className="card">
            <h3>Getting started</h3>
            <ul className="checklist">
              {steps.map((s, i) => (
                <li key={i}>
                  <span className={`check ${s.done ? 'done' : 'todo'}`}>{s.done ? '✓' : ''}</span>
                  <span>{s.done ? s.label : <Link to={s.to}>{s.label} →</Link>}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h3>Recent activity</h3>
            {activity.length === 0 ? (
              <p className="muted">Nothing logged yet — activity appears here as you work.</p>
            ) : (
              <ul className="checklist">
                {activity.map((a) => (
                  <li key={a.id}>
                    <span style={{ flex: 1 }}>
                      {typeof a.activity === 'string' ? a.activity : ''}
                      <br />
                      <span className="muted">
                        {a.client_slug} · {typeof a.area === 'string' ? a.area : ''}
                      </span>
                    </span>
                    <Badge value={a.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
