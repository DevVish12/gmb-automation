import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { SettingsClient, SettingsResponse } from '../api/client'
import { Alert, Badge, Loading, PageHeader, useConfirmDialog } from '../components/shared'

/**
 * Settings (Phase 3 Group E, was Settings.jsx) — typed client + shared
 * components. Both `window.confirm` calls (auto-publish ON, demo reset)
 * are now ConfirmDialog.
 *
 * The dry-run lock is kept EXACTLY as Phase 1 built it: the backend
 * forces dry_run=True and reports locked:true; this page shows
 * "Dry-run mode — LOCKED ON" with the explanation + Go Live link.
 * There is no working toggle here and this migration adds none.
 */
export default function Settings() {
  const [s, setS] = useState<SettingsResponse | null>(null)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const { ask, dialog } = useConfirmDialog()

  const load = () => apiClient.getSettings().then(setS).catch((e) => setErr(e instanceof Error ? e.message : 'Could not load settings'))
  useEffect(() => {
    load()
  }, [])

  const toggleAuto = async (c: SettingsClient, val: boolean) => {
    setErr('')
    setOk('')
    try {
      if (
        val &&
        !(await ask({
          title: 'Turn auto-publish ON?',
          message: `Auto-publish for ${c.name}? Approved posts go live WITHOUT per-post review.`,
        }))
      )
        return
      await apiClient.setAutoPublish(c.slug, val)
      setOk(val ? `Auto-publish ON for ${c.name}.` : `Auto-publish OFF for ${c.name}.`)
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update auto-publish')
    }
  }

  const seedDemo = async (reset: boolean) => {
    setErr('')
    setOk('')
    try {
      if (
        reset &&
        !(await ask({
          title: 'Reset demo data?',
          message: 'The demo client and ALL its local data will be deleted and recreated fresh.',
          confirmLabel: 'Reset demo data',
          danger: true,
        }))
      )
        return
      const r = await apiClient.seedDemo(reset)
      setOk(
        `Demo client "${r.name}" ready — ${r.keywords} keywords, ${r.queue_drafts} drafts, ${r.reviews} reviews, audit score ${r.audit_score}. Open the Clients page to explore.`,
      )
      load()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not seed demo data')
    }
  }

  if (!s) return <Loading />

  const ig = s.integrations ?? { dataforseo: false, openai: false }

  return (
    <>
      {dialog}
      <PageHeader
        title="Settings"
        subtitle="Safety switches and integrations. When in doubt, leave dry-run ON — it's the seatbelt."
      />
      <Alert kind="error">{err}</Alert>
      <Alert kind="success">{ok}</Alert>

      <div className="card">
        <h3>
          Safety <span className="sub">These protect your clients' public Google profiles</span>
        </h3>
        <p className="lock-line">
          Dry-run mode <Badge value="LOCKED ON" tone="amber" />
        </p>
        <p className="muted note-text">
          Locked ON: the platform prepares everything — drafts, schedules, reply text — but never touches Google. There
          is no switch to turn it off; that is on purpose, so nothing can publish by mistake. See the{' '}
          <Link to="/go-live">Go Live checklist</Link> for what must be true before live publishing.
        </p>
      </div>

      <div className="card">
        <h3>Integrations</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Integration</th>
                <th>Status</th>
                <th>What it enables</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Google Business Profile API</strong>
                </td>
                <td>
                  <Badge value="Dry-run" tone="amber" />
                </td>
                <td className="muted">
                  Publishing posts, review replies, photo uploads, live audits &amp; performance data. Needs the{' '}
                  <Link to="/help">live setup</Link>.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>DataForSEO</strong>
                </td>
                <td>
                  {ig.dataforseo ? <Badge value="Configured" tone="green" /> : <Badge value="Not configured" tone="slate" />}
                </td>
                <td className="muted">
                  Keyword ideas and competitor Maps lookup. Set <code>DATAFORSEO_LOGIN</code> /{' '}
                  <code>DATAFORSEO_PASSWORD</code> env vars, then restart.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>OpenAI</strong>
                </td>
                <td>
                  {ig.openai ? <Badge value="Configured" tone="green" /> : <Badge value="Not configured" tone="slate" />}
                </td>
                <td className="muted">
                  Polishes AI-generated post drafts. Set the <code>OPENAI_API_KEY</code> env var, then restart. Optional.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>
          Demo data <span className="sub">For testing &amp; client demos — purely local, never touches Google</span>
        </h3>
        <p className="muted note-text below">
          Creates a realistic demo client (<strong>Sharma Dental Clinic</strong>, Pune) with audit, keywords, content
          calendar, queue drafts, reviews, media, competitors and tracker history — so every page has something to
          show. All data is clearly dummy.
        </p>
        <div className="btn-row">
          <button className="btn primary" onClick={() => seedDemo(false)}>
            Add demo client
          </button>
          <button className="btn" onClick={() => seedDemo(true)}>
            Reset demo data
          </button>
        </div>
      </div>

      <div className="card">
        <h3>
          Per-client auto-publish{' '}
          <span className="sub">Default OFF — only enable when you fully trust the flow for that client</span>
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Google</th>
                <th>Auto-publish</th>
              </tr>
            </thead>
            <tbody>
              {(s.clients || []).map((c) => (
                <tr key={c.slug}>
                  <td>
                    <strong>{c.name}</strong>
                  </td>
                  <td>
                    {c.connected ? <Badge value="Connected" tone="green" /> : <Badge value="Not connected" tone="slate" />}
                  </td>
                  <td>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={!!c.auto_publish}
                        onChange={(e) => toggleAuto(c, e.target.checked)}
                      />
                      <span className="muted">
                        {c.auto_publish ? 'On — posts go live automatically' : 'Off — every post needs approval'}
                      </span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted note-text above">
          Green “Connected” means the tool can READ from Google (profile, performance data where available) — it does
          NOT mean it can publish. While dry-run is ON, auto-publish ON for a client still publishes nothing.
        </p>
      </div>
    </>
  )
}
