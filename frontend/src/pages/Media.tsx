import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { MediaItem } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, PageHeader, useConfirmDialog } from '../components/shared'

/**
 * Photos & Videos — the visual content calendar. Planned media items are
 * queued here, then uploaded to Google (backend enforces the dry-run
 * guard, so in dry-run mode the upload is refused and the item stays
 * queued).
 *
 * The 12 visual categories come from the workflow (gmb/workflow.py
 * VISUAL_CATEGORIES) — the same values the queue form already offered.
 * The filter below narrows the existing list by that category; it invents
 * nothing, it only reads `visual_category` off the items the API returns.
 */
const VISUAL_CATEGORIES: { value: string; label: string }[] = [
  { value: 'exterior', label: 'Exterior' },
  { value: 'interior', label: 'Interior' },
  { value: 'service', label: 'Service' },
  { value: 'product', label: 'Product' },
  { value: 'work', label: 'Work / process' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'facilities', label: 'Facilities' },
  { value: 'team', label: 'Team' },
  { value: 'completed', label: 'Completed work' },
  { value: 'before-after', label: 'Before / after' },
  { value: 'short-video', label: 'Short videos' },
  { value: 'service-visual', label: 'Service-specific' },
]

interface MediaForm {
  kind: string
  note: string
  caption: string
  file_url: string
  scheduled_date: string
  visual_category: string
}

const EMPTY_FORM: MediaForm = {
  kind: 'photo',
  note: '',
  caption: '',
  file_url: '',
  scheduled_date: '',
  visual_category: '',
}

export default function Media() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [items, setItems] = useState<MediaItem[]>([])
  const [category, setCategory] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState<MediaForm>(EMPTY_FORM)
  const { ask, dialog } = useConfirmDialog()

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getMedia(slug)
      .then((d) => setItems(d.items))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load media'))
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

  const add = wrap(async () => {
    if (!form.note.trim()) throw new Error('Give this media a short note/label.')
    await apiClient.addMedia(slug, { ...form })
    setForm(EMPTY_FORM)
    return 'Added to the upload queue.'
  })

  const publish = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Upload this to Google now?',
      message:
        'The photo or video goes live on the Google Business Profile. In dry-run mode the backend will refuse — see Go Live for the setup steps.',
      confirmLabel: 'Upload now',
    })
    if (!confirmed) return null
    const d = await apiClient.publishMedia(slug, id)
    return (typeof d.message === 'string' && d.message) || 'Uploaded.'
  })

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Photos & Videos" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Photos & Videos" />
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

  const shown = category ? items.filter((m) => m.visual_category === category) : items
  const categoryLabel = (v: string) => VISUAL_CATEGORIES.find((c) => c.value === v)?.label || v

  return (
    <>
      {dialog}
      <PageHeader
        title="Photos & Videos"
        subtitle="Plan the visual content calendar — real business photos and videos keep the profile active and trustworthy."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>
      <Alert kind="info">
        Google needs a <strong>publicly hosted file URL</strong> for uploads (e.g. an image already on the business
        website). Direct file upload from your computer isn’t supported by Google’s API.
      </Alert>

      <div className="card">
        <h3>Queue media</h3>
        <div className="form-grid">
          <div className="field">
            <label>Type</label>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="photo">Photo</option>
              <option value="video">Video</option>
            </select>
          </div>
          <div className="field">
            <label>Label / note *</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="e.g. Shop front, Team photo"
            />
          </div>
          <div className="field">
            <label>Visual category</label>
            <select
              value={form.visual_category}
              onChange={(e) => setForm({ ...form, visual_category: e.target.value })}
            >
              <option value="">—</option>
              {VISUAL_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Caption</label>
            <input type="text" value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} />
          </div>
          <div className="field">
            <label>Planned date</label>
            <input
              type="date"
              value={form.scheduled_date}
              onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
            />
          </div>
          <div className="field full">
            <label>Public file URL</label>
            <input
              type="text"
              value={form.file_url}
              onChange={(e) => setForm({ ...form, file_url: e.target.value })}
              placeholder="https://…"
            />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" onClick={() => void add()}>
            Add to queue
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          Upload queue{' '}
          <span className="sub">
            {category ? `${shown.length} of ${items.length} items` : `${items.length} items`}
          </span>
        </h3>
        <div className="field" style={{ maxWidth: 260, marginBottom: 12 }}>
          <label>Filter by visual category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {VISUAL_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
                {` (${items.filter((m) => m.visual_category === c.value).length})`}
              </option>
            ))}
          </select>
        </div>
        {shown.length === 0 ? (
          <EmptyState
            title={category ? `No ${categoryLabel(category)} media` : 'Nothing queued'}
            text={
              category
                ? 'No queued items have this visual category yet — pick another category or queue one above.'
                : 'Add photos and videos above to plan the visual calendar.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Caption</th>
                  <th>URL</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.note}</strong>
                    </td>
                    <td>
                      <Badge value={m.kind} tone="indigo" />
                    </td>
                    <td className="muted">{m.visual_category ? categoryLabel(m.visual_category) : '—'}</td>
                    <td className="muted">{m.caption || '—'}</td>
                    <td>
                      {m.file_url ? (
                        <a href={m.file_url} target="_blank" rel="noreferrer">
                          link
                        </a>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{m.scheduled_date || '—'}</td>
                    <td>
                      <Badge value={m.status} />
                    </td>
                    <td>
                      {m.status !== 'published' && (
                        <button className="btn small success" onClick={() => void publish(m.id)}>
                          Upload
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
