import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { apiClient } from './api/client'
import type { Operator } from './api/client'
import { ClientProvider } from './context/ClientContext'
import { Layout } from './components/Layout'
import { Loading } from './components/shared'
// Phase 3 Group A migrated pages (TypeScript).
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import Approvals from './pages/Approvals'
// Phase 3 Group B migrated pages (TypeScript).
import Calendar from './pages/Calendar'
import Creatives from './pages/Creatives'
import Queue from './pages/Queue'
// Phase 3 Group C migrated pages (TypeScript).
import Audit from './pages/Audit'
import Keywords from './pages/Keywords'
import Optimizations from './pages/Optimizations'
import Reviews from './pages/Reviews'
// Phase 3 Group D migrated pages (TypeScript).
import Media from './pages/Media'
import Competitors from './pages/Competitors'
import Reports from './pages/Reports'
import Tracker from './pages/Tracker'
import Pipeline from './pages/Pipeline'
// Phase 3 Group E migrated pages (TypeScript) — migration complete.
import Settings from './pages/Settings'
import Help from './pages/Help'
import Admin from './pages/Admin'
import GoLive from './pages/GoLive'
import Login from './pages/Login'
// Public landing page — the root `/` for LOGGED-OUT visitors (Briefcase-style
// branding page). Logged-in users still land on the Dashboard at `/`.
import Landing from './pages/Landing'
// Public legal pages — no login needed (Google OAuth "Publish app" needs
// a homepage URL + a privacy policy URL). They sit OUTSIDE the auth gate
// below, so they render before the auth check resolves.
import PrivacyPolicy from './pages/PrivacyPolicy'
import Terms from './pages/Terms'

export default function App() {
  const [user, setUser] = useState<Operator | false | null>(null)

  useEffect(() => {
    apiClient
      .getAuthMe()
      .then((d) => setUser(d.authenticated && d.operator ? d.operator : false))
      .catch(() => setUser(false))
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<Terms />} />
        {user === null ? (
          <Route path="*" element={<Loading />} />
        ) : user === false ? (
          <>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <Route
            element={
              <ClientProvider>
                <Layout user={user} />
              </ClientProvider>
            }
          >
            <Route path="/" element={<Dashboard />} />
            {/* Logged-in users never need the login page. */}
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/approvals" element={<Approvals />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/keywords" element={<Keywords />} />
            <Route path="/optimization" element={<Optimizations />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/queue" element={<Queue />} />
            <Route path="/creatives" element={<Creatives />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/media" element={<Media />} />
            <Route path="/competitors" element={<Competitors />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/tracker" element={<Tracker />} />
            <Route path="/pipeline" element={<Pipeline />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/go-live" element={<GoLive />} />
            <Route path="/help" element={<Help />} />
            <Route path="/admin" element={<Admin />} />
          </Route>
        )}
      </Routes>
    </BrowserRouter>
  )
}
