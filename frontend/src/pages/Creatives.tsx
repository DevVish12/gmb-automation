import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Creative, QueuePost } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, Modal, PageHeader, useConfirmDialog } from '../components/shared'

interface CreativeForm {
  keyword: string
  topic: string
  headline: string
  supporting_text: string
  cta: string
  brand_notes: string
  visual_concept: string
  offer_info: string
}

const emptyForm: CreativeForm = {
  keyword: '',
  topic: '',
  headline: '',
  supporting_text: '',
  cta: '',
  brand_notes: '',
  visual_concept: '',
  offer_info: '',
}

export default function Creatives() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [crs, setCrs] = useState<Creative[]>([])
  const [qaItems, setQaItems] = useState<[string, string][]>([])
  const [posts, setPosts] = useState<QueuePost[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState<CreativeForm>(emptyForm)
  const [fromPost, setFromPost] = useState('')
  const [qa, setQa] = useState<Record<number, Record<string, boolean>>>({})
  const [editing, setEditing] = useState<Creative | null>(null)
  const [edit, setEdit] = useState<CreativeForm>(emptyForm)
  const { ask, dialog } = useConfirmDialog()

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getCreatives(slug)
      .then((d) => {
        setCrs(d.creatives)
        setQaItems(d.qa_items || [])
        const q: Record<number, Record<string, boolean>> = {}
        d.creatives.forEach((c) => {
          try {
            q[c.id] = JSON.parse(c.qa_json || '{}') as Record<string, boolean>
          } catch {
            q[c.id] = {}
          }
        })
        setQa(q)
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load creative briefs'))
    apiClient
      .getQueue(slug)
      .then((d) => setPosts(d.posts))
      .catch(() => {
        /* from-post picker is best-effort — the manual form still works */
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

  const add = wrap(async () => {
    if (!form.topic.trim()) throw new Error('Topic is required.')
    await apiClient.addCreative(slug, { ...form })
    setForm(emptyForm)
    return 'Creative brief added.'
  })

  const genFromPost = wrap(async () => {
    if (!fromPost) throw new Error('Pick a post first.')
    const d = await apiClient.creativeFromPost(slug, Number(fromPost))
    setFromPost('')
    return `Brief generated from post and linked (brief #${d.id}).`
  })

  const saveQa = wrap(async (c: Creative) => {
    const checks = qa[c.id] || {}
    // Passes only at 12/12 — every QA item ticked.
    const passed = qaItems.length > 0 && qaItems.every(([k]) => checks[k])
    await apiClient.updateCreative(slug, c.id, { qa_json: checks, qa_status: passed ? 'passed' : 'pending' })
    return passed ? 'QA passed — all 12 checks ticked.' : 'QA saved — some checks still open.'
  })

  const setStatus = wrap(async (c: Creative, field: string, value: string) => {
    await apiClient.updateCreative(slug, c.id, { [field]: value })
    return `${field} → ${value}.`
  })

  const saveEdit = wrap(async () => {
    if (!editing) return null
    await apiClient.updateCreative(slug, editing.id, { ...edit })
    setEditing(null)
    return 'Brief updated.'
  })

  const remove = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Delete this creative brief?',
      message: 'The brief and its QA checklist will be deleted. Any post linked to it will be unlinked.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!confirmed) return null
    await apiClient.deleteCreative(slug, id)
    return 'Deleted.'
  })

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Creative Briefs" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Creative Briefs" />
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

  const toggleQa = (cid: number, key: string) =>
    setQa({ ...qa, [cid]: { ...(qa[cid] || {}), [key]: !(qa[cid] || {})[key] } })

  const startEdit = (c: Creative) => {
    setEditing(c)
    setEdit({
      keyword: c.keyword || '',
      topic: c.topic || '',
      headline: c.headline || '',
      supporting_text: c.supporting_text || '',
      cta: c.cta || '',
      brand_notes: c.brand_notes || '',
      visual_concept: c.visual_concept || '',
      offer_info: c.offer_info || '',
    })
  }

  return (
    <>
      {dialog}
      <PageHeader
        title="Creative Briefs"
        subtitle="Every post graphic starts here — a brief from the post, then the 12-point QA checklist before anything is approved."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <h3>Generate brief from a post</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="field" style={{ margin: 0 }}>
            <label>Post</label>
            <select value={fromPost} onChange={(e) => setFromPost(e.target.value)} style={{ minWidth: 280 }}>
              <option value="">— pick a queued post —</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} {p.topic}
                </option>
              ))}
            </select>
          </div>
          <button className="btn primary" onClick={() => void genFromPost()}>
            Generate brief →
          </button>
        </div>
      </div>

      <div className="card">
        <h3>New brief (manual)</h3>
        <div className="form-grid">
          <div className="field">
            <label>Target keyword</label>
            <input
              type="text"
              value={form.keyword}
              onChange={(e) => setForm({ ...form, keyword: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Post topic *</label>
            <input type="text" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} />
          </div>
          <div className="field full">
            <label>Main headline</label>
            <input
              type="text"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
            />
          </div>
          <div className="field full">
            <label>Supporting text</label>
            <textarea
              rows={2}
              value={form.supporting_text}
              onChange={(e) => setForm({ ...form, supporting_text: e.target.value })}
            />
          </div>
          <div className="field">
            <label>CTA</label>
            <input type="text" value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} />
          </div>
          <div className="field">
            <label>Business name / logo notes</label>
            <input
              type="text"
              value={form.brand_notes}
              onChange={(e) => setForm({ ...form, brand_notes: e.target.value })}
            />
          </div>
          <div className="field full">
            <label>Visual concept</label>
            <input
              type="text"
              value={form.visual_concept}
              onChange={(e) => setForm({ ...form, visual_concept: e.target.value })}
            />
          </div>
          <div className="field full">
            <label>Offer information</label>
            <input
              type="text"
              value={form.offer_info}
              onChange={(e) => setForm({ ...form, offer_info: e.target.value })}
            />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" onClick={() => void add()}>
            Add brief
          </button>
        </div>
      </div>

      {crs.length === 0 ? (
        <EmptyState title="No creative briefs" text="Generate one from a queued post, or write one manually above." />
      ) : (
        crs.map((c) => {
          const checks = qa[c.id] || {}
          const done = qaItems.filter(([k]) => checks[k]).length
          return (
            <div className="card" key={c.id}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                <Badge value={c.qa_status} tone={c.qa_status === 'passed' ? 'green' : 'amber'} />
                <Badge value={c.status} tone="indigo" />
                {(c.post_id ?? 0) > 0 && (
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    linked post #{c.post_id}
                  </span>
                )}
                <span className="muted" style={{ fontSize: 12.5 }}>
                  QA {done}/{qaItems.length}
                </span>
                <div className="row-actions" style={{ marginLeft: 'auto' }}>
                  <button className="btn small" onClick={() => startEdit(c)}>
                    Edit
                  </button>
                  <button className="btn small danger" onClick={() => void remove(c.id)}>
                    Delete
                  </button>
                </div>
              </div>
              <div style={{ fontWeight: 650, marginBottom: 4 }}>{c.topic || '—'}</div>
              {c.headline && <div style={{ fontSize: 13.5, marginBottom: 4 }}>{c.headline}</div>}
              <div className="muted" style={{ fontSize: 12.5 }}>
                {[c.keyword && `keyword: ${c.keyword}`, c.cta && `CTA: ${c.cta}`, c.offer_info && `offer: ${c.offer_info}`]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <h3 style={{ marginTop: 14 }}>QA checklist — all 12 must pass</h3>
              <div className="form-grid">
                {qaItems.map(([key, label]) => (
                  <label key={key} className="checkbox-row" style={{ margin: 0 }}>
                    <input type="checkbox" checked={!!checks[key]} onChange={() => toggleQa(c.id, key)} />
                    {label}
                  </label>
                ))}
              </div>
              <div className="form-actions">
                <button className="btn primary" onClick={() => void saveQa(c)}>
                  Save QA
                </button>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) void setStatus(c, 'status', e.target.value)
                  }}
                  style={{ minWidth: 130 }}
                >
                  <option value="">Status…</option>
                  {['draft', 'ready', 'used']
                    .filter((s) => s !== c.status)
                    .map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )
        })
      )}

      {editing && (
        <Modal title="Edit brief" onClose={() => setEditing(null)}>
          <div className="field">
            <label>Target keyword</label>
            <input type="text" value={edit.keyword} onChange={(e) => setEdit({ ...edit, keyword: e.target.value })} />
          </div>
          <div className="field">
            <label>Post topic</label>
            <input type="text" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} />
          </div>
          <div className="field">
            <label>Main headline</label>
            <input
              type="text"
              value={edit.headline}
              onChange={(e) => setEdit({ ...edit, headline: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Supporting text</label>
            <textarea
              rows={2}
              value={edit.supporting_text}
              onChange={(e) => setEdit({ ...edit, supporting_text: e.target.value })}
            />
          </div>
          <div className="field">
            <label>CTA</label>
            <input type="text" value={edit.cta} onChange={(e) => setEdit({ ...edit, cta: e.target.value })} />
          </div>
          <div className="field">
            <label>Business name / logo notes</label>
            <input
              type="text"
              value={edit.brand_notes}
              onChange={(e) => setEdit({ ...edit, brand_notes: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Visual concept</label>
            <input
              type="text"
              value={edit.visual_concept}
              onChange={(e) => setEdit({ ...edit, visual_concept: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Offer information</label>
            <input
              type="text"
              value={edit.offer_info}
              onChange={(e) => setEdit({ ...edit, offer_info: e.target.value })}
            />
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
    </>
  )
}
