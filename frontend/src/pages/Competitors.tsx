import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Competitor } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, Modal, PageHeader, useConfirmDialog } from '../components/shared'

/**
 * Competitors — watch what nearby competitors do (categories, review
 * growth, posting rhythm) and spot what the client is missing.
 *
 * Two ways in: manual add (below) or a DataForSEO Maps lookup when the
 * API is configured in Settings. Numbers can be updated later (the
 * "Update" button) — every review-count/rating change records a trend
 * snapshot, so growth is a history, not a single number.
 */
interface CompetitorForm {
  name: string
  maps_url: string
  rating: string
  review_count: string
  categories: string
  posting_freq: string
  notes: string
  services: string
  offers: string
  post_topics: string
  review_responses: string
  photos_videos: string
  customer_questions: string
  comp_doing: string
  client_missing: string
  improve_test: string
}

const EMPTY_FORM: CompetitorForm = {
  name: '',
  maps_url: '',
  rating: '',
  review_count: '',
  categories: '',
  posting_freq: '',
  notes: '',
  services: '',
  offers: '',
  post_topics: '',
  review_responses: '',
  photos_videos: '',
  customer_questions: '',
  comp_doing: '',
  client_missing: '',
  improve_test: '',
}

interface EditForm {
  rating: string
  review_count: string
  posting_freq: string
  notes: string
  review_responses: string
  photos_videos: string
  customer_questions: string
  comp_doing: string
  client_missing: string
  improve_test: string
}

