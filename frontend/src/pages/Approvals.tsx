import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Client } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { Alert, Badge, EmptyState, Loading, PageHeader } from '../components/shared'
import { Icons } from '../components/icons.tsx'

/**
 * Approvals inbox (Phase 3 Group A, NEW page at /approvals).
 *
 * ONE list for everything waiting — draft posts, review replies, planned
 * media, QA activities, creative briefs still in QA — across all visible
 * clients. Built ONLY from existing API endpoints (queue, reviews, media,
 * tracker, creatives), aggregated client-side. Nothing here approves
 * in place: each item links to the page that can approve it, with the
 * client pre-selected via ?client=.
 *
 * Matching the backend's pending_approvals counts:
 * - posts: status 'draft' + requires_approval
 * - replies: reply_status 'none'/'draft' (what GET /reviews returns)
 * - media: status 'planned'
 * - QA: tracker activities with status 'Ready for QA'
 * Creative briefs with qa_status 'pending' are listed too (they are QA
 * work, even though pending_approvals does not count them).
 */

type Kind = 'post' | 'reply' | 'media' | 'qa' | 'creative'

interface ApprovalItem {
  key: string
  kind: Kind
  clientSlug: string
  clientName: string
  title: string
  detail: string
  meta: string
  /** Page that can approve this item (client pre-selected). */
  to: string
}

const KIND_LABEL: Record<Kind, string> = {
  post: 'Post',
  reply: 'Review reply',
  media: 'Media',
  qa: 'QA',
  creative: 'Creative QA',
}

const KIND_TONE: Record<Kind, 'blue' | 'amber' | 'indigo' | 'purple' | 'slate'> = {
  post: 'blue',
  reply: 'amber',
  media: 'indigo',
  qa: 'purple',
  creative: 'slate',
}

