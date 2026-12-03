import React from 'react'
import { Link } from 'react-router-dom'
import { Alert, PageHeader } from '../components/ui'

export default function GoLive() {
  return (
    <>
      <PageHeader
        title="Go Live checklist"
        subtitle="Dry-run is locked ON until every item below is done. There is no switch — the lock is removed with a code change, only after this checklist is complete."
      />

      <Alert kind="warn">While dry-run is locked ON, nothing publishes to Google — no posts, no review replies, no media uploads. That is the safety lock, not a bug. Do not work around it.</Alert>

      <div className="card">
        <h3>1. Google Cloud project ready</h3>
        <ul style={{ fontSize: 13.5, color: '#334155', paddingLeft: 18, margin: 0 }}>
          <li style={{ marginBottom: 6 }}>Cloud project created, project <strong>number</strong> noted (dashboard → Project Info — the number, not the ID).</li>
          <li style={{ marginBottom: 6 }}>These 4 APIs enabled: My Business Account Management, My Business Business Information, Business Profile Performance, My Business Notifications. (The legacy v4 API for posts, reviews &amp; media comes automatically with Basic Access approval.)</li>
          <li>OAuth client ID created (type: Web application) with the exact redirect URI <code>https://gmb-demo.duckdns.org/oauth/callback</code>.</li>
        </ul>
      </div>

      <div className="card">
        <h3>2. OAuth app — test users, then publish</h3>
        <ul style={{ fontSize: 13.5, color: '#334155', paddingLeft: 18, margin: 0 }}>
          <li style={{ marginBottom: 6 }}>While the OAuth app is in <strong>Testing</strong> mode, only added test users can connect. Add the profile owner’s Google email under Audience → Test users.</li>
          <li style={{ marginBottom: 6 }}>Owner-present connect: the owner is a test user, you connect with your super-admin login, the owner picks their account in the popup and Allows. No Manager invite needed for Connect itself.</li>
          <li>Publish the OAuth app when ready — publishing removes the test-user limit.</li>
        </ul>
      </div>

      <div className="card">
        <h3>3. Basic Access re-application</h3>
        <ul style={{ fontSize: 13.5, color: '#334155', paddingLeft: 18, margin: 0 }}>
          <li style={{ marginBottom: 6 }}>Qualifying client: <strong>TBM (The Branding Media)</strong> — its profile is the one named in the form.</li>
          <li style={{ marginBottom: 6 }}>That profile must be <strong>verified and active for 60+ days</strong>, with a <strong>live business website</strong> and all fields complete.</li>
          <li style={{ marginBottom: 6 }}>The client adds your Google account as <strong>Manager</strong> on that profile; wait until the invite is accepted and the role shows.</li>
          <li style={{ marginBottom: 6 }}><strong>You</strong> (the agency) submit the “Application for Basic API Access” form with <strong>your Cloud project number</strong> — the client does not submit. Full checklist: <code>docs/gbp-reapplication-checklist.md</code> in the repo.</li>
          <li>Approval usually takes a few days to ~2 weeks. Until approval, the API quota stays at zero, so every live call fails — that is normal, not an error.</li>
        </ul>
      </div>

      <div className="card">
        <h3>4. Check approval in Cloud Console</h3>
        <p style={{ fontSize: 13.5, color: '#334155', margin: 0 }}>Cloud Console → APIs &amp; Services → Quotas. Before approval the quota is zero and live calls fail. After approval, quota appears there and live calls start working. Do not go further until you see it.</p>
      </div>

      <div className="card">
        <h3>5. First live test — one client only</h3>
        <ul style={{ fontSize: 13.5, color: '#334155', paddingLeft: 18, margin: 0 }}>
          <li style={{ marginBottom: 6 }}>Connect the client (owner-present connect, step 2) and check the Clients page shows green “Connected”.</li>
          <li style={{ marginBottom: 6 }}>Run an Audit, add 2–4 keywords, generate a Calendar, approve one draft.</li>
          <li style={{ marginBottom: 6 }}>With the client’s auto-publish OFF, publish that one approved post and verify it on business.google.com — the post must really be visible there.</li>
          <li style={{ marginBottom: 6 }}>Test one review reply the same way, and check Reports pulls numbers from Google.</li>
          <li>Only when all three tests pass (post + reply + numbers), move to the next client. Never go live for all clients at once.</li>
        </ul>
      </div>

      <div className="card">
        <h3>6. Only then — remove the lock</h3>
        <p style={{ fontSize: 13.5, color: '#334155', margin: '0 0 10px' }}>When every item above is done, a developer removes the dry-run lock with a code change (there is no Settings switch). Until then, dry-run stays ON and the tool keeps working in manual mode: drafts, approvals, reports — publish manually on business.google.com.</p>
        <p style={{ margin: 0 }}><Link to="/help">Help &amp; Setup →</Link> · <Link to="/settings">Settings →</Link></p>
      </div>
    </>
  )
}
