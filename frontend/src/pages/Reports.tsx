import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient, reportUrl } from '../api/client'
import type { Client, PerformanceResponse, ReportItem } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, ConnDot, EmptyState, Loading, PageHeader, Stat } from '../components/shared'

/**
 * Reports — bi-weekly or monthly client reports: profile performance,
 * what was done, and the plan for next period. Numbers come from Google
 * or manual entry, always labeled.
 *
 * The "Historical performance" card is read-only live data from Google
 * (180 days, no report compile needed) and only shows for connected
 * clients. All copy on this page is plain English.
 */
type PerfState = { state: 'loading' } | { state: 'ok'; data: PerformanceResponse } | { state: 'error'; reason: string }

interface ReportForm {
  period_start: string
  period_end: string
  use_api: boolean
  perf: Record<string, string>
  activity: Record<string, string>
  seo: { keywords_targeted: string; new_opportunities: string; competitor_notes: string }
  next_plan: {
    changes: string
    keywords: string
    services: string
    topics: string
    offers: string
    visuals: string
    optimizations: string
  }
}

const EMPTY_FORM: ReportForm = {
  period_start: '',
  period_end: '',
  use_api: false,
  perf: {},
  activity: {},
  seo: { keywords_targeted: '', new_opportunities: '', competitor_notes: '' },
  next_plan: { changes: '', keywords: '', services: '', topics: '', offers: '', visuals: '', optimizations: '' },
}

