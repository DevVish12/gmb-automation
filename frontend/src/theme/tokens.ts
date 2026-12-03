/**
 * Design tokens — the single source of truth for the frontend palette.
 *
 * The same values are mirrored in two other places (kept in sync by hand
 * until Phase 3, when pages migrate to the typed components):
 *   - frontend/src/styles.css  `:root` variables (legacy pages)
 *   - frontend/src/tailwind.css `@theme` block (Tailwind utilities)
 *
 * Do not invent new colours for new components — pick from here.
 */

export const TOKENS = {
  colors: {
    /** Sidebar background */
    sidebar: '#0f172a',
    /** Sidebar item hover */
    sidebarHover: '#1e293b',
    /** Primary action / brand indigo */
    primary: '#4f46e5',
    primaryDark: '#4338ca',
    primarySoft: '#eef2ff',
    /** Page background */
    pageBg: '#f1f5f9',
    /** Card background */
    card: '#ffffff',
    border: '#e4e7ec',
    borderStrong: '#d0d5dd',
    /** Headings / body text */
    text: '#101828',
    textSecondary: '#344054',
    muted: '#667085',
    /** Status colours */
    green: '#16a34a',
    greenSoft: '#dcfce7',
    amber: '#d97706',
    amberSoft: '#fef3c7',
    red: '#dc2626',
    redSoft: '#fee2e2',
    blue: '#2563eb',
    blueSoft: '#dbeafe',
    purple: '#7c3aed',
    purpleSoft: '#ede9fe',
  },
  radius: {
    /** Cards, modals */
    card: 10,
    /** Buttons, inputs, small elements */
    sm: 8,
  },
  shadow: {
    card: '0 1px 2px rgba(16, 24, 40, 0.06), 0 1px 3px rgba(16, 24, 40, 0.06)',
    md: '0 4px 16px rgba(16, 24, 40, 0.08)',
  },
} as const

export type TokenColor = keyof typeof TOKENS.colors
