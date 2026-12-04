import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Client, ReviewItem } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, ConnDot, EmptyState, Loading, PageHeader, useConfirmDialog } from '../components/shared'

function starStr(n: number | undefined): string {
  const s = Number(n) || 0
  return '★'.repeat(s) + '☆'.repeat(Math.max(0, 5 - s))
}

/**
 * Reviews inbox (Phase 3 Group C, was Reviews.jsx) — OpenGMB-style:
 * review list on the left, selected review + reply composer in the
 * detail pane on the right. Behaviour kept exactly: 1–2★ reviews are
 * flagged "Needs human review", drafts save via PATCH, sending goes
 * through the backend's dry-run guard and needs a ConfirmDialog.
 */
export default function Reviews() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [client, setClient] = useState<Client | null>(null)
  const [revs, setRevs] = useState<ReviewItem[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [lastCheck, setLastCheck] = useState('')
  const [replyPriority, setReplyPriority] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const { ask, dialog } = useConfirmDialog()

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getClient(slug)
      .then((c) => setClient(c.client ?? null))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load client'))
    apiClient
      .getReviews(slug)
      .then((r) => {
        setRevs(r.reviews)
        setLastCheck(r.last_check || '')
        setReplyPriority(
          r.reply_priority?.length
            ? r.reply_priority
            : ['Customer experience', 'Relevance', 'Professional response', 'Natural local context'],
        )
        const d: Record<string, string> = {}
        r.reviews.forEach((x) => {
          d[x.review_name] = x.reply_text || ''
        })
        setDrafts(d)
        setSelected((prev) => (prev && r.reviews.some((x) => x.review_name === prev) ? prev : r.reviews[0]?.review_name ?? null))
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load reviews'))
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const check = async () => {
    setErr('')
    setOk('')
    setBusy(true)
    try {
      await apiClient.checkReviews(slug)
      setOk('Review check started — new reviews appear below shortly. Refresh in a few seconds.')
      setTimeout(load, 4000)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Review check failed')
    }
    setBusy(false)
  }

  const save = async (rname: string) => {
    setErr('')
    setOk('')
    try {
      await apiClient.saveReviewReply(slug, rname, drafts[rname] || '')
      setOk('Reply draft saved.')
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save draft')
    }
  }

  const send = async (rname: string) => {
    const confirmed = await ask({
      title: 'Send this reply to Google?',
      message: 'It will be public, under the business name.',
      confirmLabel: 'Send reply',
    })
    if (!confirmed) return
    setErr('')
    setOk('')
    try {
      const d = await apiClient.sendReviewReply(slug, rname, drafts[rname] || '')
      setOk((typeof d.message === 'string' && d.message) || 'Reply sent.')
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not send reply')
    }
  }

  if (clientsLoading && !clientsError) return <Loading />
  if (clientsError)
    return (
      <>
        <PageHeader title="Reviews" />
        <Alert kind="error">{clientsError}</Alert>
      </>
    )
  if (!clients.length)
    return (
      <>
        <PageHeader title="Reviews" />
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

  const active = revs.find((r) => r.review_name === selected) ?? null
  const awaiting = revs.filter((r) => r.reply_status !== 'sent').length
  const flagged = revs.filter((r) => r.needs_human).length

  return (
    <>
      {dialog}
      <PageHeader
        title="Reviews"
        subtitle="Every new review in one place. Draft a personal reply, review it, then send — negative reviews are always flagged for your eyes first."
        actions={
          <button className="btn primary" disabled={busy} onClick={check}>
            {busy ? 'Checking…' : 'Check for new reviews'}
          </button>
        }
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <ConnDot connected={client?.connected} />
        <span className="muted" style={{ marginLeft: 10, fontSize: 13 }}>
          {lastCheck ? `Last checked: ${lastCheck}` : 'Never checked yet.'}
          {!client?.connected && ' Connect Google in Clients to pull reviews automatically.'}
        </span>
        <span className="muted" style={{ marginLeft: 10, fontSize: 13 }}>
          {revs.length} pending · {awaiting} awaiting reply
          {flagged > 0 && ` · ${flagged} need human review`}
        </span>
        {replyPriority.length > 0 && (
          <div className="muted" style={{ marginTop: 6, fontSize: 12.5 }}>
            Reply priority (PDF §2.5): {replyPriority.join(' → ')}
          </div>
        )}
      </div>

      {revs.length === 0 ? (
        <EmptyState
          title="No pending reviews"
          text="All caught up — or press “Check for new reviews” to pull the latest from Google."
        />
      ) : (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* Inbox list */}
          <div className="card" style={{ flex: '0 1 340px', minWidth: 0, padding: 0, overflow: 'hidden' }}>
            {revs.map((r) => (
              <button
                key={r.review_name}
                type="button"
                onClick={() => setSelected(r.review_name)}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  background: r.review_name === selected ? 'var(--brand-tint)' : 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--border)',
                  padding: '12px 14px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5 }}>{r.reviewer || 'Anonymous'}</strong>
                  <span className="stars">{starStr(r.stars)}</span>
                  {r.needs_human ? <Badge value="Needs human review" tone="red" /> : null}
                </div>
                <div
                  className="muted"
                  style={{
                    fontSize: 13,
                    marginTop: 4,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {r.text || '(no text)'}
                </div>
                <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Badge value={r.reply_status === 'sent' ? 'Replied' : 'Awaiting reply'} tone={r.reply_status === 'sent' ? 'green' : 'amber'} />
                  <span className="muted" style={{ fontSize: 12 }}>
                    {r.update_time || r.create_time}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Detail pane */}
          <div className="card" style={{ flex: '1 1 360px', minWidth: 0 }}>
            {!active ? (
              <EmptyState title="Select a review" text="Pick a review from the inbox to read it and draft a reply." />
            ) : (
              <>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                  <strong>{active.reviewer || 'Anonymous'}</strong>
                  <span className="stars">{starStr(active.stars)}</span>
                  {active.needs_human ? <Badge value="Needs human review" tone="red" /> : null}
                  <Badge value={active.reply_status === 'sent' ? 'Replied' : 'Awaiting reply'} tone={active.reply_status === 'sent' ? 'green' : 'amber'} />
                  <span className="muted" style={{ fontSize: 12.5, marginLeft: 'auto' }}>
                    {active.update_time || active.create_time}
                  </span>
                </div>
                <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>{active.text || <span className="muted">(no text)</span>}</p>
                <div className="field">
                  <label>Your reply</label>
                  <textarea
                    rows={3}
                    value={drafts[active.review_name] || ''}
                    onChange={(e) => setDrafts({ ...drafts, [active.review_name]: e.target.value })}
                    placeholder="Write a personal, professional reply…"
                  />
                </div>
                <div className="form-actions" style={{ marginTop: 8 }}>
                  <button className="btn" onClick={() => save(active.review_name)}>
                    Save draft
                  </button>
                  <button className="btn success" onClick={() => send(active.review_name)}>
                    Send reply
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
