import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { apiClient, getMode, setMode } from '../api/client'
import type { Operator, StatusResponse, ViewMode } from '../api/client'
import { useClientContext } from '../context/ClientContext'
import { Icons } from './icons.tsx'
import type { IconName } from './icons.tsx'

/**
 * App shell (Phase 2, TypeScript) — grouped sidebar, one client switcher,
 * honest dry-run state. All pages are TypeScript now (Phase 3 finished
 * in Group E) and render inside it via <Outlet />.
 *
 * Sidebar: 3 top-level items (Dashboard, Clients, Approvals) + collapsible groups.
 * With every group collapsed only 8 rows show (Dashboard, Clients,
 * Approvals, 4 group headers, Admin for super admins) — under the 12-item cap. The
 * group holding the active page opens automatically. Every item has a
 * DISTINCT icon (see components/icons.tsx).
 */

interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

interface NavGroup {
  id: string
  label: string
  items: NavItem[]
}

const TOP_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/clients', label: 'Clients', icon: 'clients' },
  // Phase 3 Group A: Approvals inbox — top-level (not buried in Publish)
  // so waiting work is one click away. 3 top-level + 4 group headers
  // (+ Admin) = 8 rows collapsed, still under the 12-item cap.
  { to: '/approvals', label: 'Approvals', icon: 'approvals' },
]

const GROUPS: NavGroup[] = [
  {
    id: 'publish',
    label: 'Publish',
    // Real flow order: calendar → brief/QA → approve/schedule/publish.
    items: [
      { to: '/calendar', label: 'Content Calendar', icon: 'calendar' },
      { to: '/creatives', label: 'Creative Briefs', icon: 'creatives' },
      { to: '/queue', label: 'Content Queue', icon: 'queue' },
      { to: '/reviews', label: 'Reviews', icon: 'reviews' },
      { to: '/media', label: 'Photos & Videos', icon: 'media' },
    ],
  },
  {
    id: 'analyze',
    label: 'Analyze',
    // Phase 3 Group C: the old "Optimize" group is folded in here —
    // audit / keywords / optimizations are analysis of the profile,
    // and Competitors (Group D) belongs with them.
    items: [
      { to: '/audit', label: 'Profile Audit', icon: 'audit' },
      { to: '/keywords', label: 'Keywords', icon: 'keywords' },
      { to: '/optimization', label: 'Profile Optimizations', icon: 'optimization' },
      { to: '/competitors', label: 'Competitors', icon: 'competitors' },
      { to: '/reports', label: 'Reports', icon: 'reports' },
    ],
  },
  {
    id: 'workflow',
    label: 'Workflow',
    // Phase 3 Group D: the tracker is the work log and the pipeline is
    // the plan — they belong together, apart from analysis. Analyze
    // stays analysis-only (audit / keywords / optimizations /
    // competitors / reports).
    items: [
      { to: '/tracker', label: 'Activity Tracker', icon: 'tracker' },
      { to: '/pipeline', label: 'Pipeline', icon: 'pipeline' },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      { to: '/settings', label: 'Settings', icon: 'settings' },
      { to: '/go-live', label: 'Go Live', icon: 'goLive' },
      { to: '/help', label: 'Help & Setup', icon: 'help' },
    ],
  },
]

const ADMIN_GROUP: NavGroup = {
  id: 'admin',
  label: 'Admin',
  items: [{ to: '/admin', label: 'Users & Logins', icon: 'admin' }],
}

const MENU_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
)

const CHEVRON_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m6 9 6 6 6-6" />
  </svg>
)

function groupForPath(pathname: string, groups: NavGroup[]): string | null {
  for (const g of groups) {
    if (g.items.some((i) => i.to === pathname)) return g.id
  }
  return null
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  return (
    <NavLink to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')} onClick={onNavigate}>
      {Icons[item.icon]}
      <span>{item.label}</span>
    </NavLink>
  )
}

