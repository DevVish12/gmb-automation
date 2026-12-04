import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { Optimization } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, PageHeader, useConfirmDialog } from '../components/shared'

const TYPE_LABEL: Record<string, string> = { category: 'Category', service: 'Service', description: 'Description' }
const STATUSES = ['proposed', 'approved', 'applied', 'rejected']
const GROUPS = ['category', 'service', 'description']

interface OptimizationForm {
  opt_type: string
  item_name: string
  current_value: string
  proposed_value: string
  keywords: string
  priority: string
  notes: string
}

const EMPTY_FORM: OptimizationForm = {
  opt_type: 'category',
  item_name: '',
  current_value: '',
  proposed_value: '',
  keywords: '',
  priority: 'Medium',
  notes: '',
}

export default function Optimizations() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [opts, setOpts] = useState<Optimization[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState<OptimizationForm>(EMPTY_FORM)
  const { ask, dialog } = useConfirmDialog()

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getOptimizations(slug)
      .then((d) => setOpts(d.optimizations))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load optimizations'))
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
    if (!form.item_name.trim() || !form.proposed_value.trim()) throw new Error('Item name and proposed value are required.')
    await apiClient.addOptimization(slug, { ...form })
    setForm(EMPTY_FORM)
    return 'Optimization proposal added.'
  })

  const setStatus = wrap(async (id: number, status: string) => {
    await apiClient.updateOptimization(slug, id, { status })
    return `Status → ${status}.`
  })

  const remove = wrap(async (id: number) => {
    const confirmed = await ask({
      title: 'Delete this proposal?',
      message: 'The proposal will be removed. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!confirmed) return null
    await apiClient.deleteOptimization(slug, id)
    return 'Deleted.'
  })

  const apply = wrap(async (o: Optimization) => {
    const confirmed = await ask({
      title: 'Apply this to Google now?',
      message:
        'The live Business Profile changes right away. Category or description changes can trigger re-verification by Google. Only approved proposals can be applied, and the backend refuses while dry-run is ON.',
      confirmLabel: 'Apply to Google',
    })
    if (!confirmed) return null
    const d = await apiClient.applyOptimization(slug, o.id)
    return (typeof d.message === 'string' && d.message) || 'Applied to Google.'
  })

  if (clientsLoading && !clientsError) return <Loading />
  if (clientsError)
    return (
      <>
        <PageHeader title="Profile Optimizations" />
        <Alert kind="error">{clientsError}</Alert>
      </>
    )
  if (!clients.length)
    return (
      <>
        <PageHeader title="Profile Optimizations" />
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

  return (
    <>
      {dialog}
      <PageHeader
        title="Profile Optimizations"
        subtitle="Category, service and description improvements — proposed here, approved by a human, then applied to Google from here (approved proposals only; the backend refuses while dry-run is ON) or by hand on Google."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <h3>Propose an optimization</h3>
        <div className="form-grid">
          <div className="field">
            <label>Type</label>
            <select value={form.opt_type} onChange={(e) => setForm({ ...form, opt_type: e.target.value })}>
              {GROUPS.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Item name *</label>
            <input
              type="text"
              value={form.item_name}
              onChange={(e) => setForm({ ...form, item_name: e.target.value })}
              placeholder="e.g. Primary category, Root Canal, Business description"
            />
          </div>
          <div className="field">
            <label>Current value</label>
            <input type="text" value={form.current_value} onChange={(e) => setForm({ ...form, current_value: e.target.value })} />
          </div>
          <div className="field">
            <label>Proposed value *</label>
            <input type="text" value={form.proposed_value} onChange={(e) => setForm({ ...form, proposed_value: e.target.value })} />
          </div>
          <div className="field">
            <label>Keywords</label>
            <input
              type="text"
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              placeholder="comma separated"
            />
          </div>
          <div className="field">
            <label>Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {['High', 'Medium', 'Low'].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="field full">
            <label>Notes</label>
            <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" onClick={add}>
            Add proposal
          </button>
        </div>
      </div>

      {GROUPS.map((t) => {
        const mine = opts.filter((o) => o.opt_type === t)
        return (
          <div className="card" key={t}>
            <h3>
              {TYPE_LABEL[t]} optimization <span className="sub">{mine.length}</span>
            </h3>
            {mine.length === 0 ? (
              <EmptyState title={`No ${t} proposals`} text="Add one above — every proposal needs human approval before it is applied." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Current</th>
                      <th>Proposed</th>
                      <th>Keywords</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Move to</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {mine.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.item_name}</strong>
                          {o.notes && (
                            <>
                              <br />
                              <span className="muted">{o.notes}</span>
                            </>
                          )}
                        </td>
                        <td className="muted">{o.current_value || '—'}</td>
                        <td>{o.proposed_value}</td>
                        <td className="muted">{o.keywords || '—'}</td>
                        <td>
                          <Badge value={o.priority} />
                        </td>
                        <td>
                          <Badge value={o.status} />
                        </td>
                        <td>
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) setStatus(o.id, e.target.value)
                            }}
                            style={{ minWidth: 120 }}
                          >
                            <option value="">—</option>
                            {STATUSES.filter((s) => s !== o.status).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button className="btn small danger" onClick={() => remove(o.id)}>
                            Delete
                          </button>
                          {o.status === 'approved' && (
                            <button className="btn small success" onClick={() => void apply(o)}>
                              Apply to Google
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
        )
      })}
    </>
  )
}