export default function Competitors() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [comps, setComps] = useState<Competitor[]>([])
  const [dfsOn, setDfsOn] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState<CompetitorForm>(EMPTY_FORM)
  const [dfsForm, setDfsForm] = useState({ keyword: '', location: '' })
  const [editing, setEditing] = useState<Competitor | null>(null)
  const [edit, setEdit] = useState<EditForm>({
    rating: '',
    review_count: '',
    posting_freq: '',
    notes: '',
    review_responses: '',
    photos_videos: '',
    customer_questions: '',
    comp_doing: '',
    client_missing: '',
    improve_test: '',
  })
  const { ask, dialog } = useConfirmDialog()

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getCompetitors(slug)
      .then((d) => {
        setComps(d.competitors)
        setDfsOn(d.dataforseo_on)
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load competitors'))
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
    if (!form.name.trim()) throw new Error('Competitor name is required.')
    await apiClient.addCompetitor(slug, { ...form })
    setForm(EMPTY_FORM)
    return 'Competitor added.'
  })

  const remove = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Remove this competitor?',
      message: 'The competitor will stop being tracked. This cannot be undone.',
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!confirmed) return null
    await apiClient.deleteCompetitor(slug, id)
    return 'Removed.'
  })

  const fetchDfs = wrap(async () => {
    const d = await apiClient.fetchCompetitorsDataForSeo(slug, dfsForm.keyword, dfsForm.location)
    return `${d.added} competitors found via DataForSEO.`
  })

  const startEdit = (c: Competitor) => {
    setEditing(c)
    setEdit({
      rating: c.rating || '',
      review_count: c.review_count || '',
      posting_freq: c.posting_freq || '',
      notes: c.notes || '',
      review_responses: c.review_responses || '',
      photos_videos: c.photos_videos || '',
      customer_questions: c.customer_questions || '',
      comp_doing: c.comp_doing || '',
      client_missing: c.client_missing || '',
      improve_test: c.improve_test || '',
    })
  }

  const saveEdit = wrap(async () => {
    if (!editing) return null
    await apiClient.updateCompetitor(slug, editing.id, { ...edit })
    setEditing(null)
    return 'Competitor updated — review-count/rating change recorded as a trend snapshot.'
  })

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Competitors" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Competitors" />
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

  return (
    <>
      {dialog}
      <PageHeader
        title="Competitors"
        subtitle="Watch what nearby competitors do — their categories, review growth, posting rhythm — and spot what your client is missing."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <h3>
          Find competitors <span className="sub">DataForSEO Maps lookup — needs API credentials</span>
        </h3>
        {dfsOn ? (
          <>
            <div className="form-grid">
              <div className="field">
                <label>Keyword</label>
                <input
                  type="text"
                  value={dfsForm.keyword}
                  onChange={(e) => setDfsForm({ ...dfsForm, keyword: e.target.value })}
                  placeholder="e.g. dental clinic"
                />
              </div>
              <div className="field">
                <label>Location</label>
                <input
                  type="text"
                  value={dfsForm.location}
                  onChange={(e) => setDfsForm({ ...dfsForm, location: e.target.value })}
                  placeholder="e.g. Noida,India"
                />
              </div>
            </div>
            <div className="form-actions">
              <button className="btn" onClick={() => void fetchDfs()}>
                Look up
              </button>
            </div>
          </>
        ) : (
          <p className="muted">DataForSEO is not configured — track competitors manually below, or set it up in Settings.</p>
        )}
      </div>

      <div className="card">
        <h3>Add competitor manually</h3>
        <div className="form-grid">
          <div className="field">
            <label>Name *</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="field">
            <label>Google Maps URL</label>
            <input type="text" value={form.maps_url} onChange={(e) => setForm({ ...form, maps_url: e.target.value })} />
          </div>
          <div className="field">
            <label>Rating</label>
            <input
              type="text"
              value={form.rating}
              onChange={(e) => setForm({ ...form, rating: e.target.value })}
              placeholder="e.g. 4.6"
            />
          </div>
          <div className="field">
            <label>Review count</label>
            <input
              type="text"
              value={form.review_count}
              onChange={(e) => setForm({ ...form, review_count: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Categories</label>
            <input
              type="text"
              value={form.categories}
              onChange={(e) => setForm({ ...form, categories: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Posting frequency</label>
            <input
              type="text"
              value={form.posting_freq}
              onChange={(e) => setForm({ ...form, posting_freq: e.target.value })}
              placeholder="e.g. 2x per week"
            />
          </div>
          <div className="field">
            <label>Services</label>
            <input
              type="text"
              value={form.services}
              onChange={(e) => setForm({ ...form, services: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Offers</label>
            <input type="text" value={form.offers} onChange={(e) => setForm({ ...form, offers: e.target.value })} />
          </div>
          <div className="field">
            <label>Post topics</label>
            <input
              type="text"
              value={form.post_topics}
              onChange={(e) => setForm({ ...form, post_topics: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Review responses</label>
            <input
              type="text"
              value={form.review_responses}
              onChange={(e) => setForm({ ...form, review_responses: e.target.value })}
              placeholder="e.g. replies to most reviews"
            />
          </div>
          <div className="field">
            <label>Photos / videos</label>
            <input
              type="text"
              value={form.photos_videos}
              onChange={(e) => setForm({ ...form, photos_videos: e.target.value })}
              placeholder="e.g. 120 photos, 5 videos"
            />
          </div>
          <div className="field full">
            <label>Customer questions</label>
            <input
              type="text"
              value={form.customer_questions}
              onChange={(e) => setForm({ ...form, customer_questions: e.target.value })}
              placeholder="e.g. asks about pricing, timings"
            />
          </div>
          <div className="field full">
            <label>What are they doing? (competitor)</label>
            <textarea
              rows={2}
              value={form.comp_doing}
              onChange={(e) => setForm({ ...form, comp_doing: e.target.value })}
              placeholder="What this competitor does well"
            />
          </div>
          <div className="field full">
            <label>What is the client missing?</label>
            <textarea
              rows={2}
              value={form.client_missing}
              onChange={(e) => setForm({ ...form, client_missing: e.target.value })}
              placeholder="Gaps vs this competitor"
            />
          </div>
          <div className="field full">
            <label>What should we improve / test?</label>
            <textarea
              rows={2}
              value={form.improve_test}
              onChange={(e) => setForm({ ...form, improve_test: e.target.value })}
              placeholder="Next action to try"
            />
          </div>
          <div className="field full">
            <label>Notes — what are they doing better?</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" onClick={() => void add()}>
            Add competitor
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          Tracked competitors <span className="sub">{comps.length}</span>
        </h3>
        {comps.length === 0 ? (
          <EmptyState title="No competitors tracked" text="Add them manually or look them up with DataForSEO." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Rating</th>
                  <th>Reviews</th>
                  <th>Categories</th>
                  <th>Posting</th>
                  <th>Services</th>
                  <th>Offers</th>
                  <th>Post topics</th>
                  <th>Review replies</th>
                  <th>Photos / videos</th>
                  <th>Customer questions</th>
                  <th>What to improve / test</th>
                  <th>Notes</th>
                  <th>Source</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {comps.map((c) => {
                  const snaps = c.snapshots || []
                  const first = snaps[0]?.review_count
                  const last = snaps[snaps.length - 1]?.review_count
                  // Trend hamesha dikhao — ek snapshot par bhi, taaki pata
                  // chale history ban rahi hai ya nahi. Pehle sirf 2+
                  // snapshots par badlaav dikhta tha, isliye seeded demo
                  // data par trend kahin dikhta hi nahi tha.
                  const trend =
                    snaps.length > 1
                      ? first !== last
                        ? `${first} → ${last} (${snaps.length} checks)`
                        : `no change across ${snaps.length} checks`
                      : snaps.length === 1
                        ? '1 snapshot — update the review count to record the next one'
                        : 'no snapshots yet'
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>
                          {c.maps_url ? (
                            <a href={c.maps_url} target="_blank" rel="noreferrer">
                              {c.name}
                            </a>
                          ) : (
                            c.name
                          )}
                        </strong>
                        {c.comp_doing && (
                          <>
                            <br />
                            <span className="muted">Doing: {c.comp_doing}</span>
                          </>
                        )}
                        {c.client_missing && (
                          <>
                            <br />
                            <span className="muted">Client missing: {c.client_missing}</span>
                          </>
                        )}
                      </td>
                      <td>{c.rating || '—'}</td>
                      <td>
                        {c.review_count || '—'}
                        <br />
                        <span className="muted">trend: {trend}</span>
                      </td>
                      <td className="muted">{c.categories || '—'}</td>
                      <td className="muted">{c.posting_freq || '—'}</td>
                      <td className="muted">{c.services || '—'}</td>
                      <td className="muted">{c.offers || '—'}</td>
                      <td className="muted">{c.post_topics || '—'}</td>
                      <td className="muted">{c.review_responses || '—'}</td>
                      <td className="muted">{c.photos_videos || '—'}</td>
                      <td className="muted">{c.customer_questions || '—'}</td>
                      <td className="muted">{c.improve_test || '—'}</td>
                      <td className="muted">{c.notes || '—'}</td>
                      <td>
                        <Badge value={c.source} />
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="btn small" onClick={() => startEdit(c)}>
                            Update
                          </button>
                          <button className="btn small danger" onClick={() => void remove(c.id)}>
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <Modal title={`Update ${editing.name}`} onClose={() => setEditing(null)} wide>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
            Review count ya rating badlo to trend snapshot record ho jayega — growth history banti rahegi.
          </p>
          <div className="form-grid">
            <div className="field">
              <label>Rating</label>
              <input
                type="text"
                value={edit.rating}
                onChange={(e) => setEdit({ ...edit, rating: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Review count</label>
              <input
                type="text"
                value={edit.review_count}
                onChange={(e) => setEdit({ ...edit, review_count: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Posting frequency</label>
              <input
                type="text"
                value={edit.posting_freq}
                onChange={(e) => setEdit({ ...edit, posting_freq: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Review responses</label>
              <input
                type="text"
                value={edit.review_responses}
                onChange={(e) => setEdit({ ...edit, review_responses: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Photos / videos</label>
              <input
                type="text"
                value={edit.photos_videos}
                onChange={(e) => setEdit({ ...edit, photos_videos: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>Customer questions</label>
              <input
                type="text"
                value={edit.customer_questions}
                onChange={(e) => setEdit({ ...edit, customer_questions: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>What are they doing?</label>
              <textarea
                rows={2}
                value={edit.comp_doing}
                onChange={(e) => setEdit({ ...edit, comp_doing: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>What is the client missing?</label>
              <textarea
                rows={2}
                value={edit.client_missing}
                onChange={(e) => setEdit({ ...edit, client_missing: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>What should we improve / test?</label>
              <textarea
                rows={2}
                value={edit.improve_test}
                onChange={(e) => setEdit({ ...edit, improve_test: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>Notes</label>
              <textarea rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" onClick={() => void saveEdit()}>
              Save update
            </button>
            <button className="btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
