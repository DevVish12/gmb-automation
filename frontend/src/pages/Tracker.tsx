import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Activity, SummaryResponse } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, PageHeader, Stat } from '../components/shared'

/**
 * Activity Tracker — the master log of everything done for every client.
 *
 * Each item moves through the 7-stage flow Pending → In Progress →
 * Ready for QA → Approved → Scheduled → Published → Verified; the
 * backend blocks skips, the "Move to" select offers every other stage
 * and the backend refuses the illegal ones.
 *
 * The client filter defaults to the selected client (so Approvals
 * `?client=` deep links land on that client's work); "All clients" is
 * still available in the filter. The old page had no window.confirm
 * calls, so there is nothing to replace here.
 */
interface TrackerForm {
  client_slug: string
  activity: string
  area: string
  owner: string
  due_date: string
  notes: string
  keyword: string
  topic: string
  copy_text: string
  creative: string
  qa_approval: string
  published: string
  proof: string
}

const EMPTY_FORM: TrackerForm = {
  client_slug: '',
  activity: '',
  area: '',
  owner: '',
  due_date: '',
  notes: '',
  keyword: '',
  topic: '',
  copy_text: '',
  creative: '',
  qa_approval: 'pending',
  published: '',
  proof: '',
}

export default function Tracker() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [acts, setActs] = useState<Activity[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [summary, setSummary] = useState<SummaryResponse | null>(null)
  const [fClient, setFClient] = useState('')
  const [fClientPicked, setFClientPicked] = useState(false)
  const [fStatus, setFStatus] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState<TrackerForm>(EMPTY_FORM)
  // Stale-response guard: filter badalte hi purani request ka jawab aaye
  // to use ignore karo — warna purane client ki rows naye filter ke neeche
  // dikhti thi. Har load purana data clear bhi karta hai, taaki stale
  // rows ek pal ke liye bhi galat client ke naam par na dikhen.
  const reqId = useRef(0)

  // Default the filter to the selected client (honours ?client= deep
  // links); once the user picks a filter by hand, leave it alone.
  useEffect(() => {
    if (slug && !fClientPicked) setFClient(slug)
  }, [slug, fClientPicked])

  const load = useCallback(() => {
    const my = ++reqId.current
    setActs([])
    setSummary(null)
    apiClient
      .getTracker(fClient || undefined, fStatus || undefined)
      .then((d) => {
        if (reqId.current !== my) return
        setActs(d.activities)
        setStatuses(d.statuses)
      })
      .catch((e) => {
        if (reqId.current === my) setErr(e instanceof Error ? e.message : 'Could not load the tracker')
      })
    if (fClient) {
      apiClient
        .getSummary(fClient)
        .then((d) => {
          if (reqId.current === my) setSummary(d)
        })
        .catch(() => {
          if (reqId.current === my) setSummary(null)
        })
    }
  }, [fClient, fStatus])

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
    if (!form.activity.trim()) throw new Error('Describe the activity.')
    await apiClient.addTrackerActivity({ ...form, client_slug: form.client_slug || fClient })
    setForm(EMPTY_FORM)
    return 'Activity logged.'
  })

  const transition = wrap(async (id: number, status: string) => {
    const d = await apiClient.transitionActivity(id, status)
    return (typeof d.message === 'string' && d.message) || 'Moved.'
  })

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Activity Tracker" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Activity Tracker" />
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
      <PageHeader
        title="Activity Tracker"
        subtitle="The master log of everything done for every client. Each item moves through Pending → In Progress → Ready for QA → Approved → Scheduled → Published → Verified — skips are blocked."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      {summary && (
        <div className="card">
          <h3>
            Client summary — {summary.labels.length} metrics{' '}
            <span className="sub">PDF Section 8 · all numbers from real work, nothing guessed</span>
          </h3>
          <div className="grid cols-4">
            {summary.labels.map(({ key, label }) => (
              <Stat
                key={key}
                label={label}
                value={Number(summary.summary[key] ?? 0)}
                sub={summary.sources?.[key]}
              />
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h3>Log activity</h3>
        <div className="form-grid">
          <div className="field">
            <label>Client</label>
            <select value={form.client_slug} onChange={(e) => setForm({ ...form, client_slug: e.target.value })}>
              <option value="">—</option>
              {clients.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.business_name || c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Area</label>
            <input
              type="text"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder="e.g. Posts, Reviews, Audit"
            />
          </div>
          <div className="field full">
            <label>Activity *</label>
            <input
              type="text"
              value={form.activity}
              onChange={(e) => setForm({ ...form, activity: e.target.value })}
              placeholder="What was done / needs doing"
            />
          </div>
          <div className="field">
            <label>Owner</label>
            <input type="text" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
          </div>
          <div className="field">
            <label>Due date</label>
            <input
              type="date"
              value={form.due_date}
              onChange={(e) => setForm({ ...form, due_date: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Keyword</label>
            <input
              type="text"
              value={form.keyword}
              onChange={(e) => setForm({ ...form, keyword: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Topic</label>
            <input type="text" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} />
          </div>
          <div className="field full">
            <label>Copy</label>
            <input
              type="text"
              value={form.copy_text}
              onChange={(e) => setForm({ ...form, copy_text: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Creative</label>
            <input
              type="text"
              value={form.creative}
              onChange={(e) => setForm({ ...form, creative: e.target.value })}
            />
          </div>
          <div className="field">
            <label>QA approval</label>
            <select value={form.qa_approval} onChange={(e) => setForm({ ...form, qa_approval: e.target.value })}>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="changes-needed">Changes needed</option>
            </select>
          </div>
          <div className="field">
            <label>Published</label>
            <input
              type="text"
              value={form.published}
              onChange={(e) => setForm({ ...form, published: e.target.value })}
              placeholder="date or link"
            />
          </div>
          <div className="field full">
            <label>Proof</label>
            <input
              type="text"
              value={form.proof}
              onChange={(e) => setForm({ ...form, proof: e.target.value })}
              placeholder="post URL / screenshot link"
            />
          </div>
          <div className="field full">
            <label>Notes</label>
            <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" onClick={() => void add()}>
            Log activity
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          Activity log{' '}
          <span className="sub">
            {acts.length} {acts.length === 1 ? 'row' : 'rows'}
            {fClient ? ` · ${clients.find((c) => c.slug === fClient)?.business_name || fClient}` : ' · all clients'}
          </span>
        </h3>
        <div className="form-grid">
          <div className="field">
            <label>Client</label>
            <select
              value={fClient}
              onChange={(e) => {
                setFClient(e.target.value)
                setFClientPicked(true)
              }}
            >
              <option value="">All clients</option>
              {clients.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.business_name || c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Status</label>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        {acts.length === 0 ? (
          <EmptyState title="Nothing logged" text="Activity appears here as you work — or log one manually above." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Client</th>
                  <th>Area</th>
                  <th>Keyword</th>
                  <th>Topic</th>
                  <th>Copy</th>
                  <th>Creative</th>
                  <th>QA</th>
                  <th>Published</th>
                  <th>Proof</th>
                  <th>Owner</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Move to</th>
                </tr>
              </thead>
              <tbody>
                {acts.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.activity}</strong>
                      {a.notes && (
                        <>
                          <br />
                          <span className="muted">{a.notes}</span>
                        </>
                      )}
                    </td>
                    <td className="muted">{a.client_slug}</td>
                    <td>
                      <Badge value={a.area || '—'} tone={a.area ? 'indigo' : 'slate'} />
                    </td>
                    <td className="muted">{a.keyword || '—'}</td>
                    <td className="muted">{a.topic || '—'}</td>
                    <td className="muted">{a.copy_text || '—'}</td>
                    <td className="muted">{a.creative || '—'}</td>
                    <td>
                      <Badge value={a.qa_approval || 'pending'} />
                    </td>
                    <td className="muted">{a.published || '—'}</td>
                    <td>
                      {a.proof ? (
                        <a href={a.proof} target="_blank" rel="noreferrer">
                          proof
                        </a>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{a.owner || '—'}</td>
                    <td>{a.due_date || '—'}</td>
                    <td>
                      <Badge value={a.status} />
                    </td>
                    <td>
                      <select
                        className="move-select"
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) void transition(a.id, e.target.value)
                        }}
                      >
                        <option value="">—</option>
                        {statuses
                          .filter((s) => s !== a.status)
                          .map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                      </select>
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
