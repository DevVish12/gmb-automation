import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Creative, QueuePost } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, Modal, PageHeader, useConfirmDialog } from '../components/shared'

const TABS = ['all', 'draft', 'approved', 'scheduled', 'published', 'failed'] as const
type Tab = (typeof TABS)[number]

interface QueueEditForm {
  summary: string
  topic: string
  cta_url: string
  topic_type: string
  cta_type: string
  intent: string
  problem: string
  offer_details: string
  creative_id: number
}

const TOPIC_TYPES = ['STANDARD', 'EVENT', 'OFFER', 'ALERT']
const CTA_TYPES = ['LEARN_MORE', 'BOOK', 'ORDER', 'SHOP', 'SIGN_UP', 'CALL']

export default function Queue() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [posts, setPosts] = useState<QueuePost[]>([])
  const [creatives, setCreatives] = useState<Creative[]>([])
  const [tab, setTab] = useState<Tab>('all')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [editing, setEditing] = useState<QueuePost | null>(null)
  const [edit, setEdit] = useState<QueueEditForm>({
    summary: '',
    topic: '',
    cta_url: '',
    topic_type: 'STANDARD',
    cta_type: 'LEARN_MORE',
    intent: '',
    problem: '',
    offer_details: '',
    creative_id: 0,
  })
  const [schedId, setSchedId] = useState<number | null>(null)
  const [schedDate, setSchedDate] = useState('')
  const { ask, dialog } = useConfirmDialog()
  // Stale-response guard: client badalte hi purani request ka jawab aaye
  // to use ignore karo — warna purane client ki posts naye client ke
  // neeche dikhti thi. Har load purani posts clear bhi karta hai, taaki
  // stale posts ek pal ke liye bhi galat client ke naam par na dikhen.
  const reqId = useRef(0)

  const load = useCallback(() => {
    if (!slug) return
    const my = ++reqId.current
    setPosts([])
    setCreatives([])
    apiClient
      .getQueue(slug)
      .then((d) => {
        if (reqId.current === my) setPosts(d.posts)
      })
      .catch((e) => {
        if (reqId.current === my) setErr(e instanceof Error ? e.message : 'Could not load the queue')
      })
    apiClient
      .getCreatives(slug)
      .then((d) => {
        if (reqId.current === my) setCreatives(d.creatives)
      })
      .catch(() => {
        /* creative names in the list are best-effort — the queue still works */
      })
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const wrap =
    <Args extends unknown[]>(fn: (...args: Args) => Promise<string | null>) =>
    async (...a: Args): Promise<void> => {
      setErr('')
      setOk('')
      try {
        const r = await fn(...a)
        if (r) setOk(r)
        load()
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Something went wrong')
      }
    }

  const saveEdit = wrap(async () => {
    if (!editing) return null
    await apiClient.updateQueuePost(slug, editing.id, { ...edit })
    setEditing(null)
    return 'Post updated.'
  })

  const approve = wrap(async (id: number) => {
    await apiClient.approvePost(slug, id)
    return 'Approved — ready to schedule.'
  })

  const schedule = wrap(async () => {
    if (!schedDate) throw new Error('Pick a date first.')
    if (schedId === null) return null
    await apiClient.schedulePost(slug, schedId, schedDate)
    setSchedId(null)
    setSchedDate('')
    return 'Scheduled.'
  })

  const publish = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Publish this post to Google now?',
      message:
        'The post goes live on the Google Business Profile. In dry-run mode the backend will refuse — see Go Live for the setup steps.',
      confirmLabel: 'Publish now',
    })
    if (!confirmed) return null
    const d = await apiClient.publishPost(slug, id)
    return (typeof d.message === 'string' && d.message) || 'Published!'
  })

  const remove = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Delete this draft?',
      message: 'The post will be deleted from the queue. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!confirmed) return null
    await apiClient.deleteQueuePost(slug, id)
    return 'Deleted.'
  })

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Content Queue" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Content Queue" />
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
  }

  const shown = tab === 'all' ? posts : posts.filter((p) => p.status === tab)
  const counts: Record<string, number> = {}
  posts.forEach((p) => {
    counts[p.status] = (counts[p.status] || 0) + 1
  })

  const startEdit = (p: QueuePost) => {
    setEditing(p)
    setEdit({
      summary: p.summary || '',
      topic: p.topic,
      cta_url: p.cta_url || '',
      topic_type: p.topic_type || 'STANDARD',
      cta_type: p.cta_type || 'LEARN_MORE',
      intent: p.intent || '',
      problem: p.problem || '',
      offer_details: p.offer_details || '',
      creative_id: p.creative_id || 0,
    })
  }

  return (
    <>
      {dialog}
      <PageHeader
        title="Content Queue"
        subtitle="Every post, from draft to published. Nothing goes live on Google without your approval — approve a draft, schedule it, then publish."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`btn small ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
            {t !== 'all' && counts[t] ? ` (${counts[t]})` : ''}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={tab === 'all' ? 'No posts yet' : `No ${tab} posts`}
          text={
            tab === 'all'
              ? 'Generate a content calendar and queue it as drafts to get started.'
              : 'No posts match this filter.'
          }
        />
      ) : (
        shown.map((p) => (
          <div className="card" key={p.id}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
              <Badge value={p.status} />
              <Badge value={p.post_type} tone="indigo" />
              {p.stuffing_flag ? (
                <Badge value="Keyword stuffing risk — approval needed" tone="red" />
              ) : null}
              {p.keyword && (
                <span className="muted" style={{ fontSize: 12.5 }}>
                  keyword: {p.keyword}
                </span>
              )}
              {(p.creative_id ?? 0) > 0 && (
                <span className="muted" style={{ fontSize: 12.5 }}>
                  creative: {creatives.find((c) => c.id === p.creative_id)?.topic || `#${p.creative_id}`}
                </span>
              )}
              {p.scheduled_date && (
                <span className="muted" style={{ fontSize: 12.5 }}>
                  → {p.scheduled_date}
                </span>
              )}
              <div className="row-actions" style={{ marginLeft: 'auto' }}>
                <button className="btn small" onClick={() => startEdit(p)}>
                  Edit
                </button>
                {p.status === 'draft' && (
                  <button className="btn small primary" onClick={() => void approve(p.id)}>
                    Approve
                  </button>
                )}
                {(p.status === 'draft' || p.status === 'approved') && (
                  <button
                    className="btn small"
                    onClick={() => {
                      setSchedId(p.id)
                      setSchedDate(p.scheduled_date || '')
                    }}
                  >
                    Schedule
                  </button>
                )}
                {(p.status === 'approved' || p.status === 'scheduled') && (
                  <button className="btn small success" onClick={() => void publish(p.id)}>
                    Publish now
                  </button>
                )}
                {p.status !== 'published' && (
                  <button className="btn small danger" onClick={() => void remove(p.id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
            <div style={{ fontWeight: 650, marginBottom: 4 }}>{p.topic}</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>{p.summary}</div>
            {p.cta_url && (
              <div style={{ marginTop: 6, fontSize: 12.5 }} className="muted">
                CTA: {p.cta_type} → {p.cta_url}
              </div>
            )}
          </div>
        ))
      )}

      {editing && (
        <Modal title="Edit post" onClose={() => setEditing(null)}>
          <div className="field">
            <label>Topic</label>
            <input type="text" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} />
          </div>
          <div className="field">
            <label>Search intent</label>
            <input
              type="text"
              value={edit.intent}
              onChange={(e) => setEdit({ ...edit, intent: e.target.value })}
              placeholder="e.g. book appointment, learn more"
            />
          </div>
          <div className="field full">
            <label>Customer problem</label>
            <input
              type="text"
              value={edit.problem}
              onChange={(e) => setEdit({ ...edit, problem: e.target.value })}
              placeholder="What problem does this post solve?"
            />
          </div>
          <div className="field">
            <label>Post text</label>
            <textarea
              rows={6}
              value={edit.summary}
              onChange={(e) => setEdit({ ...edit, summary: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Offer details</label>
            <input
              type="text"
              value={edit.offer_details}
              onChange={(e) => setEdit({ ...edit, offer_details: e.target.value })}
              placeholder="Only for offer posts — confirmed details only"
            />
          </div>
          <div className="field">
            <label>Linked creative</label>
            <select
              value={edit.creative_id || 0}
              onChange={(e) => setEdit({ ...edit, creative_id: Number(e.target.value) })}
            >
              <option value={0}>— none —</option>
              {creatives.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.id} {c.topic}
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Post type</label>
              <select
                value={edit.topic_type || 'STANDARD'}
                onChange={(e) => setEdit({ ...edit, topic_type: e.target.value })}
              >
                {TOPIC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Button</label>
              <select
                value={edit.cta_type || 'LEARN_MORE'}
                onChange={(e) => setEdit({ ...edit, cta_type: e.target.value })}
              >
                {CTA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label>Button link</label>
              <input
                type="text"
                value={edit.cta_url}
                onChange={(e) => setEdit({ ...edit, cta_url: e.target.value })}
              />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" onClick={() => void saveEdit()}>
              Save
            </button>
            <button className="btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}

      {schedId !== null && (
        <Modal title="Schedule post" onClose={() => setSchedId(null)}>
          <div className="field">
            <label>Publish date</label>
            <input type="date" value={schedDate} onChange={(e) => setSchedDate(e.target.value)} />
          </div>
          <div className="form-actions">
            <button className="btn primary" onClick={() => void schedule()}>
              Schedule
            </button>
            <button className="btn" onClick={() => setSchedId(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
