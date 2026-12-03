import React, { useCallback, useEffect, useState } from 'react'

/**
 * Shared typed components — the ONE badge system, ONE empty state, ONE
 * modal, and the new ConfirmDialog. They reuse the existing styles.css
 * classes (.badge, .empty, .modal-backdrop, .card, .alert, .stat), so
 * the look does not change.
 *
 * The old `components/ui.jsx` keeps serving the .jsx pages until Phase 3
 * migrates them to these components; new code imports from here.
 */

/* ------------------------------------------------------------------ */
/* Badge — one system, fixed tones                                    */
/* ------------------------------------------------------------------ */

export type BadgeTone = 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'indigo' | 'purple'

const TONES: Record<string, BadgeTone> = {
  // posts
  draft: 'slate',
  approved: 'blue',
  scheduled: 'amber',
  published: 'green',
  failed: 'red',
  // activities
  Pending: 'slate',
  'In Progress': 'blue',
  'Ready for QA': 'purple',
  Approved: 'indigo',
  Scheduled: 'amber',
  Published: 'green',
  Verified: 'green',
  // priorities
  High: 'red',
  Medium: 'amber',
  Low: 'slate',
  // reviews
  none: 'slate',
  sent: 'green',
  // media
  planned: 'slate',
  // misc
  manual: 'slate',
  API: 'green',
  dataforseo: 'purple',
}

export function Badge({ value, tone }: { value?: string | null; tone?: BadgeTone }) {
  if (value === undefined || value === null || value === '') {
    return <span className="muted">—</span>
  }
  return <span className={`badge ${tone || TONES[value] || 'slate'}`}>{value}</span>
}

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="page-head">
      <h2>{title}</h2>
      {subtitle && <p>{subtitle}</p>}
      {actions && <div className="actions">{actions}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Empty state — one system                                            */
/* ------------------------------------------------------------------ */

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string
  text?: string
  action?: React.ReactNode
}) {
  return (
    <div className="empty">
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Modal — one system                                                  */
/* ------------------------------------------------------------------ */

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal${wide ? ' wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* ConfirmDialog — replaces all window.confirm calls (Phase 3 swaps   */
/* the call sites; this component is built now).                       */
/*                                                                     */
/* Usage with the hook:                                                */
/*   const { ask, dialog } = useConfirmDialog()                        */
/*   const ok = await ask({ title: 'Delete this draft?',               */
/*     message: 'This cannot be undone.', danger: true })              */
/*   if (!ok) return                                                   */
/*   ...                                                               */
/*   return (<>{dialog}<rest of page /></>)                             */
/* ------------------------------------------------------------------ */

export interface ConfirmOptions {
  title: string
  message: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Red confirm button for destructive actions (delete, reset). */
  danger?: boolean
}

export function ConfirmDialog({
  open,
  options,
  onConfirm,
  onCancel,
}: {
  open: boolean
  options: ConfirmOptions
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <Modal title={options.title} onClose={onCancel}>
      <div className="confirm-body">{options.message}</div>
      <div className="form-actions">
        <button
          type="button"
          className={options.danger ? 'btn danger' : 'btn primary'}
          onClick={onConfirm}
          autoFocus
        >
          {options.confirmLabel ?? 'Confirm'}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          {options.cancelLabel ?? 'Cancel'}
        </button>
      </div>
    </Modal>
  )
}

export function useConfirmDialog() {
  const [pending, setPending] = useState<{
    options: ConfirmOptions
    resolve: (ok: boolean) => void
  } | null>(null)

  const ask = useCallback(
    (options: ConfirmOptions): Promise<boolean> =>
      new Promise((resolve) => setPending({ options, resolve })),
    [],
  )

  const dialog = pending ? (
    <ConfirmDialog
      open
      options={pending.options}
      onConfirm={() => {
        pending.resolve(true)
        setPending(null)
      }}
      onCancel={() => {
        pending.resolve(false)
        setPending(null)
      }}
    />
  ) : null

  return { ask, dialog }
}

/* ------------------------------------------------------------------ */
/* Loading / Stat / Alert / ConnDot                                    */
/* ------------------------------------------------------------------ */

export function Loading({ text }: { text?: string }) {
  return (
    <div className="card loading-card">
      <span className="spinner" /> {text || 'Loading…'}
    </div>
  )
}

export function Stat({
  label,
  value,
  sub,
  icon,
}: {
  label: string
  value: React.ReactNode
  sub?: string
  icon?: React.ReactNode
}) {
  return (
    <div className="stat">
      {icon && <span className="stat-icon">{icon}</span>}
      <div className="stat-body">
        <div className="label">{label}</div>
        <div className="value">{value}</div>
        {sub && <div className="sub">{sub}</div>}
      </div>
    </div>
  )
}

export function Alert({ kind, children }: { kind?: 'error' | 'success' | 'info' | 'warn'; children?: React.ReactNode }) {
  if (!children) return null
  return <div className={`alert ${kind || 'info'}`}>{children}</div>
}

export function ConnDot({ connected }: { connected?: boolean }) {
  return connected ? (
    <span className="badge green">Google connected</span>
  ) : (
    <span className="badge slate">Not connected</span>
  )
}
