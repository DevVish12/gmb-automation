import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiClient } from '../api/client'
import type { Client } from '../api/client'

/**
 * Client context — the single source of truth for the selected client
 * and the client list. Fetched ONCE (on mount) instead of once per page,
 * which is what the old pages did (11 pages each fetching /clients).
 *
 * The selected slug is persisted in localStorage under `gmb_client`.
 *
 * Phase 3 Group E removed the topbar reload: every page now consumes
 * this context (via usePageClient) and refetches on the selected slug,
 * so switching client updates the context and pages re-render in place.
 */

const CLIENT_KEY = 'gmb_client'

export interface ClientContextValue {
  /** Clients visible under the current view mode (live/demo). */
  clients: Client[]
  /** Slug of the selected client ('' while loading / none). */
  selectedSlug: string
  /** The selected client object, if it is in the list. */
  selectedClient: Client | undefined
  /** Select a client (persists; pages re-render in place, no reload). */
  selectClient: (slug: string) => void
  loading: boolean
  error: string | null
  /** Re-fetch the client list (e.g. after adding a client). */
  refresh: () => Promise<void>
}

const ClientContext = createContext<ClientContextValue | null>(null)

function pickInitialSlug(clients: Client[]): string {
  const saved = localStorage.getItem(CLIENT_KEY) || ''
  if (saved && clients.some((c) => c.slug === saved)) return saved
  return clients.length ? clients[0].slug : ''
}

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const [clients, setClients] = useState<Client[]>([])
  const [selectedSlug, setSelectedSlug] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const d = await apiClient.getClients()
      setClients(d.clients)
      setSelectedSlug((prev) => {
        const next = prev || pickInitialSlug(d.clients)
        if (next && !d.clients.some((c) => c.slug === next)) return d.clients[0]?.slug ?? ''
        return next || pickInitialSlug(d.clients)
      })
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load clients')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const selectClient = useCallback((slug: string) => {
    localStorage.setItem(CLIENT_KEY, slug)
    setSelectedSlug(slug)
    // No reload (Group E): every page consumes this context via
    // usePageClient and refetches on the selected slug, so the switch
    // re-renders pages in place.
  }, [])

  const value = useMemo<ClientContextValue>(
    () => ({
      clients,
      selectedSlug,
      selectedClient: clients.find((c) => c.slug === selectedSlug),
      selectClient,
      loading,
      error,
      refresh,
    }),
    [clients, selectedSlug, selectClient, loading, error, refresh],
  )

  return <ClientContext.Provider value={value}>{children}</ClientContext.Provider>
}

export function useClientContext(): ClientContextValue {
  const ctx = useContext(ClientContext)
  if (!ctx) throw new Error('useClientContext must be used inside <ClientProvider>')
  return ctx
}
