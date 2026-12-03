import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiClient } from '../api/client'
import { Alert } from '../components/shared'

type Tab = 'login' | 'register'

/**
 * Login / register page (Phase 3 Group A, TypeScript).
 *
 * Registration is invite-only when a super admin closed it: the server
 * enforces the gate (POST /api/auth/register returns 403), and this page
 * reads the public `registration_open` flag from /api/status so the
 * register form is hidden instead of failing after submit. The first
 * account on a fresh server is always allowed (it becomes super admin).
 */
export default function Login() {
  // Landing page CTAs link here with ?tab=register so "Try the free demo"
  // opens the register form directly. No other behaviour change.
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'register' ? 'register' : 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  /** null while loading; true = anyone may register, false = invite-only. */
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null)

  useEffect(() => {
    apiClient
      .getStatus()
      .then((s) => setRegistrationOpen(s.registration_open ?? true))
      .catch(() => setRegistrationOpen(true))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (tab === 'register') {
        await apiClient.post('/auth/register', { name, email, password })
      } else {
        await apiClient.post('/auth/login', { email, password })
      }
      window.location.href = '/'
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Something went wrong')
      setBusy(false)
    }
  }

  const google = async () => {
    setErr('')
    try {
      const d = await apiClient.get<{ authorization_url: string }>('/auth/google')
      window.location.href = d.authorization_url
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Google sign-in failed')
    }
  }

  const canRegister = registrationOpen !== false

  return (
    <div className="login-page">
      <Link className="login-back" to="/">
        ← Back to home
      </Link>
      <div className="login-brand">
        <span className="login-logo">G</span>
        <h1>GMB Automation</h1>
        <p>Local SEO, on autopilot</p>
      </div>
      <div className="login-card">
        <h2>{tab === 'register' ? 'Create account' : 'Sign in'}</h2>
        <p className="muted">
          {tab === 'register'
            ? 'First account on this server becomes super admin.'
            : 'First account on this server becomes super admin. No limit on accounts.'}
        </p>
        <Alert kind="error">{err}</Alert>
        {!canRegister && (
          <Alert kind="warn">
            Registration is closed — this server is invite-only. Ask a super admin for an account.
          </Alert>
        )}
        <form onSubmit={submit}>
          <div className="form-grid">
            {tab === 'register' && (
              <div className="field full">
                <label>Name</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
              </div>
            )}
            <div className="field full">
              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>
            <div className="field full">
              <label>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 6 characters" required />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? 'Please wait…' : tab === 'register' ? 'Create account' : 'Sign in'}
            </button>
          </div>
        </form>
        <div className="login-divider">— or —</div>
        <button className="btn" style={{ width: '100%' }} onClick={google}>
          Continue with Google
        </button>
        <p className="muted" style={{ marginTop: 16 }}>
          {tab === 'register' ? (
            <>
              Already have an account?{' '}
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  setTab('login')
                }}
              >
                Sign in
              </a>
            </>
          ) : canRegister ? (
            <>
              No account yet?{' '}
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  setTab('register')
                }}
              >
                Create one
              </a>
            </>
          ) : (
            <>No account yet? Registration is closed on this server.</>
          )}
        </p>
        <p className="login-legal muted">
          <Link to="/privacy-policy">Privacy Policy</Link>
          {' · '}
          <Link to="/terms">Terms of Service</Link>
        </p>
      </div>
    </div>
  )
}
