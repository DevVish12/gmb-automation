import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { PipelineResponse } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { usePageClient } from '../hooks/usePageClient'
import { Alert, Badge, EmptyState, Loading, PageHeader, Stat } from '../components/shared'
import type { BadgeTone } from '../components/shared'

/**
 * Pipeline — the full post-onboarding workflow in order, onboarding to
 * reporting, then the next cycle. 17 PDF stages + the next-cycle marker
 * = 18 rows, every stage derived from real work by the backend
 * (gmb/workflow.py `pipeline_status`) — nothing here is typed by hand.
 *
 * Lives in the "Workflow" nav group with the Activity Tracker: the
 * pipeline is the plan, the tracker is the work log.
 */
const TONE: Record<string, BadgeTone> = { done: 'green', 'in-progress': 'amber', 'not-started': 'slate' }
const LABEL: Record<string, string> = { done: 'Done', 'in-progress': 'In progress', 'not-started': 'Not started' }

export default function Pipeline() {
  const { clients, loading: clientsLoading, error: clientsError } = useClientContext()
  const slug = usePageClient()
  const [pl, setPl] = useState<PipelineResponse | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(() => {
    if (!slug) return
    apiClient
      .getPipeline(slug)
      .then(setPl)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load the pipeline'))
  }, [slug])

  useEffect(() => {
    load()
  }, [load])

  const pageErr = clientsError || err
  if (pageErr) {
    return (
      <>
        <PageHeader title="Pipeline" />
        <Alert kind="error">{pageErr}</Alert>
      </>
    )
  }
  if (clientsLoading) return <Loading />
  if (!clients.length) {
    return (
      <>
        <PageHeader title="Pipeline" />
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
        title="Pipeline"
        subtitle="The full post-onboarding workflow in order — onboarding to reporting, then the next cycle. Every stage is derived from real work, not typed by hand."
      />
      <Alert kind="error">{err}</Alert>

      {pl && (
        <div className="grid cols-3 below">
          <Stat label="Stages done" value={`${pl.done}/${pl.total}`} sub="across the whole workflow" />
          <Stat
            label="In progress"
            value={pl.stages.filter((s) => s.state === 'in-progress').length}
            sub="stages with work underway"
          />
          <Stat
            label="Not started"
            value={pl.stages.filter((s) => s.state === 'not-started').length}
            sub="stages still waiting"
          />
        </div>
      )}

      <div className="card">
        {!pl ? (
          <Loading />
        ) : pl.stages.length === 0 ? (
          <EmptyState title="No pipeline data" text="Pick a client above." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Stage</th>
                  <th>Status</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {pl.stages.map((s, i) => (
                  <tr key={s.key}>
                    <td className="muted">{i + 1}</td>
                    <td>
                      <strong>{s.title}</strong>
                    </td>
                    <td>
                      <Badge value={LABEL[s.state] || s.state} tone={TONE[s.state] || 'slate'} />
                    </td>
                    <td className="muted">{s.detail}</td>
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