export default function Reports() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [client, setClient] = useState<Client | null>(null)
  const [reps, setReps] = useState<ReportItem[]>([])
  const [perfKeys, setPerfKeys] = useState<string[]>([])
  const [actKeys, setActKeys] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)
  const [perfLive, setPerfLive] = useState<PerfState | null>(null)
  const [f, setF] = useState<ReportForm>(EMPTY_FORM)

  const load = useCallback(() => {
    if (!slug) return
    Promise.all([apiClient.getClient(slug), apiClient.getReports(slug)])
      .then(([c, r]) => {
        setClient(c.client)
        setReps(r.reports)
        setPerfKeys(r.perf_keys)
        setActKeys(r.act_keys)
        if (c.client?.connected) {
          setPerfLive({ state: 'loading' })
          apiClient
            .getReportPerformance(slug)
            .then((d) => setPerfLive({ state: 'ok', data: d }))
            .catch((e) => setPerfLive({ state: 'error', reason: e instanceof Error ? e.message : 'Could not load live stats' }))
        } else {
          setPerfLive(null)
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load reports'))
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const setP = (k: string, v: string) => setF({ ...f, perf: { ...f.perf, [k]: v } })
  const setA = (k: string, v: string) => setF({ ...f, activity: { ...f.activity, [k]: v } })
  const setS = (k: keyof ReportForm['seo'], v: string) => setF({ ...f, seo: { ...f.seo, [k]: v } })
  const setN = (k: keyof ReportForm['next_plan'], v: string) =>
    setF({ ...f, next_plan: { ...f.next_plan, [k]: v } })

  const compile = async () => {
    setErr('')
    setOk('')
    if (!f.period_start || !f.period_end) {
      setErr('Pick a period start and end date.')
      return
    }
    setBusy(true)
    try {
      const d = await apiClient.compileReport(slug, {
        period_start: f.period_start,
        period_end: f.period_end,
        use_api: f.use_api,
        perf: f.perf,
        activity: f.activity,
        seo: f.seo,
        next_plan: {
          ...f.next_plan,
          changes: f.next_plan.changes
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        },
      })
      setOk('Report compiled — opening it now.')
      window.open(reportUrl(d.id), '_blank')
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not compile the report')
    }
    setBusy(false)
  }

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Reports" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Reports" />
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

  const pretty = (k: string) =>
    k
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Bi-weekly or monthly client reports — profile performance, what was done, and the plan for next period. Numbers come from Google or your manual entry, always labeled."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      {client?.connected && perfLive && (
        <div className="card">
          <h3>
            Historical performance — live from Google{' '}
            <span className="sub">Historical SEO data, shown without compiling a report</span>
          </h3>
          {perfLive.state === 'loading' && <Loading text="Loading live stats from Google…" />}
          {perfLive.state === 'ok' && (
            <>
              <div className="grid cols-3 below">
                <Stat label="Profile views" value={perfLive.data.stats.impressions} sub="Search + Maps" />
                <Stat label="Search views" value={perfLive.data.stats.search_views} sub="Google Search" />
                <Stat label="Maps views" value={perfLive.data.stats.maps_views} sub="Google Maps" />
                <Stat label="Website clicks" value={perfLive.data.stats.website_clicks} sub="Website visits" />
                <Stat label="Calls" value={perfLive.data.stats.calls} sub="Call clicks" />
                <Stat label="Direction requests" value={perfLive.data.stats.directions} sub="Directions" />
              </div>
              <p className="muted">
                Period: {perfLive.data.period?.start} → {perfLive.data.period?.end} ({perfLive.data.days} days) ·
                Source: <Badge value="API" /> Live from Google
              </p>
            </>
          )}
          {perfLive.state === 'error' && (
            <Alert kind="error">Live stats are not available: {perfLive.reason}</Alert>
          )}
        </div>
      )}

      <div className="card">
        <h3>Compile new report</h3>
        <div className="form-grid">
          <div className="field">
            <label>Period start *</label>
            <input
              type="date"
              value={f.period_start}
              onChange={(e) => setF({ ...f, period_start: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Period end *</label>
            <input type="date" value={f.period_end} onChange={(e) => setF({ ...f, period_end: e.target.value })} />
          </div>
        </div>
        {client?.connected && (
          <label className="checkbox-row spaced">
            <input type="checkbox" checked={f.use_api} onChange={(e) => setF({ ...f, use_api: e.target.checked })} />
            Pull performance numbers live from Google <ConnDot connected />
          </label>
        )}
        <h3 className="spaced">
          Profile performance{' '}
          <span className="sub">Leave blank what you don’t know — blanks stay blank, never guessed</span>
        </h3>
        <div className="form-grid">
          {perfKeys.map((k) => (
            <div className="field" key={k}>
              <label>{pretty(k)}</label>
              <input type="text" value={f.perf[k] || ''} onChange={(e) => setP(k, e.target.value)} />
            </div>
          ))}
        </div>
        <h3 className="spaced">
          Activity this period{' '}
          <span className="sub">Blank chhodo to tracker se auto bhar jayega (source: tracker) — apna number daalo to wahi chalega</span>
        </h3>
        <div className="form-grid">
          {actKeys.map((k) => (
            <div className="field" key={k}>
              <label>{pretty(k)}</label>
              <input type="text" value={f.activity[k] || ''} onChange={(e) => setA(k, e.target.value)} />
            </div>
          ))}
        </div>
        <h3 className="spaced">
          SEO notes{' '}
          <span className="sub">Keywords targeted aur competitor notes blank hon to tracker se auto bhar jayenge</span>
        </h3>
        <div className="form-grid">
          <div className="field">
            <label>Keywords targeted</label>
            <textarea rows={2} value={f.seo.keywords_targeted} onChange={(e) => setS('keywords_targeted', e.target.value)} />
          </div>
          <div className="field">
            <label>New opportunities</label>
            <textarea rows={2} value={f.seo.new_opportunities} onChange={(e) => setS('new_opportunities', e.target.value)} />
          </div>
          <div className="field full">
            <label>Competitor observations</label>
            <textarea rows={2} value={f.seo.competitor_notes} onChange={(e) => setS('competitor_notes', e.target.value)} />
          </div>
        </div>
        <h3 className="spaced">Next period plan</h3>
        <div className="form-grid">
          <div className="field full">
            <label>What was completed / what changed (one per line)</label>
            <textarea rows={3} value={f.next_plan.changes} onChange={(e) => setN('changes', e.target.value)} />
          </div>
          <div className="field">
            <label>Keywords to target</label>
            <input type="text" value={f.next_plan.keywords} onChange={(e) => setN('keywords', e.target.value)} />
          </div>
          <div className="field">
            <label>Services to promote</label>
            <input type="text" value={f.next_plan.services} onChange={(e) => setN('services', e.target.value)} />
          </div>
          <div className="field">
            <label>Content topics</label>
            <input type="text" value={f.next_plan.topics} onChange={(e) => setN('topics', e.target.value)} />
          </div>
          <div className="field">
            <label>Offers / promotions</label>
            <input type="text" value={f.next_plan.offers} onChange={(e) => setN('offers', e.target.value)} />
          </div>
          <div className="field full">
            <label>Visual content needed</label>
            <input type="text" value={f.next_plan.visuals} onChange={(e) => setN('visuals', e.target.value)} />
          </div>
          <div className="field full">
            <label>Profile optimization tasks</label>
            <input type="text" value={f.next_plan.optimizations} onChange={(e) => setN('optimizations', e.target.value)} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy} onClick={() => void compile()}>
            {busy ? 'Compiling…' : 'Compile report'}
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          Past reports <span className="sub">{reps.length}</span>
        </h3>
        {reps.length === 0 ? (
          <EmptyState title="No reports yet" text="Compile your first report above." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Created</th>
                  <th>Data sources</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {reps.map((r) => {
                  const sources = JSON.parse(r.sources_json || '{}') as Record<string, string>
                  const entries = Object.entries(sources).slice(0, 4)
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {r.period_start} → {r.period_end}
                        </strong>
                      </td>
                      <td className="muted">{r.created_at}</td>
                      <td>
                        {entries.length > 0 ? (
                          <span className="row-actions">
                            {entries.map(([k, v]) => (
                              <Badge key={k} value={v} />
                            ))}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <a className="btn small" href={reportUrl(r.id)} target="_blank" rel="noreferrer">
                          Open
                        </a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