export function Layout({ user }: { user: Operator }) {
  const location = useLocation()
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [mode, setModeState] = useState<ViewMode>(getMode())
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { clients, selectedSlug, selectClient, loading: clientsLoading } = useClientContext()

  const groups = user.role === 'super_admin' ? [...GROUPS, ADMIN_GROUP] : GROUPS
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    const active = groupForPath(location.pathname, groups)
    return new Set(active ? [active] : [])
  })

  // Keep the active page's group open when navigating.
  useEffect(() => {
    const active = groupForPath(location.pathname, groups)
    if (active) {
      setOpenGroups((prev) => {
        if (prev.has(active)) return prev
        return new Set([...prev, active])
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useEffect(() => {
    apiClient.getStatus().then(setStatus).catch(() => {})
  }, [])

  const dryRun = status ? status.dry_run : true

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const closeSidebar = () => setSidebarOpen(false)

  const switchMode = (m: ViewMode) => {
    setModeState(m)
    setMode(m) // persists + reloads so every page re-fetches under the new mode
  }

  const logout = async () => {
    try {
      await apiClient.logout()
    } catch {
      /* session may already be gone — still leave */
    }
    window.location.href = '/'
  }

  const initial = (user.email || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="app">
      <div className={`sidebar-overlay${sidebarOpen ? ' show' : ''}`} onClick={closeSidebar} />
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="brand">
          <div className="brand-row">
            <span className="logo-mark">G</span>
            <div>
              <h1>GMB Automation</h1>
              <p>Local SEO, on autopilot</p>
            </div>
          </div>
        </div>
        <nav className="nav">
          {TOP_ITEMS.map((item) => (
            <NavItemLink key={item.to} item={item} onNavigate={closeSidebar} />
          ))}
          {groups.map((g) => (
            <div key={g.id} className="nav-group">
              <button
                type="button"
                className="nav-group-btn"
                aria-expanded={openGroups.has(g.id)}
                onClick={() => toggleGroup(g.id)}
              >
                <span className="nav-group-label">{g.label}</span>
                <span className={`nav-group-chevron${openGroups.has(g.id) ? ' open' : ''}`}>{CHEVRON_ICON}</span>
              </button>
              {openGroups.has(g.id) &&
                g.items.map((item) => (
                  <NavItemLink key={item.to} item={item} onNavigate={closeSidebar} />
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">{dryRun ? 'Dry-run ON' : 'Live mode'} · v1.0</div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn" aria-label="Open menu" onClick={() => setSidebarOpen(true)}>
              {MENU_ICON}
            </button>
            <label className="client-switcher">
              <span className="client-switcher-label">Client</span>
              <select
                value={selectedSlug}
                onChange={(e) => selectClient(e.target.value)}
                disabled={clientsLoading || clients.length === 0}
                aria-label="Switch client"
              >
                {clientsLoading && <option value="">Loading clients…</option>}
                {!clientsLoading && clients.length === 0 && <option value="">No clients</option>}
                {clients.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.business_name || c.name}
                    {c.connected ? '  ●' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="topbar-right">
            {status && (
              <Link
                to="/go-live"
                className={dryRun ? 'dryrun-pill' : 'dryrun-pill live'}
                title={
                  dryRun
                    ? 'Publishing is disabled. Finish the Go Live checklist to publish to Google.'
                    : 'Publishing is enabled for connected clients.'
                }
              >
                {dryRun ? (
                  <>
                    Dry-run ON <span className="dryrun-pill-sub">— publishing disabled</span>
                  </>
                ) : (
                  'Live mode'
                )}
              </Link>
            )}
            <div
              className="seg"
              role="group"
              aria-label="View mode"
              title="Only changes which clients are shown — Live shows your real clients, Demo shows the demo client too."
            >
              <span className="seg-label">View:</span>
              <button className={mode === 'live' ? 'active' : ''} onClick={() => switchMode('live')}>
                Live
              </button>
              <button className={mode === 'demo' ? 'active' : ''} onClick={() => switchMode('demo')}>
                Demo
              </button>
            </div>
            <div className="topbar-divider" />
            <div className="user-chip">
              <span className="avatar">{initial}</span>
              <span className="user-meta">
                <strong>{user.email}</strong>
                <span>{user.role === 'super_admin' ? 'Super admin' : 'Operator'}</span>
              </span>
            </div>
            <button className="btn small" onClick={logout}>
              Logout
            </button>
          </div>
        </header>
        {status && dryRun && (
          <div className="dryrun-banner">
            <strong>DRY-RUN MODE</strong>
            <span>
              Nothing is published to Google yet. Everything works — drafts, calendar, reports — but publishing needs
              the live setup.
            </span>
            <Link to="/go-live">See setup steps →</Link>
          </div>
        )}
        <div className="content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