const KIND_ORDER: Kind[] = ['post', 'reply', 'media', 'qa', 'creative']

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export default function Approvals() {
  const { clients, loading: clientsLoading } = useClientContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState<ApprovalItem[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [kindFilter, setKindFilter] = useState<Kind | 'all'>('all')

  const clientFilter = searchParams.get('client') || 'all'
  const setClientFilter = (slug: string) => {
    setSearchParams(slug === 'all' ? {} : { client: slug }, { replace: true })
  }

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    const results = await Promise.allSettled(
      clients.map(async (c) => {
        const [queue, reviews, media, tracker, creatives] = await Promise.all([
          apiClient.getQueue(c.slug),
          apiClient.getReviews(c.slug),
          apiClient.getMedia(c.slug),
          apiClient.getTracker(c.slug),
          apiClient.getCreatives(c.slug),
        ])
        return { client: c, queue, reviews, media, tracker, creatives }
      }),
    )
    const found: ApprovalItem[] = []
    const failed: string[] = []
    for (const r of results) {
      if (r.status === 'rejected') {
        failed.push(r.reason instanceof Error ? r.reason.message : 'fetch failed')
        continue
      }
      const { client, queue, reviews, media, tracker, creatives } = r.value
      const name = client.business_name || client.name || client.slug
      for (const p of queue.posts) {
        if (p.status !== 'draft' || !p.requires_approval) continue
        found.push({
          key: `post-${p.id}`,
          kind: 'post',
          clientSlug: client.slug,
          clientName: name,
          title: p.topic || 'Untitled post',
          detail: p.summary || '',
          meta: [p.post_type, p.keyword ? `keyword: ${p.keyword}` : '', p.scheduled_date ? `→ ${p.scheduled_date}` : '']
            .filter(Boolean)
            .join(' · '),
          to: `/queue?client=${client.slug}`,
        })
      }
      for (const rev of reviews.reviews) {
        // Same rule as the backend's pending_approvals count: 'sent' is done,
        // and a review already replied to on Google (has_reply=1) is not
        // waiting even if its local status is still 'none'.
        if (rev.reply_status === 'sent') continue
        if (rev.reply_status === 'none' && rev.has_reply) continue
        found.push({
          key: `review-${rev.review_name}`,
          kind: 'reply',
          clientSlug: client.slug,
          clientName: name,
          title: `${rev.reviewer || 'Anonymous'} — ${rev.stars ?? '?'}★ review`,
          detail: rev.text || '(no text)',
          meta: [rev.reply_text ? 'Reply drafted' : 'No reply drafted yet', rev.needs_human ? 'Needs human review' : '']
            .filter(Boolean)
            .join(' · '),
          to: `/reviews?client=${client.slug}`,
        })
      }
      for (const m of media.items) {
        if (m.status !== 'planned') continue
        found.push({
          key: `media-${m.id}`,
          kind: 'media',
          clientSlug: client.slug,
          clientName: name,
          title: m.note || `${m.kind || 'Media'} #${m.id}`,
          detail: m.caption || '',
          meta: [m.kind, m.visual_category, m.scheduled_date].filter(Boolean).join(' · '),
          to: `/media?client=${client.slug}`,
        })
      }
      for (const a of tracker.activities) {
        if (a.status !== 'Ready for QA') continue
        found.push({
          key: `qa-${a.id}`,
          kind: 'qa',
          clientSlug: client.slug,
          clientName: name,
          title: str(a.activity) || `Activity #${a.id}`,
          detail: str(a.notes) || str(a.topic) || '',
          meta: [str(a.area), str(a.owner) ? `owner: ${str(a.owner)}` : ''].filter(Boolean).join(' · '),
          to: `/tracker?client=${client.slug}`,
        })
      }
      for (const cr of creatives.creatives) {
        if (cr.qa_status === 'passed') continue
        found.push({
          key: `creative-${cr.id}`,
          kind: 'creative',
          clientSlug: client.slug,
          clientName: name,
          title: cr.topic || cr.headline || `Creative #${cr.id}`,
          detail: cr.headline || '',
          meta: [cr.keyword ? `keyword: ${cr.keyword}` : '', cr.post_id ? `linked post #${cr.post_id}` : '']
            .filter(Boolean)
            .join(' · '),
          to: `/creatives?client=${client.slug}`,
        })
      }
    }
    found.sort(
      (a, b) =>
        a.clientName.localeCompare(b.clientName) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
    )
    setItems(found)
    if (failed.length > 0) {
      setErr(`Could not load approvals for ${failed.length} client${failed.length > 1 ? 's' : ''} — showing the rest.`)
    }
    setLoading(false)
  }, [clients])

  useEffect(() => {
    if (!clientsLoading) void load()
  }, [clientsLoading, load])

  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (clientFilter === 'all' || i.clientSlug === clientFilter) &&
          (kindFilter === 'all' || i.kind === kindFilter),
      ),
    [items, clientFilter, kindFilter],
  )

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { post: 0, reply: 0, media: 0, qa: 0, creative: 0 }
    for (const i of items) c[i.kind]++
    return c
  }, [items])

  if (clientsLoading || loading) return <Loading text="Loading approvals…" />

  const clientName = (slug: string): string => {
    const c: Client | undefined = clients.find((x) => x.slug === slug)
    return c ? c.business_name || c.name || slug : slug
  }

  return (
    <>
      <PageHeader
        title="Approvals"
        subtitle="Everything waiting for your eyes — draft posts, review replies, planned media and QA items across all clients. Approve each one on its own page."
        actions={
          <button className="btn" onClick={() => void load()}>
            Refresh
          </button>
        }
      />
      <Alert kind="error">{err}</Alert>

      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        {(Object.keys(counts) as Kind[]).map((k) => (
          <div
            key={k}
            className="stat"
            role="button"
            tabIndex={0}
            onClick={() => setKindFilter(kindFilter === k ? 'all' : k)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setKindFilter(kindFilter === k ? 'all' : k)
            }}
            title={`Show only ${KIND_LABEL[k]}`}
          >
            <div className="stat-body">
              <div className="label">{KIND_LABEL[k]}</div>
              <div className="value">{counts[k]}</div>
              <div className="sub">{kindFilter === k ? 'Filtered — click to clear' : 'Click to filter'}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-grid">
          <div className="field">
            <label>Client</label>
            <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="all">All clients ({items.length} waiting)</option>
              {clients.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.business_name || c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Type</label>
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as Kind | 'all')}>
              <option value="all">All types</option>
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]} ({counts[k]})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="Nothing waiting"
          text={
            items.length === 0
              ? 'All caught up — no draft posts, review replies, planned media or QA items are waiting.'
              : 'No items match this filter. Try another client or type.'
          }
          action={<Link className="btn primary" to="/queue">Open content queue</Link>}
        />
      ) : (
        <div className="card">
          <h3>
            {visible.length} waiting
            {clientFilter !== 'all' ? ` — ${clientName(clientFilter)}` : ''}
          </h3>
          <ul className="checklist">
            {visible.map((i) => (
              <li key={i.key}>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Badge value={KIND_LABEL[i.kind]} tone={KIND_TONE[i.kind]} />
                    <strong>{i.title}</strong>
                  </span>
                  {i.detail && (
                    <span style={{ display: 'block', fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>{i.detail}</span>
                  )}
                  <span className="muted" style={{ display: 'block', marginTop: 4 }}>
                    {i.clientName}
                    {i.meta ? ` · ${i.meta}` : ''}
                  </span>
                </span>
                <Link to={i.to}>Review →</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted" style={{ marginTop: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ display: 'inline-flex', width: 18, height: 18 }}>{Icons.approvals}</span>
        Approvals happen on each item&apos;s own page — this inbox only collects what is waiting.
      </p>
    </>
  )
}
