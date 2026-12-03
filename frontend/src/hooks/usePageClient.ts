import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useClientContext } from '../context/ClientContext'

/**
 * Page-level client slug. The shell's topbar switcher owns the selected
 * client, but deep links (e.g. Approvals "Review →" links) carry
 * `?client=<slug>` so the page opens on the client the item belongs to.
 *
 * When the param names a visible client different from the selected one,
 * the param is stripped from the URL first (so a later topbar switch is
 * not fought by a stale param) and then the context's selectClient runs —
 * it persists the slug and reloads, after which the param is gone and the
 * page stays on that client. When the param already matches the selected
 * client it is just stripped. An unknown slug is ignored.
 *
 * Returns the slug the page should fetch under (param if valid, else the
 * context's selected slug).
 */
export function usePageClient(): string {
  const { clients, selectedSlug, selectClient } = useClientContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const param = searchParams.get('client') || ''
  const paramValid = param !== '' && clients.some((c) => c.slug === param)

  useEffect(() => {
    if (!param || !clients.length || !paramValid) return
    if (param === selectedSlug) {
      setSearchParams({}, { replace: true })
      return
    }
    // Strip first, then select (which reloads) — the reload must see the
    // clean URL or the stale param would pull the client straight back.
    setSearchParams({}, { replace: true })
    selectClient(param)
  }, [param, paramValid, clients.length, selectedSlug, selectClient, setSearchParams])

  return paramValid ? param : selectedSlug
}
