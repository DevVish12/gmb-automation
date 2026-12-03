import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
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
      {user === null ? (
        <Loading />
      ) : user === false ? (
        <Login />
      ) : (
        <ClientProvider>
          <Routes>
            <Route element={<Layout user={user} />}>
              <Route path="/" element={<Dashboard />} />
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
          </Routes>
        </ClientProvider>
      )}
    </BrowserRouter>
  )
}
